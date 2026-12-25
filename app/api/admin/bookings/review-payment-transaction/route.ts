import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireAdmin, isInternalRequest } from '@/lib/auth-helpers';
import { releaseBookingHolds } from '@/lib/booking-holds';
import { notifyBookingStatus } from '@/lib/booking-notify';
import { adjustTripSeats, seatDelta } from '@/lib/booking-admin-sync';
import { withErrorLog } from '@/lib/error-log';
import { resolveApprovalAlerts } from '@/lib/telegram';

export const runtime = "nodejs";

async function handlePOST(request: NextRequest) {
  try {
    const body = await request.json();
    const { transactionId, status, reviewNotes, rejectionReason } = body;

    // Auth: admin session (website) OR an internal server call (Telegram bot).
    let reviewerId: string | null = null;
    if (isInternalRequest(request)) {
      reviewerId = body.reviewedBy || null;
    } else {
      const auth = await requireAdmin();
      if (auth instanceof NextResponse) return auth;
      reviewerId = auth.user.id;
    }

    if (!transactionId || !status) {
      return NextResponse.json(
        { error: 'transactionId and status are required' },
        { status: 400 }
      );
    }

    if (!['verified', 'rejected'].includes(String(status))) {
      return NextResponse.json(
        { error: "status must be 'verified' or 'rejected'" },
        { status: 400 }
      );
    }

    if (status === 'rejected' && !rejectionReason) {
      return NextResponse.json(
        { error: 'rejectionReason is required when rejecting payment' },
        { status: 400 }
      );
    }

    // Use admin client to update payment transaction (bypasses RLS)
    const adminClient = createAdminClient();

    // Fetch payment transaction
    const { data: paymentTransaction, error: fetchError } = await adminClient
      .from('payment_transactions')
      .select('*, bookings(trip_id, user_id, number_of_participants, payment_method)')
      .eq('id', transactionId)
      .single();

    if (fetchError || !paymentTransaction) {
      return NextResponse.json(
        { error: 'Payment transaction not found' },
        { status: 404 }
      );
    }

    const booking = paymentTransaction.bookings as any;
    const bookingId = paymentTransaction.booking_id;

    // Update payment transaction
    const { error: updateError } = await adminClient
      .from('payment_transactions')
      .update({
        payment_status: status,
        payment_reviewed_at: new Date().toISOString(),
        payment_reviewed_by: reviewerId,
        payment_review_notes: reviewNotes || null,
        rejection_reason: status === 'rejected' ? rejectionReason : null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', transactionId);

    if (updateError) {
      console.error('Error updating payment transaction:', updateError);
      return NextResponse.json(
        { error: updateError.message || 'Failed to update payment transaction' },
        { status: 500 }
      );
    }

    // Recompute the booking's DERIVED payment status from the full ledger.
    // Booking Status and Payment Status are independent: verifying a payment updates
    // the money picture and (only for a brand-new booking) activates the seat — it
    // NEVER auto-confirms based on how much was paid.
    const { data: allPayments, error: paymentsError } = await adminClient
      .from('payment_transactions')
      .select('payment_status, payment_type, amount, amount_refunded')
      .eq('booking_id', bookingId);

    if (paymentsError || !allPayments) throw paymentsError || new Error('Payment ledger unavailable');
    let finalBookingStatus = booking?.booking_status || 'pending';
    let previousStatus = finalBookingStatus;
    let statusChanged = false;
    if (!paymentsError && allPayments) {
      const { derivePaymentStatus, owedOf } = await import('@/lib/booking-money');

      const { data: bookingData } = await adminClient
        .from('bookings')
        .select('booking_status, payment_method, final_amount, total_price, coupon_discount, wallet_amount_used, waived_amount, addons_total, number_of_participants, trips(discounted_price)')
        .eq('id', bookingId)
        .single();

      if (!bookingData) throw new Error('Booking unavailable');
      const currentStatus = (bookingData as any)?.booking_status || 'pending';
      const verifiedPaid = allPayments
        .filter(p => ['verified', 'partially_refunded', 'refunded'].includes(String(p.payment_status)))
        .reduce((sum, p) => sum + parseFloat(String(p.amount || 0)), 0);
      const refunded = allPayments.reduce((s, p) => s + parseFloat(String((p as any).amount_refunded || 0)), 0);
      const netPaid = Math.max(0, verifiedPaid - refunded);
      const owed = owedOf(bookingData as any, (bookingData as any)?.trips);
      const paymentStatus = derivePaymentStatus(netPaid, owed, refunded > 0);

      const hasRejected = allPayments.some(p => p.payment_status === 'rejected');
      const hasVerified = allPayments.some(p => ['verified', 'partially_refunded', 'refunded'].includes(String(p.payment_status)));
      const hasPending = allPayments.some(p => p.payment_status === 'pending');

      // Decide the operational booking status WITHOUT coupling it to amount paid:
      //  - a new (pending) booking whose only payment was rejected → rejected
      //  - a new (pending) booking with its first verified payment → seat_locked / confirmed
      //  - a seat-locked booking whose balance payment was just reviewed
      //    (remaining_submitted) → confirmed when fully paid, else back to seat_locked
      //  - otherwise leave the admin-controlled status exactly as it is
      let bookingStatus = currentStatus;
      if (currentStatus === 'pending') {
        if (hasVerified) {
          bookingStatus = paymentStatus === 'paid' && (bookingData as any)?.payment_method !== 'seat_lock'
            ? 'confirmed'
            : 'seat_locked';
        } else if (hasRejected && !hasPending) {
          bookingStatus = 'rejected';
        }
      } else if (currentStatus === 'remaining_submitted' && !hasPending) {
        bookingStatus = paymentStatus === 'paid' ? 'confirmed' : 'seat_locked';
      }
      finalBookingStatus = bookingStatus;
      statusChanged = bookingStatus !== currentStatus;
      previousStatus = currentStatus;

      const { data: changed, error: changeError } = await adminClient
        .from('bookings')
        .update({ booking_status: bookingStatus, payment_status: paymentStatus, amount_paid: netPaid })
        .eq('id', bookingId).eq('booking_status', currentStatus).select('id').maybeSingle();
      if (changeError || !changed) return NextResponse.json({
        error: changeError?.message || 'Booking changed. Please refresh.',
      }, { status: 409 });

      // Settle add-ons for the status display once the booking is fully paid.
      if (paymentStatus === 'paid' && (bookingData as any)?.payment_method !== 'seat_lock') {
        const { markBookingAddonsPaid } = await import('@/lib/addons-server');
        await markBookingAddonsPaid(adminClient, bookingId).catch(() => {});
      }

      // Keep the trip's seat count in step with the status change: hold seats when
      // the booking activates (pending → seat_locked OR confirmed), free them if a
      // seated booking ends up rejected.
      const pax = Number(booking?.number_of_participants) || 1;
      const delta = seatDelta(currentStatus, bookingStatus, pax);
      if (delta !== 0 && booking?.trip_id) {
        try {
          await adjustTripSeats(adminClient, booking.trip_id, delta);
        } catch (tripError) {
          console.error('Error updating trip participants:', tripError);
        }
      }

      const activated = currentStatus === 'pending' && delta > 0;
      if (activated) {
        // Process referral reward on first confirmed/seat_locked booking
        try {
          const { count: previousBookings } = await adminClient
            .from('bookings')
            .select('*', { count: 'exact', head: true })
            .eq('user_id', (paymentTransaction as any).bookings?.user_id)
            .in('booking_status', ['confirmed', 'seat_locked'])
            .neq('id', bookingId);

          if (previousBookings === 0) {
            await adminClient.rpc('process_referral_reward', { p_booking_id: bookingId });
          }
        } catch (referralError) {
          console.error('Error processing referral reward:', referralError);
        }
      }
    }

    // A rejected booking didn't go ahead: give back its wallet money + coupon use.
    if (statusChanged && finalBookingStatus === 'rejected') {
      await releaseBookingHolds(adminClient, bookingId).catch((e) => console.error('releaseBookingHolds failed', e));
    }

    // Notify the customer (email + WhatsApp) now that the status is decided.
    // A rejected BALANCE payment (remaining_submitted → seat_locked) sends
    // nothing automatic: the seat-locked message would be misleading.
    const balanceRejected = previousStatus === 'remaining_submitted' && finalBookingStatus === 'seat_locked';
    if (statusChanged && !balanceRejected && ['seat_locked', 'confirmed', 'rejected'].includes(finalBookingStatus)) {
      await notifyBookingStatus(request.nextUrl.origin, bookingId, finalBookingStatus, rejectionReason);
    }

    // Rewrite the Telegram alerts for this payment so their Approve/Reject
    // buttons disappear wherever the decision was made.
    let reviewerName: string | null = typeof body.reviewerName === 'string' ? body.reviewerName : null;
    if (!reviewerName && reviewerId) {
      const { data: rp } = await adminClient.from('profiles').select('first_name, last_name').eq('id', reviewerId).maybeSingle();
      reviewerName = rp ? `${rp.first_name || ''} ${rp.last_name || ''}`.trim() || null : null;
    }
    const telegramUpdated = await resolveApprovalAlerts(transactionId, status, reviewerName ? `${reviewerName}${isInternalRequest(request) ? '' : ' (website)'}` : (isInternalRequest(request) ? null : 'website'));

    return NextResponse.json({
      success: true,
      message: `Payment transaction ${status === 'verified' ? 'verified' : 'rejected'} successfully`,
      bookingId,
      bookingStatus: finalBookingStatus,
      telegramUpdated,
    });
  } catch (error: any) {
    console.error('Error in review payment transaction API:', error);
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}

export const POST = withErrorLog('admin', 'Review payment', handlePOST);
