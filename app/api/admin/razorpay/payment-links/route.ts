import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireAdmin } from '@/lib/auth-helpers';
import { razorpayClient } from '@/lib/razorpay-confirm';
import { recordPaidLink, toRazorpayContact, LINK_SOURCE } from '@/lib/razorpay-links';
import { remainingOf } from '@/lib/booking-money';
import { withErrorLog } from '@/lib/error-log';
import { PRODUCTION_SITE_URL } from '@/lib/site-url';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BALANCE_STATUSES = ['seat_locked', 'remaining_submitted', 'confirmed', 'on_trip', 'completed'];
const BOOKING_SELECT =
  'id, booking_status, b2b_account_id, payment_method, primary_passenger_name, primary_passenger_email, primary_passenger_phone, departure_date, number_of_participants, total_price, final_amount, coupon_discount, wallet_amount_used, waived_amount, addons_total, amount_paid, is_offline_booking, trips(title, discounted_price), payment_transactions(amount, payment_status, amount_refunded)';

const tripOf = (b: any) => (Array.isArray(b.trips) ? b.trips[0] : b.trips);

/**
 * GET /api/admin/razorpay/payment-links
 *   links      — recent Razorpay payment links (paid ones are recorded on the booking here too)
 *   candidates — bookings that still owe a balance, for the "Create link" popup
 */
async function handleGET(request: NextRequest) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const admin = createAdminClient();

  let razorpay: any;
  try {
    razorpay = razorpayClient();
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }

  const res: any = await razorpay.paymentLink.all({ count: 100 });
  const links: any[] = res?.payment_links || res?.items || [];

  // Paid links whose payment never reached the booking (webhook missed) get recorded now.
  let recorded = 0;
  for (const l of links) {
    if (l?.notes?.bookingId && ['paid', 'partially_paid'].includes(l.status)) {
      recorded += await recordPaidLink(admin, razorpay, l, request.nextUrl.origin).catch(() => 0);
    }
  }

  // Booking + trip names for links we created.
  const ids = Array.from(new Set(links.map((l) => l?.notes?.bookingId).filter(Boolean)));
  const names: Record<string, { trip: string | null; status: string }> = {};
  if (ids.length) {
    const { data } = await admin.from('bookings').select('id, booking_status, trips(title)').in('id', ids);
    for (const b of data || []) names[(b as any).id] = { trip: tripOf(b)?.title || null, status: (b as any).booking_status };
  }

  const { data: rows } = await admin
    .from('bookings')
    .select(BOOKING_SELECT)
    .in('booking_status', BALANCE_STATUSES)
    .is('b2b_account_id', null) // the seller owes that, not the traveller
    .order('created_at', { ascending: false })
    .limit(300);
  const candidates = (rows || [])
    .map((b: any) => ({
      id: b.id,
      name: b.primary_passenger_name,
      email: b.primary_passenger_email,
      phone: b.primary_passenger_phone,
      trip: tripOf(b)?.title || null,
      departure: b.departure_date,
      status: b.booking_status,
      remaining: Math.max(0, Math.round(remainingOf(b, tripOf(b)))),
    }))
    .filter((b) => b.remaining >= 1);

  return NextResponse.json({
    links: links.map((l) => ({
      id: l.id,
      short_url: l.short_url,
      amount: Number(l.amount) / 100,
      amount_paid: Number(l.amount_paid || 0) / 100,
      status: l.status,
      description: l.description,
      customer: l.customer || {},
      created_at: l.created_at,
      expire_by: l.expire_by || null,
      reference_id: l.reference_id || null,
      booking_id: l.notes?.bookingId || null,
      booking_trip: l.notes?.bookingId ? names[l.notes.bookingId]?.trip || null : null,
      ours: l.notes?.source === LINK_SOURCE,
      notify: l.notify || {},
    })),
    candidates,
    recorded,
  });
}

/**
 * POST /api/admin/razorpay/payment-links
 * Body: { bookingId, amount (₹), description?, expiryDays?, sms?, email? }
 * Creates a Razorpay payment link for a booking's balance.
 */
