import type { SupabaseClient } from '@supabase/supabase-js';
import Razorpay from 'razorpay';
import { getRazorpayConfig, ensureCaptured, findPaidRazorpayPayment } from '@/lib/razorpay';

export { findPaidRazorpayPayment };
import { claimBookingSeats, CLAIM_LOCKED_STATUSES } from '@/lib/booking-admin-sync';
import { markBookingAddonsPaid } from '@/lib/addons-server';
import { derivePaymentStatus, owedOf } from '@/lib/booking-money';
import { notifyBookingStatus, notifyAdminsInfo } from '@/lib/booking-notify';
import { logError } from '@/lib/error-log';

/**
 * One place that turns a successful Razorpay payment into a confirmed booking.
 *
 * Three things can find a payment: the browser (verify route), the Razorpay
 * webhook, and the server asking Razorpay directly (reconcile). The browser is
 * unreliable — on phones the UPI app switch often kills or reloads the tab, so
 * the success handler never runs — so the server must be able to find and
 * record the payment on its own. All three use this, so the result is the same
 * whichever gets there first, and only the first one confirms + notifies.
 */

export function razorpayClient() {
  const config = getRazorpayConfig();
  return new Razorpay({ key_id: config.key_id, key_secret: config.key_secret });
}

/**
 * Record a successful payment for a booking: capture it if needed, confirm the
 * booking + add seats (once), write the ledger row, settle add-ons, referral
 * reward and send the customer/admin notifications. Callers must already have
 * checked the payment belongs to this booking and covers its order.
 */
export async function recordRazorpayBookingPayment(
  admin: SupabaseClient,
  razorpay: any,
  bookingId: string,
  rawPayment: any,
  opts: { origin?: string | null; source: 'browser' | 'webhook' | 'reconcile' },
): Promise<{ claimed: boolean; bookingStatus?: string }> {
  const { data: booking } = await admin
    .from('bookings')
    .select('id, user_id, razorpay_payment_id, final_amount, total_price, coupon_discount, wallet_amount_used, addons_total, waived_amount, payment_method, booking_status, trip_id, number_of_participants, trips(discounted_price)')
    .eq('id', bookingId)
    .single();
  if (!booking) return { claimed: false };

  // Already recorded (another path got here first, or a replay).
  if ((booking as any).razorpay_payment_id === rawPayment.id) return { claimed: false };

  const payment = await ensureCaptured(razorpay, rawPayment);
  const amount = Number(payment.amount) / 100;
  const owed = owedOf(booking as any, (booking as any).trips);
  const paymentStatus = derivePaymentStatus(amount, owed, false);
  const bookingStatus = (booking as any).payment_method === 'seat_lock' ? 'seat_locked' : 'confirmed';
  const wasCancelled = (booking as any).booking_status === 'cancelled';

  const { claimed } = await claimBookingSeats(admin, bookingId, {
    payment_mode: 'razorpay',
    payment_status: paymentStatus,
    amount_paid: amount,
    reference_id: payment.id,
    razorpay_order_id: payment.order_id,
    razorpay_payment_id: payment.id,
    razorpay_response: payment,
    booking_status: bookingStatus,
    rejection_reason: null,
  });
  if (!claimed) return { claimed: false };

  const p: any = payment;
  const acquirer = p.acquirer_data || {};
  const txn = {
    booking_id: bookingId,
    user_id: (booking as any).user_id,
    transaction_id: p.id,
    razorpay_order_id: p.order_id,
    razorpay_payment_id: p.id,
    amount,
    currency: p.currency || 'INR',
    payment_type: (booking as any).payment_method === 'seat_lock' ? 'seat_lock' : 'full',
    payment_status: 'verified',
    payment_mode: 'razorpay',
    payment_method: p.method || null,
    captured: !!p.captured,
    vpa: p.vpa || null,
    upi_provider: acquirer.upi_provider || null,
    card_network: p.card?.network || null,
    card_type: p.card?.type || null,
    card_last4: p.card?.last4 || null,
    card_issuer: p.card?.issuer || null,
    bank: p.bank || null,
    wallet: p.wallet || null,
    customer_name: p.notes?.name || null,
    customer_email: p.email || null,
    customer_phone: p.contact || null,
    paid_at: p.created_at ? new Date(p.created_at * 1000).toISOString() : new Date().toISOString(),
    razorpay_raw: p,
  };
  const { data: existing } = await admin
    .from('payment_transactions')
    .select('id')
    .eq('booking_id', bookingId)
    .eq('transaction_id', p.id)
    .maybeSingle();
  if (existing) {
    await admin.from('payment_transactions').update(txn).eq('id', existing.id);
  } else {
    await admin.from('payment_transactions').insert([txn]);
  }

  // Full payment settles the add-ons too; seat-lock leaves them in the balance.
  if ((booking as any).payment_method !== 'seat_lock') {
    await markBookingAddonsPaid(admin, bookingId).catch(() => {});
  }

  // Referral reward on the customer's first confirmed booking.
  try {
    const { count } = await admin
      .from('bookings')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', (booking as any).user_id)
      .in('booking_status', ['confirmed', 'seat_locked'])
      .neq('id', bookingId);
    if (count === 0) await admin.rpc('process_referral_reward', { p_booking_id: bookingId });
  } catch (e) {
    console.error('Referral reward failed:', e);
  }

  // The webhook beating the browser is normal now that it works, so only note
  // payments the browser missed (server check) or that revived a cancelled booking.
  if (opts.source === 'reconcile' || wasCancelled) {
    await logError({
      category: 'payment',
      level: wasCancelled ? 'error' : 'warning',
      process: 'Razorpay payment found by server',
      message: `Payment ${p.id} was confirmed by the ${opts.source === 'webhook' ? 'Razorpay webhook' : 'server check with Razorpay'}, not the customer's browser.${wasCancelled ? ' The booking had been auto-cancelled as unpaid and is now restored — check its wallet/coupon discount.' : ''}`,
      bookingId,
      details: { razorpay_payment_id: p.id, razorpay_order_id: p.order_id, amount, was_cancelled: wasCancelled },
    }).catch(() => {});
  }

  // Exactly one customer message, matching the real status.
  await notifyBookingStatus(opts.origin, bookingId, bookingStatus);
  await notifyAdminsInfo(bookingId, 'razorpay_confirmed');
  return { claimed: true, bookingStatus };
}

