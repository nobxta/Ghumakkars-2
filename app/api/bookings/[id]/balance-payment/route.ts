import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireAuth } from '@/lib/auth-helpers';
import { withErrorLog } from '@/lib/error-log';
import { remainingOf } from '@/lib/booking-money';
import { getRazorpayConfig, bookingIdForOrder, BALANCE_PURPOSE, balanceReceipt } from '@/lib/razorpay';
import { razorpayClient } from '@/lib/razorpay-confirm';
import { recordBalancePayment, reconcileBalancePayments } from '@/lib/razorpay-links';

export const runtime = 'nodejs';

// Bookings whose balance the customer can pay online. Also after the trip.
const PAYABLE_STATUSES = ['seat_locked', 'confirmed', 'on_trip', 'completed'];

/**
 * POST /api/bookings/:id/balance-payment
 *   { action: 'order' }  → Razorpay order for the booking's remaining balance
 *   { action: 'verify', razorpay_order_id, razorpay_payment_id, razorpay_signature }
 *   { action: 'check' }  → ask Razorpay for a balance payment we missed
 *
 * The balance always goes through Razorpay (never a personal UPI) when the
 * payment mode is Razorpay. The amount is worked out here, never sent by the
 * browser.
 */
async function handlePOST(request: NextRequest, { params }: { params: { id: string } }) {
  const bookingId = params.id;
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;

  const body = await request.json().catch(() => ({}));
  const action = String(body.action || '');
  const admin = createAdminClient();

  const { data: booking } = await admin
    .from('bookings')
    .select('id, user_id, booking_status, payment_method, number_of_participants, total_price, final_amount, coupon_discount, wallet_amount_used, waived_amount, addons_total, amount_paid, is_offline_booking, primary_passenger_name, primary_passenger_email, primary_passenger_phone, trips(title, discounted_price), payment_transactions(amount, payment_status, amount_refunded)')
    .eq('id', bookingId)
    .single();
  if (!booking) return NextResponse.json({ error: 'Booking not found' }, { status: 404 });
  if ((booking as any).user_id !== auth.user.id) {
    return NextResponse.json({ error: 'Not your booking' }, { status: 403 });
  }

  let razorpay: any;
  try {
    razorpay = razorpayClient();
  } catch (e: any) {
    return NextResponse.json({ error: 'Online payment is not available right now. Please contact us.' }, { status: 500 });
  }
  const origin = request.nextUrl.origin;

  if (action === 'check') {
    const r = await reconcileBalancePayments(admin, razorpay, bookingId, origin);
    return NextResponse.json({ state: r.recorded > 0 ? 'paid' : r.inProgress ? 'in_progress' : 'unpaid' });
  }

  if (action === 'order') {
    const { data: settings } = await admin
      .from('payment_settings')
      .select('payment_mode')
      .order('created_at', { ascending: false })
      .limit(1)
      .single();
    if (!settings || !['razorpay', 'both'].includes(String(settings.payment_mode))) {
      return NextResponse.json({ error: 'Online payment is turned off. Please contact us to pay the balance.' }, { status: 400 });
    }
    if (!PAYABLE_STATUSES.includes(String((booking as any).booking_status))) {
      return NextResponse.json({ error: 'This booking has no balance to pay online.' }, { status: 400 });
    }
    if (((booking as any).payment_transactions || []).some((t: any) => t.payment_status === 'pending')) {
      return NextResponse.json({ error: 'A payment is already waiting for our team to verify it.' }, { status: 400 });
    }
    const trip = Array.isArray((booking as any).trips) ? (booking as any).trips[0] : (booking as any).trips;
    const remaining = Math.round(remainingOf(booking as any, trip));
    if (remaining <= 0) {
      return NextResponse.json({ error: 'Nothing left to pay on this booking.' }, { status: 400 });
    }

    const order = await razorpay.orders.create({
      amount: remaining * 100,
      currency: 'INR',
      receipt: balanceReceipt(bookingId),
      notes: { bookingId, userId: auth.user.id, purpose: BALANCE_PURPOSE },
    });

    const b: any = booking;
    return NextResponse.json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: getRazorpayConfig().key_id,
      description: `Balance for ${trip?.title || 'your trip'}`,
      prefill: { name: b.primary_passenger_name || '', email: b.primary_passenger_email || '', contact: b.primary_passenger_phone || '' },
    });
  }

  if (action === 'verify') {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body;
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return NextResponse.json({ error: 'Missing payment details' }, { status: 400 });
    }
    const expected = crypto
      .createHmac('sha256', getRazorpayConfig().key_secret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');
    if (expected !== razorpay_signature) {
      return NextResponse.json({ error: 'Invalid payment signature' }, { status: 400 });
    }

    const payment: any = await razorpay.payments.fetch(razorpay_payment_id);
    if (!['captured', 'authorized'].includes(payment.status) || payment.order_id !== razorpay_order_id) {
      return NextResponse.json({ error: 'Payment not successful' }, { status: 400 });
    }
    // Only a balance order our server made for THIS booking, paid in full.
    const order = await bookingIdForOrder(razorpay, razorpay_order_id);
    if (order.bookingId !== bookingId || order.purpose !== BALANCE_PURPOSE) {
      return NextResponse.json({ error: 'This payment does not belong to this booking' }, { status: 400 });
    }
    if (Number(payment.amount) < order.amountPaise) {
      return NextResponse.json({ error: 'Payment amount does not match the balance' }, { status: 400 });
    }

    await recordBalancePayment(admin, razorpay, bookingId, payment, origin);
    return NextResponse.json({ success: true, paymentId: razorpay_payment_id });
  }

  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}

export const POST = withErrorLog('payment', 'Booking balance payment', handlePOST);
