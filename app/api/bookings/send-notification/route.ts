import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireAdmin, isInternalRequest } from '@/lib/auth-helpers';
import {
  sendBookingReceivedEmail,
  sendBookingConfirmedEmail,
  sendBookingRejectedEmail,
  sendSeatLockConfirmedEmail,
  sendBookingCancelledEmail
} from '@/lib/email';
import { notifyPaymentForApproval } from '@/lib/telegram';
import { sendWhatsApp } from '@/lib/whatsapp';
import { withErrorLog } from '@/lib/error-log';
import { moneyOf } from '@/lib/booking-money';
import { batchEndDate, formatDeparture } from '@/lib/recurrence';

export const runtime = "nodejs";

async function handlePOST(request: NextRequest) {
  try {
    const body = await request.json();
    const { bookingId, status, rejectionReason, tripDetails, userEmail: bodyUserEmail, userName: bodyUserName } = body;

    if (!bookingId || !status) {
      return NextResponse.json(
        { error: 'Missing required parameters: bookingId and status' },
        { status: 400 }
      );
    }

    // Access control: server-side calls (booking/payment routes, webhook) or an
    // admin. Customers can't call this — otherwise anyone could send themselves
    // a "CONFIRMED" email/WhatsApp + ticket for an unpaid booking, or spam it.
    const internal = isInternalRequest(request);
    if (!internal) {
      const adminAuth = await requireAdmin();
      if (adminAuth instanceof NextResponse) return adminAuth;
    }

    // Resolve userEmail/userName from body or from booking
    let userEmail = bodyUserEmail;
    let userName = bodyUserName;

    // Use provided tripDetails or fetch booking details
    let trip: any;
    let booking: any;

    if (tripDetails) {
      // Use provided trip details
      trip = tripDetails;
      
      // Fetch booking for other details
      const adminClient = createAdminClient();
      const { data: bookingData } = await adminClient
        .from('bookings')
        .select('*')
        .eq('id', bookingId)
        .single();
      booking = bookingData;
    } else {
      // Fetch booking details
      const adminClient = createAdminClient();
      const { data: bookingData, error: bookingError } = await adminClient
        .from('bookings')
        .select(`
          *,
          trips (
            title,
            destination,
            start_date,
            end_date,
            is_recurring,
            duration_days,
            discounted_price,
            payment_due_days_before,
            whatsapp_group_link,
            cover_image_url,
            image_url
          ),
          payment_transactions ( amount, payment_status, amount_refunded )
        `)
        .eq('id', bookingId)
        .single();

      if (bookingError || !bookingData) {
        return NextResponse.json(
          { error: 'Booking not found' },
          { status: 404 }
        );
      }

      booking = bookingData;
      trip = booking.trips as any;
    }

    if (!trip) {
      return NextResponse.json(
        { error: 'Trip details not found' },
        { status: 404 }
      );
    }

    // A seller's booking: their customer must not get our usual messages, which carry the B2B price.
    if (booking?.b2b_account_id) {
      const start = trip.is_recurring && booking.departure_date ? booking.departure_date : trip.start_date;
      const end = trip.is_recurring && booking.departure_date ? batchEndDate(booking.departure_date, trip.duration_days) : trip.end_date;
      const { tellAboutB2BBooking } = await import('@/lib/b2b/notify');
      await tellAboutB2BBooking(booking, trip,
        start ? Array.from(new Set([start, end].filter(Boolean))).map((d) => formatDeparture(String(d).slice(0, 10))).join(' to ') : '', status, rejectionReason);
      return NextResponse.json({ success: true });
    }

    userEmail = userEmail || booking?.primary_passenger_email;
    userName = userName || booking?.primary_passenger_name;
    if (!userEmail) {
      return NextResponse.json(
        { error: 'Missing user email for notification' },
        { status: 400 }
      );
    }

    // Effective travel dates: recurring trips use the booking's chosen departure.
    const _dep = (booking as any).departure_date;
    const effStart: string | null = (trip.is_recurring && _dep) ? _dep : trip.start_date;
    let effEnd: string | null = trip.end_date;
    if (trip.is_recurring && _dep) {
      const [yy, mm, dd] = String(_dep).split('-').map(Number);
      const e = new Date(yy, mm - 1, dd);
      e.setDate(e.getDate() + Math.max(0, (trip.duration_days || 1) - 1));
      effEnd = `${e.getFullYear()}-${String(e.getMonth() + 1).padStart(2, '0')}-${String(e.getDate()).padStart(2, '0')}`;
    }

    // Hoisted for the WhatsApp message (assigned in the seat_locked case).
    let waRemaining = 0;
    let waDueDate: Date | null = null;

    // Send appropriate email based on status
    switch (status) {
      case 'pending':
        await sendBookingReceivedEmail(
          userEmail,
          userName || booking.primary_passenger_name,
          {
            bookingId: booking.id,
            tripTitle: trip.title,
            destination: trip.destination,
            photo: trip.cover_image_url || trip.image_url,
            startDate: effStart,
            endDate: effEnd,
          }
        );
        break;

      case 'seat_locked':
        // Calculate remaining amount and due date
        // Full trip price = discounted_price * number_of_participants
        // For seat lock, we need to fetch the trip's discounted_price if not already fetched
        let tripPrice = trip.discounted_price;
        if (!tripPrice && booking.trip_id) {
          const adminClientForTrip = createAdminClient();
          const { data: tripPriceData } = await adminClientForTrip
            .from('trips')
            .select('discounted_price')
            .eq('id', booking.trip_id)
            .single();
          tripPrice = tripPriceData?.discounted_price;
        }
        
        // Price they booked at (not today's trip price), after coupon + wallet,
        // incl. add-ons; paid = verified ledger money. Same math as the site.
        const seatMoney = moneyOf(booking, { discounted_price: tripPrice });
        const paidAmount = seatMoney.paid;
        const remainingAmount = seatMoney.remaining;

        // Deadline: per-trip override -> global setting -> 5 days before departure.
        const { resolveDueDate } = await import('@/lib/payment-due');
        let globalDueDays = 5;
        try {
          const adminForSettings = createAdminClient();
          const { data: ps } = await adminForSettings.from('payment_settings').select('seat_lock_due_days_before').order('created_at', { ascending: false }).limit(1).single();
          if (ps?.seat_lock_due_days_before != null) globalDueDays = Number(ps.seat_lock_due_days_before);
        } catch { /* fall back to 5 */ }
        const dueDate = resolveDueDate(effStart || trip.start_date, (trip as any).payment_due_days_before, globalDueDays, booking.created_at) || new Date(effStart || trip.start_date);
        waRemaining = remainingAmount;
        waDueDate = dueDate;

        await sendSeatLockConfirmedEmail(
          userEmail,
          userName || booking.primary_passenger_name,
          {
            bookingId: booking.id,
            tripTitle: trip.title,
            destination: trip.destination,
            startDate: effStart || trip.start_date,
            endDate: effEnd,
            photo: trip.cover_image_url || trip.image_url,
            seatLockAmount: paidAmount,
            remainingAmount: remainingAmount,
            dueDate: dueDate.toISOString().split('T')[0],
            whatsappGroupLink: trip.whatsapp_group_link,
          }
        );
        break;

      case 'confirmed':
        await sendBookingConfirmedEmail(
          userEmail,
          userName || booking.primary_passenger_name,
          {
            bookingId: booking.id,
            tripTitle: trip.title,
            destination: trip.destination,
            startDate: effStart || trip.start_date,
            endDate: effEnd,
            photo: trip.cover_image_url || trip.image_url,
            totalAmount: moneyOf(booking, trip).paid || booking.payment_amount || booking.final_amount,
            whatsappGroupLink: trip.whatsapp_group_link,
            pickupPoint: booking.pickup_point || undefined,
          }
        );

        break;

      case 'rejected':
        await sendBookingRejectedEmail(
          userEmail,
          userName || booking.primary_passenger_name,
          {
            bookingId: booking.id,
            tripTitle: trip.title,
            destination: trip.destination,
            reason: rejectionReason || 'Payment verification failed',
          }
        );
        break;

      case 'cancelled':
        await sendBookingCancelledEmail(
          userEmail,
          userName || booking.primary_passenger_name,
          {
            bookingId: booking.id,
            tripTitle: trip.title,
            destination: trip.destination,
            reason: rejectionReason || undefined,
          }
        );
        break;

      case 'on_trip':
      case 'completed':
        // No dedicated email template — these go out over WhatsApp only (below).
        break;

      default:
        return NextResponse.json(
          { error: 'Invalid status' },
          { status: 400 }
        );
    }

    // Telegram alert for events that need an admin's attention (new booking,
    // seat-lock deposit, or a remaining payment awaiting approval).
    try {
      if (status === 'pending' || status === 'seat_locked') {
        await notifyPaymentForApproval(bookingId);
      }
    } catch (tgErr) {
      console.error('Telegram notify failed:', tgErr);
    }

    // WhatsApp via the self-hosted Baileys worker (direct HTTP, no queue).
    // NOTE: WhatsApp formatting uses *single* asterisks for bold (not **).
    try {
      const phone = booking?.primary_passenger_phone || (booking as any)?.contact_phone;
      if (phone) {
        const name = (userName || booking?.primary_passenger_name || 'traveller').trim().split(' ')[0];
        // Trim — a trailing space inside *...* stops WhatsApp rendering bold.
        const t = String(trip?.title || 'your trip').trim();
        const shortId = String(booking?.id || '').slice(0, 8).toUpperCase();
        const fmtDate = (d: string | Date | null) => d
          ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
          : '';
        const rupee = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN');
        const dates = effStart
          ? `📅 ${fmtDate(effStart)}${effEnd ? ' – ' + fmtDate(effEnd) : ''}\n`
          : '';
        const group = trip?.whatsapp_group_link ? `\n👥 Trip group: ${trip.whatsapp_group_link}` : '';
        const idLine = shortId ? `🆔 Booking ${shortId}\n` : '';

        const msg: Record<string, string> = {
          pending:
            `Hi ${name}! 👋\n\n` +
            `We've received your booking for *${t}*.\n` +
            idLine + dates +
            `\nOur team is reviewing your payment and will confirm shortly — we'll message you right here. 🙌`,
          seat_locked:
            `Hi ${name}! 🔒\n\n` +
            `Your seat for *${t}* is *locked*!\n` +
            idLine + dates +
            (waRemaining > 0 ? `💰 Balance due: *${rupee(waRemaining)}*\n` : '') +
            (waDueDate ? `⏰ Pay before: *${fmtDate(waDueDate)}*\n` : '') +
            `\nClear the balance to fully confirm your spot.` + group,
          confirmed:
            `Hi ${name}! 🎉\n\n` +
            `Your booking for *${t}* is *CONFIRMED* ✅\n` +
            idLine + dates +
            (booking?.pickup_point ? `📍 Pickup: ${booking.pickup_point}\n` : '') +
            `\nGet ready for an amazing trip! See you soon 🏔️` + group,
          rejected:
            `Hi ${name},\n\n` +
            `Unfortunately we couldn't confirm your booking for *${t}*${shortId ? ` (${shortId})` : ''}.\n` +
            (rejectionReason ? `Reason: ${rejectionReason}\n` : '') +
            `\nReply here and our team will help you sort it out. 🙏`,
          cancelled:
            `Hi ${name},\n\n` +
            `Your booking for *${t}*${shortId ? ` (${shortId})` : ''} has been *cancelled*.\n` +
            (rejectionReason ? `Reason: ${rejectionReason}\n` : '') +
            `\nReply here if you have any questions — we're happy to help.`,
          on_trip:
            `Hi ${name}! 🚌\n\n` +
            `Your trip *${t}* is now *underway*.\n` +
            idLine + dates +
            `\nHave an amazing journey — reply here anytime if you need anything. 🏔️` + group,
          completed:
            `Hi ${name}! ✨\n\n` +
            `That's a wrap on *${t}*! We hope you had a wonderful time. 💜\n` +
            idLine +
            `\nWe'd love your feedback — just reply here. Until the next adventure! 🌄`,
        };
        if (msg[status]) {
          // Attach the trip ticket PDF on seat-lock / confirmed — the SAME PDF
          // the user downloads from the booking page (one generator).
          let mediaBase64: string | undefined;
          let mediaFilename: string | undefined;
          if (status === 'seat_locked' || status === 'confirmed') {
            try {
              const { renderTicketBuffer } = await import('@/lib/ticket-pdf');
              const pdf = await renderTicketBuffer(booking.id);
              if (pdf) { mediaBase64 = pdf.buffer.toString('base64'); mediaFilename = pdf.filename; }
            } catch (pdfErr) {
              console.error('ticket PDF generation failed:', pdfErr);
            }
          }
          await sendWhatsApp({ to: phone, body: msg[status], mediaBase64, mediaFilename });
        }
      }
    } catch (waErr) {
      console.error('WhatsApp send failed:', waErr);
    }

    return NextResponse.json({
      success: true,
      message: 'Notification email sent successfully',
    });
  } catch (error: any) {
    console.error('Error sending booking notification:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to send notification' },
      { status: 500 }
    );
  }
}

export const POST = withErrorLog('booking', 'Booking notification', handlePOST, { alsoLog: [401, 403] });
