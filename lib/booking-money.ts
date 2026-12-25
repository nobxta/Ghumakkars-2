/**
 * Single source of truth for booking money math.
 *
 * Booking Status (operational) and Payment Status (money) are independent. This
 * module only computes MONEY — never status. The payment ledger
 * (`payment_transactions`) is authoritative; `bookings.amount_paid` /
 * `bookings.payment_status` are denormalized mirrors kept in sync on every change.
 */

/** Round non-negative rupee amounts at the checkout boundary. */
export const inrAmount = (amount: number) => Math.round((amount + Number.EPSILON) * 100) / 100;

export type PaymentStatus = 'pending' | 'partial' | 'paid' | 'refunded';

interface TripLike {
  discounted_price?: number | string | null;
}

interface BookingLike {
  number_of_participants?: number | null;
  coupon_discount?: number | string | null;
  wallet_amount_used?: number | string | null;
  waived_amount?: number | string | null;
  addons_total?: number | string | null;
  total_price?: number | string | null;
  final_amount?: number | string | null;
  payment_amount?: number | string | null;
  payment_method?: string | null;
  payment_mode?: string | null;
  payment_status?: string | null;
  booking_status?: string | null;
  amount_paid?: number | string | null;
  is_offline_booking?: boolean | null;
  user_id?: string | null;
  // Either an embedded relation or a separately-passed trip.
  trips?: TripLike | TripLike[] | null;
  payment_transactions?: Array<{ amount?: number | string | null; payment_status?: string | null; amount_refunded?: number | string | null }> | null;
}

const num = (v: unknown): number => {
  const n = parseFloat(String(v ?? 0));
  return Number.isFinite(n) ? n : 0;
};

const tripOf = (b: BookingLike, trip?: TripLike | null): TripLike | undefined => {
  if (trip) return trip;
  if (Array.isArray(b.trips)) return b.trips[0];
  return b.trips || undefined;
};

/**
 * Full trip price (before coupon/wallet) a seat-lock customer agreed to, at the
 * price that applied WHEN THEY BOOKED. Changing the trip's price later must not
 * change what existing customers owe.
 *
 * Seat-lock bookings save the full booked price in `total_price` and the deposit
 * in `final_amount`. A few very old bookings saved only the deposit in
 * `total_price` (so it equals `final_amount`); only for those do we fall back to
 * the trip's current list price × travellers.
 */
export function seatLockBaseOf(b: BookingLike, trip?: TripLike | null): number {
  const stored = num(b.total_price);
  if (stored > num(b.final_amount) + 1) return stored;
  const pax = Number(b.number_of_participants) || 1;
  return num(tripOf(b, trip)?.discounted_price) * pax;
}

/**
 * The full amount the customer owes, after their coupon + wallet discounts,
 * INCLUDING any Trip Add-ons. Seat-lock bookings use the price saved at booking
 * time (see seatLockBaseOf). Add-ons are tracked separately in `addons_total` (never folded
 * into final_amount), so editing add-ons after payment correctly moves the
 * outstanding balance.
 */
export function fullOwed(b: BookingLike, trip?: TripLike | null): number {
  const pax = Number(b.number_of_participants) || 1;
  const coupon = num(b.coupon_discount);
  const wallet = num(b.wallet_amount_used);
  const addons = Math.max(0, num(b.addons_total));
  const disc = num(tripOf(b, trip)?.discounted_price);
  const isSeatLock =
    b.payment_method === 'seat_lock' ||
    b.booking_status === 'seat_locked' ||
    b.booking_status === 'remaining_submitted';

  if (isSeatLock) return Math.max(0, seatLockBaseOf(b, trip) - coupon - wallet) + addons;

  const fa = num(b.final_amount);
  if (fa > 0) return fa + addons;
  return Math.max(0, (num(b.total_price) || disc * pax) - coupon - wallet) + addons;
}

/** Total money actually refunded across the booking's ledger. */
export function refundedOf(b: BookingLike): number {
  const txns = Array.isArray(b.payment_transactions) ? b.payment_transactions : [];
  return txns.reduce((s, t) => s + num(t.amount_refunded), 0);
}

