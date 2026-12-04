/**
 * Razorpay configuration loader.
 *
 * Reads keys from environment variables — never from the database. Storing live
 * payment secrets in a database row that the admin client can read is a security
 * breach: anyone with admin DB access could exfiltrate them.
 *
 * Required env vars:
 *   RAZORPAY_KEY_ID
 *   RAZORPAY_KEY_SECRET
 *   RAZORPAY_WEBHOOK_SECRET   (only for /api/webhooks/razorpay)
 */

export interface RazorpayConfig {
  key_id: string;
  key_secret: string;
}

/** Throws a descriptive error if either env var is missing. */
export function getRazorpayConfig(): RazorpayConfig {
  const key_id = process.env.RAZORPAY_KEY_ID;
  const key_secret = process.env.RAZORPAY_KEY_SECRET;
  if (!key_id || !key_secret) {
    throw new Error(
      'Razorpay is not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in environment variables (the server .env file).'
    );
  }
  return { key_id, key_secret };
}

/** Returns the webhook secret, or throws if not set. */
export function getRazorpayWebhookSecret(): string {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) {
    throw new Error(
      'RAZORPAY_WEBHOOK_SECRET not configured. Set it in environment variables to verify webhook signatures.'
    );
  }
  return secret;
}

/** Just the public key id — safe to send to client. */
export function getRazorpayPublicKey(): string {
  return getRazorpayConfig().key_id;
}

/**
 * Make sure an "authorized" payment is actually captured. If the Razorpay
 * account doesn't auto-capture, an authorized payment is refunded to the
 * customer after a few days — so we capture it before confirming a booking.
 * Returns the (possibly refreshed) payment.
 */
export async function ensureCaptured(razorpay: any, payment: any): Promise<any> {
  if (!payment || payment.status !== 'authorized') return payment;
  try {
    return await razorpay.payments.capture(payment.id, payment.amount, payment.currency || 'INR');
  } catch (e) {
    // Someone else (auto-capture, the webhook) may have captured it meanwhile.
    const fresh = await razorpay.payments.fetch(payment.id);
    if (fresh?.status === 'captured') return fresh;
    throw e;
  }
}

/** The booking a Razorpay order was created for (we put it in the order notes). */
export async function bookingIdForOrder(razorpay: any, orderId: string): Promise<{ bookingId: string | null; amountPaise: number; purpose: string | null }> {
  const order = await razorpay.orders.fetch(orderId);
  return {
    bookingId: order?.notes?.bookingId ? String(order.notes.bookingId) : null,
    amountPaise: Number(order?.amount) || 0,
    // 'balance' = the customer paying the rest of a seat-locked booking.
    purpose: order?.notes?.purpose ? String(order.notes.purpose) : null,
  };
}

const PAID_STATUSES = ['captured', 'authorized'];

/** Order note marking a customer's balance payment on a seat-locked booking. */
export const BALANCE_PURPOSE = 'balance';
/** Receipt shared by every balance order of a booking, so we can list them. */
export const balanceReceipt = (bookingId: string) => `bal_${bookingId}`.slice(0, 40);

/**
 * Ask Razorpay whether a booking has been paid. Looks at every order created
 * for the booking (each checkout attempt makes a new one; the receipt is the
 * booking id) plus any order ids we already know, and returns a successful
 * payment that covers its whole order.
 */
export async function findPaidRazorpayPayment(
  razorpay: any,
  bookingId: string,
  knownOrderIds: Array<string | null | undefined> = [],
): Promise<{ payment: any; orderAmountPaise: number } | { inProgress: true } | null> {
  const orders = new Map<string, any>();
  try {
    const res: any = await razorpay.orders.all({ receipt: bookingId, count: 25 });
    for (const o of res?.items || []) orders.set(o.id, o);
  } catch {
    // Fall back to the order ids we know about.
  }
  for (const id of knownOrderIds) {
    if (!id || orders.has(id)) continue;
    try {
      orders.set(id, await razorpay.orders.fetch(id));
    } catch {
      /* ignore */
    }
  }

  let inProgress = false;
  for (const order of orders.values()) {
    // Only orders our server created for THIS booking.
    if (String(order?.notes?.bookingId || order?.receipt || '') !== bookingId) continue;
    // Balance payments are recorded separately (see lib/razorpay-links.ts).
    if (order?.notes?.purpose === BALANCE_PURPOSE) continue;
    const res: any = await razorpay.orders.fetchPayments(order.id);
    const items = res?.items || [];
    const paid = items.find(
      (p: any) => PAID_STATUSES.includes(p.status) && Number(p.amount) >= Number(order.amount),
    );
    if (paid) return { payment: paid, orderAmountPaise: Number(order.amount) || 0 };
    // A payment started but not finished yet (UPI waiting for approval).
    if (items.some((p: any) => p.status === 'created')) inProgress = true;
  }
  return inProgress ? { inProgress: true } : null;
}
