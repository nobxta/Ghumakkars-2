import type { SupabaseClient } from '@supabase/supabase-js';
import { syncBookingPaymentMirrors } from '@/lib/booking-admin-sync';
import { markBookingAddonsPaid } from '@/lib/addons-server';
import { notifyBookingStatus, notifyAdminsInfo } from '@/lib/booking-notify';
import { ensureCaptured, BALANCE_PURPOSE, balanceReceipt } from '@/lib/razorpay';

/**
 * Razorpay Payment Links are used to collect a booking's BALANCE (the booking is
 * already seat-locked/confirmed). The booking id is stored in the link's notes.
 *
 * recordPaymentLinkPayment is called by the webhook (payment_link.paid) and by
 * the admin Payment Links tab when it lists links, so a paid link is recorded
 * even if the webhook never arrives. It is safe to call any number of times:
 * the ledger row is keyed on the Razorpay payment id.
 */

export const LINK_SOURCE = 'ghumakkars_admin_balance';

export async function recordPaymentLinkPayment(
  admin: SupabaseClient,
  bookingId: string,
  payment: any,
  linkId: string | null,
  origin?: string | null,
): Promise<{ recorded: boolean }> {
  if (!payment?.id || !['captured', 'authorized'].includes(payment.status)) return { recorded: false };

  const { data: existing } = await admin
    .from('payment_transactions')
    .select('id')
    .eq('transaction_id', payment.id)
    .maybeSingle();
  if (existing) return { recorded: false };

  const { data: booking } = await admin
    .from('bookings')
    .select('id, user_id, booking_status, payment_method')
    .eq('id', bookingId)
    .maybeSingle();
  if (!booking) return { recorded: false };

  const p = payment;
  const acquirer = p.acquirer_data || {};
  const { data: inserted, error } = await admin.from('payment_transactions').insert([{
    booking_id: bookingId,
    user_id: (booking as any).user_id,
    transaction_id: p.id,
    razorpay_order_id: p.order_id || null,
    razorpay_payment_id: p.id,
    amount: Number(p.amount) / 100,
    currency: p.currency || 'INR',
    payment_type: 'remaining',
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
    customer_email: p.email || null,
    customer_phone: p.contact || null,
    paid_at: p.created_at ? new Date(p.created_at * 1000).toISOString() : new Date().toISOString(),
    razorpay_raw: linkId ? { ...p, payment_link_id: linkId } : p,
  }]).select('id').single();
  if (error || !inserted) return { recorded: false };

  // The table has no unique key on the payment id, so if the webhook and the
  // admin tab recorded it at the same moment, keep the oldest row only.
  const { data: dupes } = await admin
    .from('payment_transactions')
    .select('id, created_at')
    .eq('transaction_id', p.id)
    .order('created_at', { ascending: true })
    .order('id', { ascending: true });
  if (dupes && dupes.length > 1) {
    const keep = dupes[0].id;
    await admin.from('payment_transactions').delete().in('id', dupes.slice(1).map((d: any) => d.id));
    if (keep !== (inserted as any).id) return { recorded: false };
  }

  const money = await syncBookingPaymentMirrors(admin, bookingId);
  const status = String((booking as any).booking_status);

  // Fully paid → confirm a seat-locked booking (seats are already held).
  if (money?.status === 'paid') {
    await markBookingAddonsPaid(admin, bookingId).catch(() => {});
    if (status === 'seat_locked' || status === 'remaining_submitted') {
      const { data: moved } = await admin
        .from('bookings')
        .update({ booking_status: 'confirmed' })
        .eq('id', bookingId)
        .in('booking_status', ['seat_locked', 'remaining_submitted'])
        .select('id');
      if (moved && moved.length > 0) await notifyBookingStatus(origin, bookingId, 'confirmed');
    }
  }
  await notifyAdminsInfo(bookingId, 'razorpay_confirmed').catch(() => {});
  return { recorded: true };
}

/** Record the payments of a paid link (fetches full payment details). */
export async function recordPaidLink(admin: SupabaseClient, razorpay: any, link: any, origin?: string | null) {
  const bookingId = link?.notes?.bookingId;
  if (!bookingId || !['paid', 'partially_paid'].includes(link.status)) return 0;
  let n = 0;
  for (const lp of link.payments || []) {
    if (!lp?.payment_id || !['captured', 'authorized'].includes(lp.status)) continue;
    const { data: existing } = await admin
      .from('payment_transactions')
      .select('id')
      .eq('transaction_id', lp.payment_id)
      .maybeSingle();
    if (existing) continue;
    const payment = await razorpay.payments.fetch(lp.payment_id);
    const r = await recordPaymentLinkPayment(admin, String(bookingId), payment, link.id, origin);
    if (r.recorded) n++;
  }
  return n;
}

/**
 * The customer paid their balance from the booking page (a Razorpay order with
 * notes.purpose = 'balance'). Capture it if needed, then record it the same way
 * as a payment-link payment: ledger row, mirrors, confirm when fully paid.
 * Callers must already have checked the payment belongs to this booking's order.
 */
export async function recordBalancePayment(
  admin: SupabaseClient,
  razorpay: any,
  bookingId: string,
  rawPayment: any,
  origin?: string | null,
): Promise<{ recorded: boolean }> {
  const payment = await ensureCaptured(razorpay, rawPayment);
  return recordPaymentLinkPayment(admin, bookingId, payment, null, origin);
}

/**
 * Ask Razorpay for balance payments on this booking that we haven't recorded
 * (browser closed after paying, webhook missed) and record them. Returns how
 * many were recorded, plus whether one is still in progress.
 */
export async function reconcileBalancePayments(
  admin: SupabaseClient,
  razorpay: any,
  bookingId: string,
  origin?: string | null,
): Promise<{ recorded: number; inProgress: boolean }> {
  const res: any = await razorpay.orders.all({ receipt: balanceReceipt(bookingId), count: 25 });
  let recorded = 0;
  let inProgress = false;
  for (const order of res?.items || []) {
    if (order?.notes?.purpose !== BALANCE_PURPOSE || String(order?.notes?.bookingId) !== bookingId) continue;
    const pays: any = await razorpay.orders.fetchPayments(order.id);
    for (const p of pays?.items || []) {
      if (p.status === 'created') inProgress = true;
      if (!['captured', 'authorized'].includes(p.status) || Number(p.amount) < Number(order.amount)) continue;
      const r = await recordBalancePayment(admin, razorpay, bookingId, p, origin);
      if (r.recorded) recorded++;
    }
  }
  return { recorded, inProgress };
}

/** Indian mobile number in the +91XXXXXXXXXX form Razorpay expects, or undefined. */
export function toRazorpayContact(phone?: string | null): string | undefined {
  const digits = String(phone || '').replace(/\D/g, '');
  const ten = digits.length > 10 ? digits.slice(-10) : digits;
  return /^[6-9]\d{9}$/.test(ten) ? `+91${ten}` : undefined;
}
