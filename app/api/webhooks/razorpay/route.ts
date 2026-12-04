import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import crypto from 'crypto';
import Razorpay from 'razorpay';
import { getRazorpayWebhookSecret, getRazorpayConfig, bookingIdForOrder, BALANCE_PURPOSE } from '@/lib/razorpay';
import { recordRazorpayBookingPayment } from '@/lib/razorpay-confirm';
import { syncRazorpayRefundTotals } from '@/lib/booking-admin-sync';
import { withErrorLog, logError } from '@/lib/error-log';

export const runtime = "nodejs";

async function handlePOST(request: NextRequest) {
  try {
    // Get webhook signature from headers
    const signature = request.headers.get('X-Razorpay-Signature');
    
    if (!signature) {
      console.error('Missing Razorpay signature in webhook request');
      return NextResponse.json(
        { error: 'Missing signature' },
        { status: 401 }
      );
    }

    // Get raw body for signature verification
    const body = await request.text();
    const webhookBody = JSON.parse(body);

    // Webhook secret from env vars only — never from the database.
    const adminClient = createAdminClient();
    let webhookSecret: string;
    try {
      webhookSecret = getRazorpayWebhookSecret();
    } catch (e: any) {
      console.error('Webhook secret not configured:', e.message);
      return NextResponse.json({ error: e.message }, { status: 500 });
    }

    // Verify webhook signature
    const expectedSignature = crypto
      .createHmac('sha256', webhookSecret)
      .update(body)
      .digest('hex');

    if (signature !== expectedSignature) {
      console.error('Invalid webhook signature');
      return NextResponse.json(
        { error: 'Invalid signature' },
        { status: 401 }
      );
    }

    // Handle different webhook events
    const event = webhookBody.event;
    const payload = webhookBody.payload;

    console.log('Razorpay webhook received:', event);

    switch (event) {
      case 'payment.captured':
      case 'payment.authorized':
        await handlePaymentSuccess(payload.payment.entity, adminClient);
        break;

      case 'payment.failed':
        await handlePaymentFailed(payload.payment.entity, adminClient);
        break;

      case 'payment_link.paid':
      case 'payment_link.partially_paid':
        // Balance payment through an admin-created link (booking id in its notes).
        if (payload.payment_link?.entity?.notes?.bookingId && payload.payment?.entity) {
          const { recordPaymentLinkPayment } = await import('@/lib/razorpay-links');
          await recordPaymentLinkPayment(
            adminClient,
            String(payload.payment_link.entity.notes.bookingId),
            payload.payment.entity,
            payload.payment_link.entity.id,
            process.env.NEXT_PUBLIC_APP_URL,
          );
        }
        break;

      case 'order.paid':
        if (payload.order?.entity) {
          await handleOrderPaid(payload.order.entity, adminClient);
        }
        break;

      case 'refund.created':
      case 'refund.processed':
      case 'refund.failed':
        if (payload.refund?.entity) {
          await handleRefundEvent(event, payload.refund.entity, adminClient);
        }
        break;

      case 'settlement.processed':
        if (payload.settlement?.entity) {
          try {
            const { recordSettlementFromWebhook } = await import('@/lib/razorpay-settlements');
            await recordSettlementFromWebhook(adminClient, payload.settlement.entity);
          } catch (e: any) {
            // Don't make Razorpay retry: the admin Settlements tab can re-sync.
            await logError({ category: 'webhook', process: 'Razorpay: record settlement', error: e, details: { settlement_id: payload.settlement.entity.id } });
          }
        }
        break;

      default:
        console.log(`Unhandled webhook event: ${event}`);
    }

    return NextResponse.json({ received: true });
  } catch (error: any) {
    console.error('Error processing Razorpay webhook:', error);
    return NextResponse.json(
      { error: error.message || 'Webhook processing failed' },
      { status: 500 }
    );
  }
}