async function handlePOST(request: NextRequest) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const admin = createAdminClient();
  const body = await request.json().catch(() => ({}));
  if (body.custom) return createCustomLink(request, body);
  const bookingId = String(body.bookingId || '');
  if (!bookingId) return NextResponse.json({ error: 'Pick a booking' }, { status: 400 });

  const { data: b } = await admin.from('bookings').select(BOOKING_SELECT).eq('id', bookingId).maybeSingle();
  if (!b) return NextResponse.json({ error: 'Booking not found' }, { status: 404 });
  if ((b as any).b2b_account_id) {
    return NextResponse.json({ error: 'A B2B seller made this booking and pays you for it. A link would show their customer the B2B price.' }, { status: 400 });
  }
  if (!BALANCE_STATUSES.includes(String((b as any).booking_status))) {
    return NextResponse.json({ error: 'Payment links are for the balance of a seat-locked, confirmed or completed booking.' }, { status: 400 });
  }
  const remaining = Math.max(0, Math.round(remainingOf(b as any, tripOf(b))));
  const amount = Math.round(Number(body.amount) * 100) / 100;
  if (!Number.isFinite(amount) || amount < 1) return NextResponse.json({ error: 'Amount must be at least ₹1' }, { status: 400 });
  if (amount > remaining + 0.5) return NextResponse.json({ error: `Amount can't be more than the balance (₹${remaining})` }, { status: 400 });

  const days = Math.min(30, Math.max(1, Math.round(Number(body.expiryDays) || 7)));
  const trip = tripOf(b)?.title || 'your trip';
  const contact = toRazorpayContact((b as any).primary_passenger_phone);
  const email = (b as any).primary_passenger_email || undefined;

  let razorpay: any;
  try {
    razorpay = razorpayClient();
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }

  try {
    const link = await razorpay.paymentLink.create({
      amount: Math.round(amount * 100),
      currency: 'INR',
      accept_partial: false,
      description: String(body.description || `Balance payment — ${trip}`).slice(0, 2048),
      reference_id: `bal_${bookingId.slice(0, 8)}_${Date.now()}`,
      expire_by: Math.floor(Date.now() / 1000) + days * 86400,
      customer: {
        name: (b as any).primary_passenger_name || undefined,
        email,
        contact,
      },
      notify: { sms: !!body.sms && !!contact, email: !!body.email && !!email },
      reminder_enable: true,
      notes: { bookingId, source: LINK_SOURCE },
      // Opened on the customer's phone, so never the request's own origin (localhost behind the proxy).
      callback_url: `${PRODUCTION_SITE_URL}/bookings/${bookingId}`,
      callback_method: 'get',
    });
    return NextResponse.json({ link: { id: link.id, short_url: link.short_url, amount } });
  } catch (e: any) {
    const msg = e?.error?.description || e?.message || 'Razorpay could not create the link';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

/**
 * A link that isn't tied to a booking (custom amount, e.g. a settlement or an
 * extra service). The money is NOT added to any booking automatically.
 * Body: { custom: true, name, phone?, email?, amount (₹), description, expiryDays?, sms?, email? }
 */
async function createCustomLink(request: NextRequest, body: any) {
  const name = String(body.name || '').trim().slice(0, 100);
  const description = String(body.description || '').trim();
  const contact = toRazorpayContact(body.phone);
  const emailAddr = String(body.emailAddress || '').trim().toLowerCase();
  const amount = Math.round(Number(body.amount) * 100) / 100;

  if (!name) return NextResponse.json({ error: "Enter the customer's name" }, { status: 400 });
  if (body.phone && !contact) return NextResponse.json({ error: 'Enter a valid 10-digit Indian mobile number' }, { status: 400 });
  if (emailAddr && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailAddr)) return NextResponse.json({ error: 'Enter a valid email' }, { status: 400 });
  if (!contact && !emailAddr) return NextResponse.json({ error: 'Enter a phone number or an email' }, { status: 400 });
  if (!Number.isFinite(amount) || amount < 1) return NextResponse.json({ error: 'Amount must be at least ₹1' }, { status: 400 });
  if (amount > 500000) return NextResponse.json({ error: 'Amount can be at most ₹5,00,000' }, { status: 400 });
  if (description.length < 3) return NextResponse.json({ error: 'Say what the payment is for' }, { status: 400 });

  const days = Math.min(30, Math.max(1, Math.round(Number(body.expiryDays) || 7)));
  let razorpay: any;
  try {
    razorpay = razorpayClient();
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
  try {
    const link = await razorpay.paymentLink.create({
      amount: Math.round(amount * 100),
      currency: 'INR',
      accept_partial: false,
      description: description.slice(0, 2048),
      reference_id: `cus_${Date.now()}`,
      expire_by: Math.floor(Date.now() / 1000) + days * 86400,
      customer: { name, contact, email: emailAddr || undefined },
      notify: { sms: !!body.sms && !!contact, email: !!body.email && !!emailAddr },
      reminder_enable: true,
      notes: { source: LINK_SOURCE, custom: 'true' },
    });
    return NextResponse.json({ link: { id: link.id, short_url: link.short_url, amount } });
  } catch (e: any) {
    const msg = e?.error?.description || e?.message || 'Razorpay could not create the link';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export const GET = withErrorLog('payment', 'List Razorpay payment links', handleGET);
export const POST = withErrorLog('payment', 'Create Razorpay payment link', handlePOST);
