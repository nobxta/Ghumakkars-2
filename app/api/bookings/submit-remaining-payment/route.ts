import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { notifyBookingStatus } from '@/lib/booking-notify';
import { withErrorLog } from '@/lib/error-log';
import { remainingOf } from '@/lib/booking-money';

export const runtime = "nodejs";

async function handlePOST(request: NextRequest) {
  try {
    // Verify user is authenticated
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const { bookingId, transactionId } = await request.json();

    if (!bookingId || !transactionId) {
      return NextResponse.json(
        { error: 'bookingId and transactionId are required' },
        { status: 400 }
      );
    }

    // Use admin client to fetch booking and verify ownership
    const adminClient = createAdminClient();

    const { data: booking, error: bookingError } = await adminClient
      .from('bookings')
      .select('user_id, trips(discounted_price), number_of_participants, final_amount, total_price, payment_method, payment_mode, coupon_discount, wallet_amount_used, waived_amount, addons_total, amount_paid, is_offline_booking, booking_status, payment_transactions(amount, payment_status, amount_refunded)')
      .eq('id', bookingId)
      .single();

    if (bookingError || !booking) {
      return NextResponse.json(
        { error: 'Booking not found' },
        { status: 404 }
      );
    }

    // Verify user owns this booking
    if (booking.user_id !== user.id) {
      return NextResponse.json(
        { error: 'Unauthorized - You can only submit payments for your own bookings' },
        { status: 403 }
      );
    }

    if (!['seat_locked', 'remaining_submitted', 'confirmed', 'on_trip', 'completed', 'referred'].includes(String(booking.booking_status))) {
      return NextResponse.json(
        { error: 'A balance payment can only be submitted for a seat-locked or confirmed booking.' },
        { status: 400 }
      );
    }

    // Remaining = full price (incl. add-ons, minus coupon/wallet/write-off) minus
    // money already received — the same math the booking page shows.
    const tripRel: any = Array.isArray((booking as any).trips) ? (booking as any).trips[0] : (booking as any).trips;
    const remainingAmount = Math.max(0, Math.round(remainingOf(booking as any, tripRel)));

    if (remainingAmount <= 0) {
      return NextResponse.json(
        { error: 'No remaining payment required' },
        { status: 400 }
      );
    }

    // Guard against a duplicate remaining submission already awaiting review.
    const hasPendingRemaining = ((booking as any).payment_transactions || []).some(
      (t: any) => t.payment_status === 'pending'
    );
    if (hasPendingRemaining) {
      return NextResponse.json(
        { error: 'A payment is already submitted and waiting for our team to verify it.' },
        { status: 400 }
      );
    }

    // Create payment transaction using admin client
    const { error: transactionError } = await adminClient
      .from('payment_transactions')
      .insert([
        {
          booking_id: bookingId,
          user_id: user.id,
          transaction_id: String(transactionId).trim().slice(0, 100),
          amount: remainingAmount,
          payment_type: 'remaining',
          payment_status: 'pending',
          // Balance payments are submitted as a UPI/bank reference for review.
          payment_mode: 'manual',
        },
      ]);

    if (transactionError) {
      console.error('Error creating payment transaction:', transactionError);
      return NextResponse.json(
        { error: transactionError.message || 'Failed to create payment transaction' },
        { status: 500 }
      );
    }

    // Only the booking status changes here. Money fields stay as they are: the
    // ledger is the source of truth, and the payment status updates when an
    // admin verifies (or rejects) this payment.
    if (booking.booking_status === 'seat_locked') {
      const { error: updateError } = await adminClient
        .from('bookings')
        .update({ booking_status: 'remaining_submitted' })
        .eq('id', bookingId);

      if (updateError) {
        console.error('Error updating booking:', updateError);
        return NextResponse.json(
          { error: updateError.message || 'Failed to update booking' },
          { status: 500 }
        );
      }
    }

    // Tell the customer we got it + Telegram approval request for admins.
    await notifyBookingStatus(request.nextUrl.origin, bookingId, 'pending');

    return NextResponse.json({
      success: true,
      message: 'Remaining payment submitted successfully',
    });
  } catch (error: any) {
    console.error('Error in submit remaining payment API:', error);
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}

export const POST = withErrorLog('payment', 'Submit remaining payment', handlePOST);
