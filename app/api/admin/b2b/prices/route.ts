import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth-helpers';
import { b2bDb } from '@/lib/b2b/db';
import { logB2B } from '@/lib/b2b/log';
import { rupees } from '@/lib/b2b/money';
import { calmCaps, plain } from '@/lib/trip-text';
import { withErrorLog } from '@/lib/error-log';

export const runtime = 'nodejs';

/** PUT { trip_id, price, is_on } → what a seller pays per traveller, and whether sellers see the trip. */
export const PUT = withErrorLog('admin', 'B2B trip price', async (request: NextRequest) => {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const { trip_id, price, is_on } = await request.json().catch(() => ({}));
  if (typeof trip_id !== 'string' || typeof is_on !== 'boolean') return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  if (typeof price !== 'number' || !(price >= 1 && price <= 1_000_000)) {
    return NextResponse.json({ error: 'Enter a B2B price of ₹1 or more.' }, { status: 400 });
  }
  const db = b2bDb();
  const rounded = Math.round(price * 100) / 100;
  const [{ data: before }, { data: trip }] = await Promise.all([
    db.from('b2b_trip_prices').select('price, is_on').eq('trip_id', trip_id).maybeSingle(),
    db.from('trips').select('title').eq('id', trip_id).maybeSingle(),
  ]);
  const { error } = await db.from('b2b_trip_prices').upsert({
    trip_id, price: rounded, is_on, updated_by: auth.user.id, updated_at: new Date().toISOString(),
  }, { onConflict: 'trip_id' });
  if (error) throw error;
  const was = before && Number(before.price);
  const news = [
    was !== rounded && (was ? `price from ${rupees(was)} to ${rupees(rounded)}` : `price set to ${rupees(rounded)}`),
    (before?.is_on ?? false) !== is_on && (is_on ? 'now on sale for sellers' : 'no longer on sale for sellers'),
  ].filter(Boolean).join(', ');
  if (news) await logB2B({ kind: 'trip', actor: 'admin', message: `${calmCaps(plain(trip?.title)) || 'Trip'}: ${news}` });
  return NextResponse.json({ ok: true });
});