/**
 * Check with Razorpay whether an online booking that still looks unpaid was in
 * fact paid, and confirm it if so. Safe to call any number of times.
 * Returns 'paid' when the booking is (now) paid, 'unpaid' when Razorpay has no
 * successful payment, 'in_progress' when a payment was started but isn't done,
 * 'unknown' when Razorpay couldn't be asked.
 */
export async function reconcileRazorpayBooking(
  admin: SupabaseClient,
  bookingId: string,
  origin?: string | null,
): Promise<'paid' | 'unpaid' | 'in_progress' | 'unknown' | 'not_applicable'> {
  const { data: b } = await admin
    .from('bookings')
    .select('id, booking_status, payment_mode, razorpay_order_id, razorpay_payment_id')
    .eq('id', bookingId)
    .single();
  if (!b) return 'not_applicable';
  if ((b as any).razorpay_payment_id) return 'paid';
  if (CLAIM_LOCKED_STATUSES.includes(String((b as any).booking_status))) return 'not_applicable';
  if ((b as any).payment_mode !== 'razorpay' && !(b as any).razorpay_order_id) return 'not_applicable';

  let razorpay: any;
  try {
    razorpay = razorpayClient();
  } catch {
    return 'unknown';
  }
  let found;
  try {
    found = await findPaidRazorpayPayment(razorpay, bookingId, [(b as any).razorpay_order_id]);
  } catch {
    return 'unknown';
  }
  if (!found) return 'unpaid';
  if ('inProgress' in found) return 'in_progress';

  await recordRazorpayBookingPayment(admin, razorpay, bookingId, found.payment, { origin, source: 'reconcile' });
  return 'paid';
}

/**
 * Check recent online bookings that are still pending with Razorpay and confirm
 * the paid ones. Runs when admins load bookings, so a payment that neither the
 * browser nor the webhook reported doesn't sit as "pending".
 */
export async function reconcilePendingOnlineBookings(admin: SupabaseClient, limit = 5) {
  const olderThan = new Date(Date.now() - 2 * 60 * 1000).toISOString();
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const { data: rows } = await admin
    .from('bookings')
    .select('id')
    .eq('booking_status', 'pending')
    .eq('payment_mode', 'razorpay')
    .is('razorpay_payment_id', null)
    .not('razorpay_order_id', 'is', null)
    .lt('created_at', olderThan)
    .gt('created_at', since)
    .order('created_at', { ascending: false })
    .limit(limit);
  let confirmed = 0;
  for (const r of rows || []) {
    const state = await reconcileRazorpayBooking(admin, r.id).catch(() => 'unknown');
    if (state === 'paid') confirmed++;
  }
  return confirmed;
}
