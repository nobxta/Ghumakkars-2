import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth-helpers';
import { balanceOf, listBookings } from '@/lib/b2b/bookings';
import { b2bDb } from '@/lib/b2b/db';
import { getPayTo } from '@/lib/b2b/pay';
import { getSettings } from '@/lib/b2b/settings';
import { calmCaps, plain } from '@/lib/trip-text';
import { withErrorLog } from '@/lib/error-log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Everything the B2B pages of the admin show, except the logs: bookings, sellers, open invites, trips with their B2B price, settings. */
export const GET = withErrorLog('admin', 'B2B page', async (_request: NextRequest) => {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const admin = b2bDb();
  const [bookings, accounts, keys, invites, trips, prices, marks, settings, pay_to] = await Promise.all([
    listBookings(),
    admin.from('b2b_accounts').select('id, company, first_name, last_name, phone, email, gst_number, status, send_tickets, terms, rules_accepted_at, last_login_at, created_at').order('created_at', { ascending: false }),
    admin.from('b2b_api_keys').select('id, account_id, name, last4, last_used_at, created_at').is('revoked_at', null).order('created_at', { ascending: false }),
    admin.from('b2b_links').select('id, note, expires_at, created_at').eq('kind', 'invite').is('used_at', null).gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false }),
    admin.from('trips').select('id, title, destination, discounted_price, image_url, cover_image_url, booking_disabled, status').eq('is_active', true).order('title', { ascending: true }),
    admin.from('b2b_trip_prices').select('trip_id, price, is_on'),
    admin.from('b2b_accounts').select('id').not('wordmark', 'is', null),
    getSettings(),
    getPayTo(),
  ]);
  const failed = [accounts, keys, invites, trips, prices, marks].find((r) => r.error);
  if (failed) throw failed.error;

  const priceOf = new Map(prices.data!.map((p) => [p.trip_id, p]));
  const companyOf = new Map(accounts.data!.map((a) => [a.id, a.company]));
  return NextResponse.json({
    bookings: bookings.map((b) => ({ ...b, company: companyOf.get(b.account_id) || 'Seller' })),
    sellers: accounts.data!.map((a) => {
      const theirs = bookings.filter((b) => b.account_id === a.id && b.status !== 'cancelled');
      return {
        ...a,
        due: balanceOf(theirs).due,
        sold: theirs.reduce((sum, b) => sum + b.total, 0),
        bookings: theirs.length,
        travellers: theirs.reduce((sum, b) => sum + b.travellers.length, 0),
        has_wordmark: marks.data!.some((m) => m.id === a.id),
        keys: keys.data!.filter((k) => k.account_id === a.id).map(({ account_id, ...key }) => key),
      };
    }),
    invites: invites.data,
    trips: trips.data!.map((t) => ({
      id: t.id,
      title: calmCaps(plain(t.title)),
      destination: calmCaps(plain(t.destination)),
      image: t.cover_image_url || t.image_url,
      paused: !!t.booking_disabled,
      public_price: Number(t.discounted_price),
      b2b_price: priceOf.has(t.id) ? Number(priceOf.get(t.id)!.price) : null,
      is_on: priceOf.get(t.id)?.is_on ?? false,
    })),
    settings,
    pay_to,
  });
});
