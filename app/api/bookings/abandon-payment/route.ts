import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { withErrorLog } from '@/lib/error-log';
import { cancelUnpaidOnlineBooking } from '@/lib/booking-holds';
import { reconcileRazorpayBooking } from '@/lib/razorpay-confirm';

export const runtime = 'nodejs';

/**
 * Mark a Razorpay pending booking as abandoned/cancelled when user closes
 * the payment window without paying or when payment times out.
 * Keeps abandoned attempts out of the main booking list (no spam).
 */
async function handlePOST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const bookingId = body?.bookingId ?? body?.booking_id;
    if (!bookingId || typeof bookingId !== 'string') {
      return NextResponse.json({ error: 'bookingId is required' }, { status: 400 });
    }

    const adminClient = createAdminClient();
    const { data: booking, error: fetchError } = await adminClient
      .from('bookings')
      .select('id, user_id, booking_status, payment_status, payment_mode, razorpay_order_id, razorpay_payment_id')
      .eq('id', bookingId)
      .single();

    if (fetchError || !booking) {
      return NextResponse.json({ error: 'Booking not found' }, { status: 404 });
    }

    if (booking.user_id !== user.id) {
      return NextResponse.json({ error: 'You can only abandon your own booking' }, { status: 403 });
    }

    // Only cancel if still pending and not paid (no razorpay_payment_id means they never completed payment)
    const isPending = booking.booking_status === 'pending';
    const isRazorpay = booking.payment_mode === 'razorpay';
    const notPaid = booking.payment_status !== 'paid' && !booking.razorpay_payment_id;

    if (!isPending || !isRazorpay || !notPaid) {
      return NextResponse.json(
        { success: true, message: 'Booking already processed or not eligible for abandon' }
      );
    }

    // The checkout window closing does NOT mean nothing was paid: with UPI the
    // money often goes through in the UPI app while the window is closed or the
    // page reloads. Ask Razorpay first; if it was paid, confirm the booking.
    if (booking.razorpay_order_id) {
      const state = await reconcileRazorpayBooking(adminClient, bookingId, request.nextUrl.origin);
      if (state === 'paid') {
        return NextResponse.json({ success: true, paid: true, message: 'Payment received. Booking confirmed.' });
      }
      if (state === 'unknown' || state === 'in_progress') {
        // Still going through (UPI) or can't check — leave it; the
        // stale-checkout sweep decides after 30 minutes.
        return NextResponse.json({ success: true, message: 'Could not check the payment yet.' });
      }
    }

    // Cancels only while still unpaid, and gives back wallet money + coupon use.
    const cancelled = await cancelUnpaidOnlineBooking(
      adminClient,
      bookingId,
      'Payment not completed (window closed or timed out).',
    );

    return NextResponse.json({
      success: true,
      message: cancelled ? 'Booking marked as payment failed.' : 'Booking already processed or not eligible for abandon',
    });
  } catch (error: any) {
    console.error('Error in abandon-payment:', error);
    return NextResponse.json(
      { error: error?.message || 'Internal server error' },
      { status: 500 }
    );
  }
}

export const POST = withErrorLog('booking', 'Cancel unpaid booking', handlePOST);