async function handlePaymentSuccess(payment: any, adminClient: any) {
  try {
    const razorpayPaymentId = payment.id;
    const razorpayOrderId = payment.order_id;
    const amount = payment.amount / 100; // Convert from paise to rupees
    if (!razorpayOrderId) {
      console.log('Payment without an order — not a booking payment:', razorpayPaymentId);
      return;
    }

    // The order tells us which booking it was for (works even when a newer
    // checkout attempt replaced razorpay_order_id on the booking).
    const config = getRazorpayConfig();
    const razorpay = new Razorpay({ key_id: config.key_id, key_secret: config.key_secret });
    const order = await bookingIdForOrder(razorpay, razorpayOrderId);

    // Balance paid from the booking page: add it to the ledger, don't treat it
    // as a new booking payment.
    if (order.purpose === BALANCE_PURPOSE && order.bookingId) {
      if (order.amountPaise && Number(payment.amount) < order.amountPaise) {
        await logError({
          category: 'payment',
          process: 'Razorpay: balance payment smaller than order',
          message: `Paid ₹${amount} but the balance order was for ₹${order.amountPaise / 100}. Not recorded — check it manually.`,
          bookingId: order.bookingId,
          details: { razorpay_payment_id: razorpayPaymentId, razorpay_order_id: razorpayOrderId },
        });
        return;
      }
      const { recordBalancePayment } = await import('@/lib/razorpay-links');
      await recordBalancePayment(adminClient, razorpay, order.bookingId, payment, process.env.NEXT_PUBLIC_APP_URL);
      return;
    }

    const bookingSelect = 'id, final_amount, total_price, coupon_discount, wallet_amount_used, waived_amount, payment_method, trip_id, number_of_participants, booking_status, payment_status, razorpay_payment_id, addons_total, trips(discounted_price)';
    let booking: any = null;
    if (order.bookingId) {
      const { data } = await adminClient.from('bookings').select(bookingSelect).eq('id', order.bookingId).maybeSingle();
      booking = data;
    }
    if (!booking) {
      const { data: bookings } = await adminClient
        .from('bookings')
        .select(bookingSelect)
        .or(`razorpay_payment_id.eq.${razorpayPaymentId},razorpay_order_id.eq.${razorpayOrderId}`)
        .limit(1);
      booking = bookings?.[0];
    }

    if (!booking) {
      console.error('Booking not found for payment:', razorpayPaymentId);
      return;
    }

    // The whole order amount must have been paid.
    if (order.amountPaise && Number(payment.amount) < order.amountPaise) {
      await logError({
        category: 'payment',
        process: 'Razorpay: payment smaller than order',
        message: `Paid ₹${amount} but the order was for ₹${order.amountPaise / 100}. Booking not confirmed — check it manually.`,
        bookingId: booking.id,
        details: { razorpay_payment_id: razorpayPaymentId, razorpay_order_id: razorpayOrderId },
      });
      return;
    }

    // Already recorded (verify route, or a redelivered webhook).
    if (booking.razorpay_payment_id === razorpayPaymentId) {
      console.log('Payment already processed for booking:', booking.id);
      return;
    }

    // Capture, confirm + seats (once), ledger, add-ons, referral, notifications.
    const { claimed } = await recordRazorpayBookingPayment(adminClient, razorpay, booking.id, payment, {
      origin: process.env.NEXT_PUBLIC_APP_URL,
      source: 'webhook',
    });
    if (!claimed) {
      console.log('Payment already processed for booking:', booking.id);
      return;
    }

    console.log('Payment success processed for booking:', booking.id);
  } catch (error: any) {
    console.error('Error handling payment success:', error);
    await logError({ category: 'webhook', process: 'Razorpay: record successful payment', error, userEmail: payment?.email, details: { razorpay_payment_id: payment?.id, razorpay_order_id: payment?.order_id } });
    // Fail the webhook so Razorpay retries it (recording is idempotent).
    throw error;
  }
}

