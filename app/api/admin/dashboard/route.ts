import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireAdmin } from '@/lib/auth-helpers';
import { paidOf, refundedOf, owedOf as fullOf } from '@/lib/booking-money';
import { seatLimitOn } from '@/lib/trip-seats';
import { countOpenProblems } from '@/lib/log-explain';
import { isPartnerBooking, partnerMoneyOf, partnerAccountOf } from '@/lib/partner-money';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const isActive = (b: any) => !['cancelled', 'rejected'].includes(b.booking_status);
// Same rule as the Bookings page: "Collected" is customer money on our own
// (non-partner) bookings. Referred bookings are settled with the partner; what we
// earn on them is the margin, reported separately (partnerCommission).
const isPartner = (b: any) => isPartnerBooking(b);
const revenueOf = (b: any): number => (isPartner(b) ? 0 : paidOf(b));
const commissionOf = (b: any): number => (isPartner(b) ? partnerMoneyOf(b, tripOf(b)).margin : 0);
const dueOf = (b: any): number => (isPartner(b) ? 0 : Math.max(0, fullOf(b) - paidOf(b)));
const num = (v: unknown) => parseFloat(String(v ?? 0)) || 0;
const tripOf = (b: any) => (Array.isArray(b.trips) ? b.trips[0] : b.trips) || null;

// Travellers riding with us. Referred travellers go with the partner.
const SEATED = ['confirmed', 'seat_locked', 'remaining_submitted', 'on_trip', 'completed'];
const DEPARTURE_WINDOW_DAYS = 14;

