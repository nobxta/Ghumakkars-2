import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import Razorpay from 'razorpay';
import { createAdminClient } from '@/lib/supabase/admin';
import crypto from 'crypto';
import { getRazorpayConfig, bookingIdForOrder } from '@/lib/razorpay';
import { recordRazorpayBookingPayment } from '@/lib/razorpay-confirm';
import { withErrorLog } from '@/lib/error-log';

export const runtime = "nodejs";

async function handlePOST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, bookingId } = await request.json();

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return NextResponse.json({ error: 'Missing payment details' }, { status: 400 });
    }

    // Keys come from env vars — never from the database.
    const adminClient = createAdminClient();
    let config;
    try {
      config = getRazorpayConfig();
    } catch (e: any) {
      return NextResponse.json({ error: e.message }, { status: 500 });
    }

    // Verify signature
    const text = `${razorpay_order_id}|${razorpay_payment_id}`;
    const generatedSignature = crypto
      .createHmac('sha256', config.key_secret)
      .update(text)
      .digest('hex');

    if (generatedSignature !== razorpay_signature) {
      return NextResponse.json({ error: 'Invalid payment signature' }, { status: 400 });
    }

    // Fetch payment details from Razorpay
    const razorpay = new Razorpay({ key_id: config.key_id, key_secret: config.key_secret });

    const payment: any = await razorpay.payments.fetch(razorpay_payment_id);

    if (payment.status !== 'captured' && payment.status !== 'authorized') {
      return NextResponse.json({ error: 'Payment not successful' }, { status: 400 });
    }
    if (payment.order_id !== razorpay_order_id) {
      return NextResponse.json({ error: 'This payment does not belong to this order' }, { status: 400 });
    }

    const paymentAmount = typeof payment.amount === 'number' ? payment.amount : parseInt(String(payment.amount || 0));
    const amountInRupees = paymentAmount / 100; // Convert from paise to rupees

    // Update booking with payment details (only if bookingId provided)
    if (bookingId) {
      // 1. Verify booking exists and belongs to the authenticated user
      const { data: existingBooking, error: fetchBookingError } = await adminClient
        .from('bookings')
        .select('id, user_id, razorpay_order_id, razorpay_payment_id, final_amount, total_price, coupon_discount, wallet_amount_used, addons_total, waived_amount, amount_paid, payment_method, booking_status, trip_id, number_of_participants, trips(discounted_price), payment_transactions(amount, payment_status, amount_refunded)')
        .eq('id', bookingId)
        .single();

      if (fetchBookingError || !existingBooking) {
        return NextResponse.json({ error: 'Booking not found' }, { status: 404 });
      }

      if (existingBooking.user_id !== user.id) {
        return NextResponse.json(
          { error: 'You can only confirm payment for your own booking' },
          { status: 403 }
        );
      }

      // 2. The payment must belong to a Razorpay order that our server created
      // for THIS booking (the booking id is in the order notes). Without this,
      // one real payment could be replayed to confirm any other booking. Any
      // order for the booking counts — not just the latest — so a slow payment
      // on an earlier checkout attempt still confirms the booking.
      const order = await bookingIdForOrder(razorpay, razorpay_order_id);
      if (order.bookingId !== bookingId) {
        return NextResponse.json(
          { error: 'This payment does not belong to this booking' },
          { status: 400 }
        );
      }

      // Already recorded (webhook got here first, or this is a replay): don't
      // touch the booking again — it may have been cancelled by an admin since.
      if ((existingBooking as any).razorpay_payment_id === razorpay_payment_id) {
        return NextResponse.json({ success: true, alreadyProcessed: true, paymentId: razorpay_payment_id, amount: amountInRupees });
      }

      // 3. The full order amount must have been paid. The order amount was
      // checked against the booking when the order was created.
      if (paymentAmount < order.amountPaise) {
        return NextResponse.json(
          { error: 'Payment amount does not match booking amount' },
          { status: 400 }
        );
      }

      // 4. Capture, confirm the booking + seats (once), ledger row, add-ons,
      // referral reward and notifications — shared with the webhook and the
      // server-side Razorpay check so all three behave the same.
      const { claimed } = await recordRazorpayBookingPayment(adminClient, razorpay, bookingId, payment, {
        origin: request.nextUrl.origin,
        source: 'browser',
      });
      if (!claimed) {
        return NextResponse.json({
          success: true,
          alreadyProcessed: true,
          paymentId: razorpay_payment_id,
          amount: amountInRupees,
        });
      }
    }

    return NextResponse.json({
      success: true,
      paymentId: razorpay_payment_id,
      amount: amountInRupees,
    });
  } catch (error: any) {
    console.error('Error verifying Razorpay payment:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to verify payment' },
      { status: 500 }
    );
  }
}

export const POST = withErrorLog('payment', 'Verify Razorpay payment', handlePOST);