async function handlePaymentFailed(payment: any, adminClient: any) {
  try {
    const razorpayPaymentId = payment.id;
    const razorpayOrderId = payment.order_id;

    // Find booking
    const { data: bookings, error: bookingError } = await adminClient
      .from('bookings')
      .select('id, booking_status, payment_status')
      .or(`razorpay_payment_id.eq.${razorpayPaymentId},razorpay_order_id.eq.${razorpayOrderId}`)
      .limit(1);

    const booking = bookings?.[0];

    await logError({
      category: 'payment',
      process: 'Razorpay payment failed',
      message: payment.error_description || 'Payment failed',
      code: payment.error_code,
      userEmail: payment.email,
      bookingId: booking?.id,
      details: {
        reason: payment.error_reason,
        source: payment.error_source,
        step: payment.error_step,
        method: payment.method,
        bank: payment.bank,
        wallet: payment.wallet,
        upi: payment.vpa,
        amount: (payment.amount || 0) / 100,
        currency: payment.currency,
        contact: payment.contact,
        razorpay_payment_id: razorpayPaymentId,
        razorpay_order_id: razorpayOrderId,
        bookingFound: !!booking,
      },
    });

    if (bookingError || !booking) {
      console.error('Booking not found for failed payment:', razorpayPaymentId);
      return;
    }

    // Only update if booking is still pending
    if (booking.booking_status === 'pending') {
      await adminClient
        .from('bookings')
        .update({
          payment_status: 'failed',
          razorpay_response: payment,
        })
        .eq('id', booking.id);

      console.log('Payment failed processed for booking:', booking.id);
    }
  } catch (error: any) {
    console.error('Error handling payment failed:', error);
    await logError({ category: 'webhook', process: 'Razorpay: record failed payment', error, details: { razorpay_payment_id: payment?.id } });
  }
}

async function handleOrderPaid(order: any, adminClient: any) {
  // Handle order.paid event if needed
  // This event is triggered when all payments for an order are captured
  console.log('Order paid event received:', order.id);
}



async function handleRefundEvent(event: string, refund: any, adminClient: any) {
  const rzpPaymentId = refund.payment_id;
  const rzpRefundId = refund.id;
  const amount = (refund.amount || 0) / 100;
  const status = event === 'refund.processed' ? 'processed' : event === 'refund.failed' ? 'failed' : (refund.status || 'pending');

  if (status === 'failed') {
    await logError({
      category: 'payment',
      process: 'Refund failed',
      message: refund.error_description || refund.notes?.reason || 'Razorpay could not process the refund',
      code: refund.error_code,
      details: { amount, razorpay_refund_id: rzpRefundId, razorpay_payment_id: rzpPaymentId, speed: refund.speed_processed || refund.speed_requested },
    });
  }

  // Find the payment_transaction
  const { data: pt } = await adminClient
    .from('payment_transactions')
    .select('id, booking_id, amount, amount_refunded')
    .or(`razorpay_payment_id.eq.${rzpPaymentId},transaction_id.eq.${rzpPaymentId}`)
    .limit(1)
    .single();

  if (!pt) {
    console.error('[refund] payment_transaction not found for', rzpPaymentId);
    return;
  }

  // Upsert refund record
  const { data: existing } = await adminClient
    .from('payment_refunds')
    .select('id, status')
    .eq('razorpay_refund_id', rzpRefundId)
    .maybeSingle();

  if (existing) {
    await adminClient.from('payment_refunds').update({
      status,
      processed_at: status === 'processed' ? new Date().toISOString() : null,
      razorpay_raw: refund,
    }).eq('id', existing.id);
  } else {
    await adminClient.from('payment_refunds').insert([{
      payment_id: pt.id,
      razorpay_refund_id: rzpRefundId,
      amount,
      currency: refund.currency || 'INR',
      status,
      reason: refund.notes?.reason || null,
      notes: refund.notes || null,
      processed_at: status === 'processed' ? new Date().toISOString() : null,
      razorpay_raw: refund,
    }]);
  }

  // Recompute totals from payment_refunds instead of adding — webhooks can be
  // redelivered and the admin refund route may already have counted this refund.
  // Also reverts the payment's status if the refund failed.
  await syncRazorpayRefundTotals(adminClient, pt.id);
}

export const POST = withErrorLog('webhook', 'Razorpay webhook', handlePOST, { alsoLog: [401] });
