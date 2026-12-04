import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireAdmin } from '@/lib/auth-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const METHODS = ['upi', 'card', 'netbanking', 'wallet', 'emi', 'paylater', 'cash', 'manual'];
const isoOrNull = (v: string | null) => {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

/**
 * GET /api/admin/payments
 * Query: ?q= search; ?status= verified|pending|rejected|refunded|partially_refunded;
 *        ?method= upi|card|netbanking|wallet|emi|cash|manual (Razorpay's method, or how an
 *                 offline payment was recorded); ?channel= online|offline;
 *        ?from= ?to= ISO instants, [from, to) on the payment date (paid_at, else created_at);
 *        ?limit= ?offset=
 */
export async function GET(request: NextRequest) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const sp = request.nextUrl.searchParams;
  // Strip characters that break PostgREST's or() filter syntax (e.g. "Sharma, Rahul").
  const q = (sp.get('q') || '').replace(/[,()"\\]/g, ' ').replace(/\s+/g, ' ').trim();
  const status = sp.get('status') || '';
  const method = METHODS.includes(sp.get('method') || '') ? sp.get('method')! : '';
  const channel = sp.get('channel') || '';
  const from = isoOrNull(sp.get('from'));
  const to = isoOrNull(sp.get('to'));
  const limit = Math.min(parseInt(sp.get('limit') || '50') || 50, 200);
  const offset = Math.max(0, parseInt(sp.get('offset') || '0') || 0);

  const admin = createAdminClient();
  const applyFilters = (query: any) => {
    // Each entry is one OR-group; they're ANDed together in a single or=(and(...))
    // so several groups can coexist (PostgREST takes one logic tree per key).
    const groups: string[] = [];
    if (status) query = query.eq('payment_status', status);
    // Razorpay payments carry payment_method (upi/card/…); offline ones only have
    // payment_mode (cash/upi/manual), so match either.
    if (method) groups.push(`or(payment_method.eq.${method},and(payment_method.is.null,payment_mode.eq.${method}))`);
    if (channel === 'online') query = query.eq('payment_mode', 'razorpay');
    if (channel === 'offline') query = query.neq('payment_mode', 'razorpay');
    // Date of a payment = when it was paid, or when it was created if never paid.
    if (from) groups.push(`or(paid_at.gte."${from}",and(paid_at.is.null,created_at.gte."${from}"))`);
    if (to) groups.push(`or(paid_at.lt."${to}",and(paid_at.is.null,created_at.lt."${to}"))`);
    if (q) {
      const isUuid = /^[0-9a-f-]{36}$/i.test(q);
      const digits = q.replace(/\D/g, '');
      const parts = [
        `razorpay_payment_id.ilike.%${q}%`,
        `razorpay_order_id.ilike.%${q}%`,
        `transaction_id.ilike.%${q}%`,
        `booking_id.eq.${isUuid ? q : '00000000-0000-0000-0000-000000000000'}`,
        `customer_name.ilike.%${q}%`,
        `customer_email.ilike.%${q}%`,
        `primary_passenger_name.ilike.%${q}%`,
        `primary_passenger_email.ilike.%${q}%`,
        `trip_title.ilike.%${q}%`,
      ];
      // Phone search: match on the digits (ignores spaces, +91, dashes).
      if (digits.length >= 4) {
        const tail = digits.slice(-10);
        parts.push(`customer_phone.ilike.%${tail}%`, `primary_passenger_phone.ilike.%${tail}%`);
      }
      groups.push(`or(${parts.join(',')})`);
    }
    if (groups.length) query = query.or(`and(${groups.join(',')})`);
    return query;
  };

  const { data, count, error } = await applyFilters(
    admin
      .from('v_payments_admin')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1)
  );
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Headline totals must cover EVERY matching payment, not just this page.
  let summaryRows: any[] | undefined;
  if (offset === 0) {
    const { data: rows, error: sErr } = await applyFilters(
      admin
        .from('v_payments_admin')
        .select('amount, amount_refunded, payment_status, payment_method, payment_mode, paid_at, created_at, trip_title, collected_by')
        .order('created_at', { ascending: false })
        .limit(10000)
    );
    if (sErr) return NextResponse.json({ error: sErr.message }, { status: 500 });
    summaryRows = rows || [];
  }

  return NextResponse.json({ payments: data || [], total: count || 0, summaryRows });
}
