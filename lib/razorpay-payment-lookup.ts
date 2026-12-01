import type { SupabaseClient } from '@supabase/supabase-js';

/** Our payment row (id, customer, trip, booking) for each Razorpay payment id. */
export async function paymentsByRazorpayId(admin: SupabaseClient, ids: string[]) {
  const out: Record<string, { id: string; booking_id: string | null; customer: string | null; trip: string | null }> = {};
  const unique = Array.from(new Set(ids.filter(Boolean)));
  if (!unique.length) return out;
  const { data } = await admin
    .from('v_payments_admin')
    .select('id, booking_id, razorpay_payment_id, transaction_id, customer_name, primary_passenger_name, trip_title')
    .or(`razorpay_payment_id.in.(${unique.join(',')}),transaction_id.in.(${unique.join(',')})`);
  for (const r of data || []) {
    const key = (r as any).razorpay_payment_id || (r as any).transaction_id;
    out[key] = {
      id: (r as any).id,
      booking_id: (r as any).booking_id,
      customer: (r as any).customer_name || (r as any).primary_passenger_name || null,
      trip: (r as any).trip_title || null,
    };
  }
  return out;
}
