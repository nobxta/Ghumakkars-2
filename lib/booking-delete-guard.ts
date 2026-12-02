import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Deleting a booking also deletes its payment records, so money a customer
 * paid would vanish from the website (it happened: a ₹2,000 UPI payment ended
 * up on no booking). Bookings still holding money must be cancelled (and
 * refunded if needed) instead of deleted.
 *
 * A booking holds money when it has a payment that is paid, part-refunded or
 * waiting for review, or a Razorpay payment id with no fully refunded record.
 */
export interface PaidBooking {
  id: string;
  name: string | null;
  held: number;
}

const HOLDING = ['verified', 'partially_refunded', 'pending'];

export async function bookingsHoldingMoney(admin: SupabaseClient, bookingIds: string[]): Promise<PaidBooking[]> {
  const ids = Array.from(new Set(bookingIds.filter(Boolean)));
  if (!ids.length) return [];

  const out: PaidBooking[] = [];
  // Chunk to keep the query URL short.
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    const { data, error } = await admin
      .from('bookings')
      .select('id, primary_passenger_name, razorpay_payment_id, payment_transactions(amount, amount_refunded, payment_status, transaction_id)')
      .in('id', chunk);
    if (error) throw new Error(`Could not check payments: ${error.message}`);

    for (const b of data || []) {
      const txns: any[] = (b as any).payment_transactions || [];
      const held = txns
        .filter((t) => HOLDING.includes(String(t.payment_status)))
        .reduce((s, t) => s + Math.max(0, (Number(t.amount) || 0) - (Number(t.amount_refunded) || 0)), 0);
      const rzp = (b as any).razorpay_payment_id as string | null;
      const rzpUnrecorded = !!rzp && !txns.some((t) => t.transaction_id === rzp);
      if (held > 0.009 || rzpUnrecorded) {
        out.push({ id: (b as any).id, name: (b as any).primary_passenger_name || null, held: Math.round(held * 100) / 100 });
      }
    }
  }
  return out;
}

/** Error text for the admin, naming up to 3 bookings. */
export function holdingMoneyMessage(paid: PaidBooking[], what: string): string {
  const fmt = (n: number) => '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  const total = paid.reduce((s, p) => s + p.held, 0);
  const names = paid.slice(0, 3).map((p) => `${p.name || 'a customer'}${p.held ? ` (${fmt(p.held)})` : ''}`).join(', ');
  const more = paid.length > 3 ? ` and ${paid.length - 3} more` : '';
  const count = paid.length === 1 ? 'a booking that has' : `${paid.length} bookings that have`;
  return `Can't delete ${what}: it has ${count} money paid${total ? ` (${fmt(total)} in total)` : ''}: ${names}${more}. `
    + 'Deleting would erase those payment records. Cancel the booking instead, and refund it from Payments if the money should go back.';
}