// The business runs on India time, but the server runs in UTC. "Today" must start
// at midnight IST, not 05:30 IST.
const IST_OFFSET_MS = 330 * 60000;
const DAY = 86400000;
const startOfTodayIST = () => {
  const ist = new Date(Date.now() + IST_OFFSET_MS);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - IST_OFFSET_MS);
};
/** IST calendar day ("YYYY-MM-DD") of an instant. */
const istDay = (iso: string | number | Date) => new Date(new Date(iso).getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
/** Start-of-day (IST) instant for a date-ish value — departure dates are calendar days. */
const dayStart = (d: string) => new Date(`${String(d).slice(0, 10)}T00:00:00+05:30`).getTime();
/** Calendar day of a departure: plain dates stay as-is, timestamps are read in IST. */
const depDay = (v: unknown): string => {
  const s = String(v || '');
  return !s ? '' : s.length <= 10 ? s : istDay(s);
};

export async function GET(req: Request) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const admin = createAdminClient();
  const today = startOfTodayIST();
  const todayIso = today.toISOString();
  const weekAgoIso = new Date(today.getTime() - 7 * DAY).toISOString();

  // Selected period (defaults to last 30 days). Scopes "activity" metrics.
  const url = new URL(req.url);
  const fromParam = url.searchParams.get('from');
  const toParam = url.searchParams.get('to');
  const rangeStart = fromParam ? new Date(fromParam) : new Date(today.getTime() - 29 * DAY);
  if (Number.isNaN(rangeStart.getTime())) rangeStart.setTime(today.getTime() - 29 * DAY);
  // The client sends exact instants (start of its first day, end of its last day).
  const rangeEnd = toParam ? new Date(toParam) : new Date(today.getTime() + DAY - 1);
  if (Number.isNaN(rangeEnd.getTime())) rangeEnd.setTime(Date.now());
  // The equally long window right before it, for "▲ 12% vs previous" deltas.
  if (rangeEnd < rangeStart) return NextResponse.json({ error: 'Invalid date range' }, { status: 400 });
  const span = rangeEnd.getTime() - rangeStart.getTime() + 1;
  const prevStart = new Date(rangeStart.getTime() - span);
  const prevEnd = new Date(rangeStart.getTime() - 1);
  const within = (iso: string | undefined | null, a: Date, b: Date) => {
    if (!iso) return false;
    const t = new Date(iso).getTime();
    return t >= a.getTime() && t <= b.getTime();
  };
  const inRange = (iso?: string | null) => within(iso, rangeStart, rangeEnd);
  const inPrev = (iso?: string | null) => within(iso, prevStart, prevEnd);

  const [
    usersCountRes, verifiedCountRes, usersTodayRes, usersRangeRes, usersPrevRes,
    adminProfileRes, tripsRes, bookingsRes, errorsRes, usersSeriesRes, settlementsRes, reminderLog,
  ] = await Promise.all([
    admin.from('profiles').select('*', { count: 'exact', head: true }),
    admin.from('profiles').select('*', { count: 'exact', head: true }).eq('email_verified', true),
    admin.from('profiles').select('*', { count: 'exact', head: true }).gte('created_at', todayIso),
    admin.from('profiles').select('*', { count: 'exact', head: true }).gte('created_at', rangeStart.toISOString()).lte('created_at', rangeEnd.toISOString()),
    admin.from('profiles').select('created_at', { count: 'exact' }).gte('created_at', prevStart.toISOString()).lte('created_at', prevEnd.toISOString()).limit(20000),
    admin.from('profiles').select('first_name').eq('id', auth.user.id).single(),
    admin.from('trips')
      .select('id, title, destination, discounted_price, max_participants, start_date, end_date, is_recurring, recurrence_day, recurrence_weeks_ahead, custom_dates, date_settings, duration_days, is_active, status, cover_image_url, image_url')
      .order('start_date', { ascending: true }),
    admin.from('bookings')
      .select('id, trip_id, booking_status, number_of_participants, departure_date, payment_method, payment_mode, payment_status, total_price, final_amount, coupon_discount, wallet_amount_used, waived_amount, addons_total, amount_paid, referral_commission, partner_id, partner_price, b2b_account_id, is_offline_booking, user_id, created_at, primary_passenger_name, primary_passenger_phone, primary_passenger_email, trips(title, discounted_price, start_date), payment_transactions(id, amount, payment_status, amount_refunded, created_at, transaction_id, payment_mode, payment_method, payment_type, collected_by)', { count: 'exact' })
      .order('created_at', { ascending: false })
      .limit(10000),
    admin.from('error_logs').select('level, category, process, message, code, status, details, resolved').eq('resolved', false).limit(2000),
    admin.from('profiles').select('created_at').gte('created_at', rangeStart.toISOString()).lte('created_at', rangeEnd.toISOString()).limit(20000),
    admin.from('partner_settlements').select('partner_id, booking_id, direction, amount', { count: 'exact' }).limit(20000),
    admin.from('admin_activity_log').select('metadata, created_at').eq('action_type', 'reminder_sent')
      .order('created_at', { ascending: false }).limit(500),
  ]);

  if ([bookingsRes, tripsRes, usersCountRes, verifiedCountRes, usersRangeRes, usersPrevRes, usersSeriesRes, settlementsRes, errorsRes].some(result => result.error)) {
    return NextResponse.json({ error: 'Dashboard data unavailable' }, { status: 503 });
  }
  const tripsData = tripsRes.data || [];
  const tripById = new Map<string, any>(tripsData.map((t: any) => [t.id, t]));
  const bookings = bookingsRes.data || [];
  const active = bookings.filter(isActive);
  const own = active.filter((b: any) => !isPartner(b));

  const collected = active.reduce((s, b) => s + revenueOf(b), 0);
  const partnerCommission = active.reduce((s, b) => s + commissionOf(b), 0);

  // Who owes whom across all partners (each partner's account netted first).
  const byPartner = new Map<string, any[]>();
  // Include partners whose only activity so far is a settlement.
  (settlementsRes.data || []).forEach((x: any) => { if (x.partner_id && !byPartner.has(x.partner_id)) byPartner.set(x.partner_id, []); });
  bookings.forEach((b: any) => {
    if (!b.partner_id) return;
    const list = byPartner.get(b.partner_id) || [];
    list.push(b);
    byPartner.set(b.partner_id, list);
  });
  let partnersOweYou = 0;
  let youOwePartners = 0;
  byPartner.forEach((list, pid) => {
    const acc = partnerAccountOf(list, (settlementsRes.data || []).filter((x: any) => x.partner_id === pid) as any);
    partnersOweYou += acc.theyOwe;
    youOwePartners += acc.weOwe;
  });
  const outstanding = active.reduce((s, b) => s + dueOf(b), 0);
  const outstandingBookings = active.filter((b) => dueOf(b) > 0).length;

  // ── Verified money, bucketed ──
  // Net of known refunds, attributed to the original payment date.
  const settled = (t: any) => ['verified', 'partially_refunded', 'refunded'].includes(t.payment_status);
  const net = (t: any) => Math.max(0, num(t.amount) - num(t.amount_refunded));
  const verifiedTxns = own.flatMap((b: any) =>
    (b.payment_transactions || []).filter((t: any) => settled(t) && t.created_at && net(t) > 0),
  );
  const sumTxns = (pred: (iso: string) => boolean) => verifiedTxns.filter((t: any) => pred(t.created_at)).reduce((x: number, t: any) => x + net(t), 0);
  const collectedToday = sumTxns((iso) => iso >= todayIso);
  const collectedThisWeek = sumTxns((iso) => iso >= weekAgoIso);

  const newBookingsToday = active.filter((b: any) => b.created_at && b.created_at >= todayIso).length;
  const yesterdayIso = new Date(today.getTime() - DAY).toISOString();
  const collectedYesterday = sumTxns((iso) => iso >= yesterdayIso && iso < todayIso);
  const newBookingsYesterday = active.filter((b: any) => b.created_at >= yesterdayIso && b.created_at < todayIso).length;
  const monthIso = new Date(dayStart(istDay(today).slice(0, 8) + '01')).toISOString();
  const collectedThisMonth = sumTxns((iso) => iso >= monthIso);
  const seatLockWithBalance = active.filter((b: any) => b.booking_status === 'seat_locked' && dueOf(b) > 1).length;

  // ── Period vs previous period ──
  const periodOf = (pred: (iso?: string | null) => boolean, newUsers: number) => {
    const arr = active.filter((b: any) => pred(b.created_at));
    return {
      collected: sumTxns((iso) => pred(iso)),
      bookings: arr.length,
      confirmed: arr.filter((b: any) => b.booking_status === 'confirmed').length,
      seatLocked: arr.filter((b: any) => b.booking_status === 'seat_locked').length,
      pending: arr.filter((b: any) => b.booking_status === 'pending').length,
      travellers: arr.filter((b: any) => SEATED.includes(b.booking_status)).reduce((s: number, b: any) => s + (Number(b.number_of_participants) || 1), 0),
      newUsers,
    };
  };
  const period = { from: rangeStart.toISOString(), to: rangeEnd.toISOString(), ...periodOf(inRange, usersRangeRes.count || 0) };
  const prev = { from: prevStart.toISOString(), to: prevEnd.toISOString(), ...periodOf(inPrev, usersPrevRes.count || 0) };

  // ── Daily series for sparklines (IST days, capped at 120 points) ──
  const dayCount = 1 + Math.round((dayStart(istDay(rangeEnd)) - dayStart(istDay(rangeStart))) / DAY);
  const bucketDays = Math.ceil(dayCount / 120);
  const series: { day: string; end: string; collected: number; bookings: number; travellers: number; users: number }[] = [];
  {
    const firstDay = istDay(rangeStart);
    const lastDay = istDay(rangeEnd);
    const base = dayStart(firstDay);
    const bucket = (iso: string) => Math.floor((Date.parse(iso) - base) / (DAY * bucketDays));
    for (let offset = 0; offset < dayCount; offset += bucketDays) {
      const day = istDay(base + offset * DAY);
      const end = istDay(Math.min(dayStart(lastDay), base + (offset + bucketDays - 1) * DAY));
      series.push({ day, end, collected: 0, bookings: 0, travellers: 0, users: 0 });
    }
    verifiedTxns.forEach((t: any) => {
      if (inRange(t.created_at)) series[bucket(t.created_at)].collected += net(t);
    });
    active.forEach((b: any) => {
      if (!inRange(b.created_at)) return;
      const i = bucket(b.created_at);
      series[i].bookings += 1;
      if (SEATED.includes(b.booking_status)) series[i].travellers += Number(b.number_of_participants) || 1;
    });
    (usersSeriesRes.data || []).forEach((u: any) => {
      const point = series[bucket(u.created_at)];
      if (point) point.users += 1;
    });
  }

  // ── Departures board: seated bookings grouped by (trip, departure day) ──
  const nowDay = istDay(today);
  const horizon = istDay(today.getTime() + DEPARTURE_WINDOW_DAYS * DAY);
  const depMap = new Map<string, any>();
  active.forEach((b: any) => {
    if (!b.trip_id) return;
    const trip = tripById.get(b.trip_id);
    const dep = depDay(b.departure_date || trip?.start_date);
    if (!dep || dep < nowDay || dep > horizon) return;
    const key = `${b.trip_id}|${dep}`;
    const g = depMap.get(key) || {
      key, tripId: b.trip_id, date: dep, title: trip?.title || tripOf(b)?.title || 'Trip', destination: trip?.destination || '',
      cover: trip?.cover_image_url || trip?.image_url || null, capacity: (trip && seatLimitOn(trip, dep)) || 0,
      pax: 0, bookings: 0, collected: 0, due: 0, dueBookingIds: [] as string[], pendingReview: 0,
    };
    if (SEATED.includes(b.booking_status)) g.pax += Number(b.number_of_participants) || 1;
    g.bookings += 1;
    g.collected += revenueOf(b);
    const d = dueOf(b);
    g.due += d;
    // A B2B seller's balance is not their customer's to pay: nobody to remind.
    if (d > 1 && b.primary_passenger_phone && b.booking_status !== 'pending' && !b.b2b_account_id) g.dueBookingIds.push(b.id);
    if ((b.payment_transactions || []).some((t: any) => t.payment_status === 'pending')) g.pendingReview += 1;
    depMap.set(key, g);
  });
  // Dated (non-recurring) trips in the window with no bookings yet still belong on the board.
  tripsData.forEach((t: any) => {
    if (t.is_recurring || t.is_active === false || t.status === 'cancelled' || t.status === 'completed') return;
    const dep = depDay(t.start_date);
    if (!dep || dep < nowDay || dep > horizon || depMap.has(`${t.id}|${dep}`)) return;
    depMap.set(`${t.id}|${dep}`, {
      key: `${t.id}|${dep}`, tripId: t.id, date: dep, title: t.title, destination: t.destination || '',
      cover: t.cover_image_url || t.image_url || null, capacity: Number(t.max_participants) || 0,
      pax: 0, bookings: 0, collected: 0, due: 0, dueBookingIds: [], pendingReview: 0,
    });
  });
  const departures = Array.from(depMap.values())
    .map((g) => ({ ...g, daysAway: Math.round((dayStart(g.date) - dayStart(nowDay)) / DAY) }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));

  // ── Action inbox ──
  const personOf = (b: any) => ({
    name: b.primary_passenger_name || 'Customer',
    phone: b.primary_passenger_phone || null,
    email: b.primary_passenger_email || null,
  });
  const departureOf = (b: any) => depDay(b.departure_date || tripById.get(b.trip_id)?.start_date) || null;

  const approvals = active.flatMap((b: any) =>
    (b.payment_transactions || [])
      .filter((t: any) => t.payment_status === 'pending')
      .map((t: any) => ({
        kind: 'approval' as const,
        txnId: t.id,
        bookingId: b.id,
        amount: num(t.amount),
        reference: t.transaction_id || null,
        method: t.payment_method || t.payment_mode || null,
        paymentType: t.payment_type || null,
        createdAt: t.created_at,
        ...personOf(b),
        trip: tripById.get(b.trip_id)?.title || tripOf(b)?.title || 'Trip',
        departure: departureOf(b),
        pax: Number(b.number_of_participants) || 1,
        bookingStatus: b.booking_status,
        owed: fullOf(b),
        paid: paidOf(b),
      })),
  ).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));

  const cashPending = active
    .filter((b: any) => b.payment_mode === 'cash' && ['cash_pending', 'pending_cash'].includes(String(b.payment_status)))
    .map((b: any) => ({
      kind: 'cash' as const, bookingId: b.id, createdAt: b.created_at, ...personOf(b),
      trip: tripById.get(b.trip_id)?.title || tripOf(b)?.title || 'Trip', departure: departureOf(b), amount: dueOf(b),
    }));

  // Balances due on departures within the window — the ones worth chasing now.
  const dueSoon = active
    .filter((b: any) => b.booking_status !== 'pending' && !b.b2b_account_id && dueOf(b) > 1)
    .map((b: any) => ({ b, dep: departureOf(b) }))
    .filter(({ dep }) => dep && dep >= nowDay && dep <= istDay(today.getTime() + 7 * DAY))
    .map(({ b, dep }) => ({
      kind: 'due' as const, bookingId: b.id, ...personOf(b), trip: tripById.get(b.trip_id)?.title || tripOf(b)?.title || 'Trip',
      departure: dep, daysAway: Math.round((dayStart(dep!) - dayStart(nowDay)) / DAY), amount: dueOf(b),
    }))
    .sort((a, b) => a.daysAway - b.daysAway || b.amount - a.amount);

  // Optional audit history. Guest bookings may have no activity log.
  const lastReminder: Record<string, string> = {};
  const relevant = new Set([...dueSoon.map(item => item.bookingId), ...departures.flatMap(dep => dep.dueBookingIds)]);
  for (const entry of reminderLog.data || []) {
    const id = entry.metadata?.booking_id;
    if (relevant.has(id) && !lastReminder[id]) lastReminder[id] = entry.created_at;
  }

  // Departures within a week that are less than 40% full.
  const lowFill = departures
    .filter((d) => d.daysAway <= 7 && d.capacity > 0 && d.pax / d.capacity < 0.4)
    .map((d) => ({ kind: 'lowfill' as const, tripId: d.tripId, trip: d.title, departure: d.date, daysAway: d.daysAway, pax: d.pax, capacity: d.capacity }));

  // ── Top trips in the period (by money collected in it) ──
  const tripAgg = new Map<string, { tripId: string; title: string; cover: string | null; bookings: number; travellers: number; collected: number; due: number }>();
  const tripRow = (id: string, b?: any) => {
    let g = tripAgg.get(id);
    if (!g) {
      const t = tripById.get(id);
      g = { tripId: id, title: t?.title || (b && tripOf(b)?.title) || 'Trip', cover: t?.cover_image_url || t?.image_url || null, bookings: 0, travellers: 0, collected: 0, due: 0 };
      tripAgg.set(id, g);
    }
    return g;
  };
  own.forEach((b: any) => {
    if (!b.trip_id) return;
    (b.payment_transactions || []).forEach((t: any) => {
      if (settled(t) && inRange(t.created_at)) tripRow(b.trip_id, b).collected += net(t);
    });
  });
  active.forEach((b: any) => {
    if (!b.trip_id || !inRange(b.created_at)) return;
    const g = tripRow(b.trip_id, b);
    g.bookings += 1;
    if (SEATED.includes(b.booking_status)) g.travellers += Number(b.number_of_participants) || 1;
    g.due += dueOf(b);
  });
  const topTrips = Array.from(tripAgg.values())
    .filter((g) => g.collected > 0 || g.bookings > 0)
    .sort((a, b) => b.collected - a.collected || b.bookings - a.bookings)
    .slice(0, 5);

  // ── Booking pipeline for the period (every booking made in it, cancelled too) ──
  const madeInRange = bookings.filter((b: any) => inRange(b.created_at));
  const countStatus = (...s: string[]) => madeInRange.filter((b: any) => s.includes(b.booking_status)).length;
  const pipeline = {
    pending: countStatus('pending'),
    seatLocked: countStatus('seat_locked', 'remaining_submitted'),
    confirmed: countStatus('confirmed', 'on_trip'),
    completed: countStatus('completed'),
    referred: countStatus('referred'),
    cancelled: countStatus('cancelled', 'rejected'),
    total: madeInRange.length,
  };

  // ── How money came in during the period ──
  const methodLabel = (t: any) => {
    const m = String(t.payment_method || t.payment_mode || 'other').toLowerCase();
    if (m.includes('razorpay') || m.includes('online') || m.includes('card')) return 'Online';
    if (m.includes('upi') || m.includes('qr')) return 'UPI';
    if (m.includes('cash')) return 'Cash';
    if (m.includes('bank') || m.includes('neft') || m.includes('imps')) return 'Bank';
    if (m.includes('wallet')) return 'Wallet';
    return 'Other';
  };
  const mix = new Map<string, { method: string; amount: number; count: number }>();
  verifiedTxns.forEach((t: any) => {
    if (!inRange(t.created_at)) return;
    const k = methodLabel(t);
    const g = mix.get(k) || { method: k, amount: 0, count: 0 };
    g.amount += net(t);
    g.count += 1;
    mix.set(k, g);
  });
  const paymentMix = Array.from(mix.values()).sort((a, b) => b.amount - a.amount);

  // ── Latest bookings (any status) ──
  const recentBookings = bookings.slice(0, 6).map((b: any) => ({
    id: b.id,
    name: b.primary_passenger_name || 'Customer',
    trip: tripById.get(b.trip_id)?.title || tripOf(b)?.title || 'Trip',
    pax: Number(b.number_of_participants) || 1,
    status: b.booking_status,
    total: isPartner(b) ? 0 : fullOf(b),
    paid: revenueOf(b),
    departure: departureOf(b),
    createdAt: b.created_at,
    offline: !!b.is_offline_booking,
  }));

  // ── Previous period, day-aligned to `series`, for the "vs before" overlay ──
  const prevSeries: number[] = series.map(() => 0);
  {
    const base = dayStart(istDay(prevStart));
    verifiedTxns.forEach((t: any) => {
      if (!inPrev(t.created_at)) return;
      const i = Math.floor((Date.parse(t.created_at) - base) / (DAY * bucketDays));
      if (i >= 0 && i < prevSeries.length) prevSeries[i] += net(t);
    });
  }

  // The other series, aligned the same way (Admin V2 trend chart).
  const prevTrends = { bookings: series.map(() => 0), travellers: series.map(() => 0), users: series.map(() => 0) };
  {
    const base = dayStart(istDay(prevStart));
    const add = (list: number[], iso: string, n: number) => {
      const i = Math.floor((Date.parse(iso) - base) / (DAY * bucketDays));
      if (i >= 0 && i < list.length) list[i] += n;
    };
    active.forEach((b: any) => {
      if (!inPrev(b.created_at)) return;
      add(prevTrends.bookings, b.created_at, 1);
      if (SEATED.includes(b.booking_status)) add(prevTrends.travellers, b.created_at, Number(b.number_of_participants) || 1);
    });
    (usersPrevRes.data || []).forEach((u: any) => add(prevTrends.users, u.created_at, 1));
  }

  // ── Who books, how early and from where: active bookings made in the period ──
  const made = active.filter((b: any) => inRange(b.created_at));
  const sources = { website: 0, offline: 0, partner: 0 };
  const groupSizes = [0, 0, 0, 0, 0]; // 1, 2, 3, 4, 5+ travellers
  const leadTimes = [0, 0, 0, 0, 0]; // departs within 3, 7, 14, 30 days of booking, or later
  made.forEach((b: any) => {
    sources[isPartner(b) ? 'partner' : b.is_offline_booking ? 'offline' : 'website'] += 1;
    groupSizes[Math.min(5, Math.max(1, Number(b.number_of_participants) || 1)) - 1] += 1;
    const dep = departureOf(b);
    if (!dep) return;
    const days = Math.round((dayStart(dep) - dayStart(istDay(b.created_at))) / DAY);
    if (days >= 0) leadTimes[days <= 3 ? 0 : days <= 7 ? 1 : days <= 14 ? 2 : days <= 30 ? 3 : 4] += 1;
  });
  // A returning customer had an earlier active booking, matched by account or phone number.
  const customerOf = (b: any) => b.user_id || String(b.primary_passenger_phone || '').replace(/\D/g, '').slice(-10);
  const firstBooked = new Map<string, number>();
  active.forEach((b: any) => {
    const who = customerOf(b), at = Date.parse(b.created_at);
    if (who && at < (firstBooked.get(who) ?? Infinity)) firstBooked.set(who, at);
  });
  const buyers = new Map<string, boolean>();
  made.forEach((b: any) => {
    const who = customerOf(b);
    if (who) buyers.set(who, !!buyers.get(who) || firstBooked.get(who)! < Date.parse(b.created_at));
  });
  const customers = { total: buyers.size, returning: Array.from(buyers.values()).filter(Boolean).length };

  // ── When people book: weekday (Mon=0) × 3-hour block, IST ──
  const bookingHeat: number[][] = Array.from({ length: 7 }, () => Array(8).fill(0));
  madeInRange.forEach((b: any) => {
    const ist = new Date(new Date(b.created_at).getTime() + IST_OFFSET_MS);
    bookingHeat[(ist.getUTCDay() + 6) % 7][Math.floor(ist.getUTCHours() / 3)] += 1;
  });

  const periodOwn = own.filter((b: any) => inRange(b.created_at));
  const avgBookingValue = periodOwn.length ? periodOwn.reduce((s: number, b: any) => s + fullOf(b), 0) / periodOwn.length : 0;

  const pendingApproval = new Set(approvals.map((a) => a.bookingId)).size;
  const nextDep = departures.find((d) => d.pax > 0) || departures[0];

  return NextResponse.json({
    generatedAt: new Date().toISOString(),
    limited: (bookingsRes.count != null ? bookings.length < bookingsRes.count : bookings.length >= 10000) || (usersSeriesRes.data || []).length < (usersRangeRes.count || 0) || (settlementsRes.data || []).length < (settlementsRes.count || 0),
    period, prev, series, dayCount, bucketDays,
    refunded: own.reduce((sum, booking) => sum + refundedOf(booking), 0),
    pendingBalance: own.filter(b => b.booking_status === 'pending').reduce((sum, b) => sum + dueOf(b), 0),
    adminName: adminProfileRes.data?.first_name || null,
    totalUsers: usersCountRes.count || 0,
    verifiedUsers: verifiedCountRes.count || 0,
    newUsersToday: usersTodayRes.count || 0,
    activeBookings: active.length,
    collected, outstanding, outstandingBookings, partnerCommission, partnersOweYou, youOwePartners,
    activeTrips: tripsData.filter((t: any) => t.is_active !== false && t.status !== 'cancelled' && t.status !== 'completed').length,
    collectedToday, collectedThisWeek, newBookingsToday,
    pendingApproval, seatLockWithBalance,
    nextTripDays: nextDep ? nextDep.daysAway : null,
    unresolvedErrors: countOpenProblems((errorsRes.data || []) as any),
    lastReminder,
    inbox: { approvals, cashPending, dueSoon, lowFill },
    departures,
    topTrips, pipeline, paymentMix, recentBookings, avgBookingValue, prevSeries, bookingHeat,
    collectedYesterday, newBookingsYesterday, collectedThisMonth, prevTrends, sources, groupSizes, leadTimes, customers,
  });
}