/**
 * Money received and kept. Verified ledger entries minus refunds. Legacy offline
 * bookings (no user / no ledger rows) fall back to `amount_paid`.
 */
export function paidOf(b: BookingLike): number {
  const txns = Array.isArray(b.payment_transactions) ? b.payment_transactions : [];
  if (txns.length === 0 && (b.is_offline_booking || !b.user_id)) {
    return num(b.amount_paid);
  }
  const verified = txns
    .filter((t) => ['verified', 'partially_refunded', 'refunded'].includes(String(t.payment_status)))
    .reduce((s, t) => s + num(t.amount), 0);
  return Math.max(0, verified - refundedOf(b));
}

/** Admin write-off: part of the price the customer will never pay (settled deal). */
export function waivedOf(b: BookingLike): number {
  return Math.max(0, num(b.waived_amount));
}

/**
 * What the customer ACTUALLY owes us = full price minus any waived (written-off)
 * balance. This is what remaining and payment status are measured against.
 */
export function owedOf(b: BookingLike, trip?: TripLike | null): number {
  return Math.max(0, fullOwed(b, trip) - waivedOf(b));
}

/**
 * Amount that should be collected for the current payment attempt. Full payment
 * collects the outstanding grand total; seat-lock collects only the configured
 * deposit stored on the booking, capped at the remaining grand total.
 */
export function payableNowOf(b: BookingLike, trip?: TripLike | null): number {
  const remaining = remainingOf(b, trip);
  if (b.payment_method === 'seat_lock') {
    const deposit = Math.max(0, num(b.final_amount ?? b.total_price));
    return Math.min(deposit, remaining);
  }
  return remaining;
}

export function isPendingCashBooking(b: BookingLike): boolean {
  return b.payment_mode === 'cash' && ['cash_pending', 'pending_cash'].includes(String(b.payment_status));
}

/** Pending Pay in Person summary: due now is not paid until admin confirms it. */
export function pendingCashOf(b: BookingLike, trip?: TripLike | null) {
  const money = moneyOf(b, trip);
  const dueNow = isPendingCashBooking(b) ? payableNowOf(b, trip) : 0;
  return {
    grandTotal: money.owed,
    amountPaid: money.paid,
    dueNow,
    remainingAfterDueNow: Math.max(0, money.remaining - dueNow),
    totalOutstanding: money.remaining,
  };
}

/** Remaining balance (e.g. to be collected offline on the bus). Never forced to 0. */
export function remainingOf(b: BookingLike, trip?: TripLike | null): number {
  return Math.max(0, owedOf(b, trip) - paidOf(b));
}

/**
 * Payment Status derived purely from money — completely independent of booking
 * status. A confirmed booking with a balance is correctly "partial".
 */
export function derivePaymentStatus(paid: number, owed: number, hasRefund: boolean): PaymentStatus {
  if (paid <= 0.5) {
    if (hasRefund) return 'refunded';
    // Nothing was owed (wallet + coupon covered it all): that's fully paid.
    return owed <= 0.5 ? 'paid' : 'pending';
  }
  if (paid >= owed - 1) return 'paid';
  return 'partial';
}

/** Convenience: compute the full money picture for a booking in one call. */
export function moneyOf(b: BookingLike, trip?: TripLike | null) {
  const fullPrice = fullOwed(b, trip);
  const waived = waivedOf(b);
  const owed = Math.max(0, fullPrice - waived); // what they actually owe us
  const paid = paidOf(b);
  const refunded = refundedOf(b);
  const remaining = Math.max(0, owed - paid);
  const addonsTotal = Math.max(0, num(b.addons_total));
  const status = derivePaymentStatus(paid, owed, refunded > 0);
  // `owed` kept as the headline number (post-waiver) for back-compat; `fullPrice`
  // exposes the original trip price for displays that want to show the write-off;
  // `addonsTotal` lets summaries show add-ons as a separate line item.
  return { owed, fullPrice, waived, paid, refunded, remaining, addonsTotal, status };
}
