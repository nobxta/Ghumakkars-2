'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient, getSessionUser } from '@/lib/supabase/client';
import { seatLockBaseOf, isPendingCashBooking } from '@/lib/booking-money';
import { resolveDueDate } from '@/lib/payment-due';
import { lastTripDay } from '@/lib/trip-dates';
import { IMG } from '@/lib/image';
import {
  Calendar, MapPin, Clock, Users, CheckCircle, Lock, XCircle,
  ChevronRight, Compass, IndianRupee, Mountain,
} from 'lucide-react';
import { BookingsListSkeleton } from '@/components/ui/Skeleton';
import AppScreen, { AppBarButton } from '@/components/app/AppScreen';

interface Booking {
  id: string;
  booking_status: string;
  payment_status?: string;
  payment_method?: string;
  payment_mode?: string;
  amount_paid?: number;
  total_price?: number;
  final_amount?: number;
  coupon_discount?: number;
  wallet_amount_used?: number;
  waived_amount?: number;
  addons_total?: number;
  number_of_participants: number;
  created_at: string;
  rejection_reason?: string;
  departure_date?: string;
  payment_transactions?: { amount: number; payment_status: string; amount_refunded?: number }[];
  trips?: {
    id: string;
    title: string;
    destination: string;
    start_date?: string;
    end_date?: string;
    duration_days?: number;
    is_recurring?: boolean;
    discounted_price?: number;
    payment_due_days_before?: number | null;
    image_url?: string;
    cover_image_url?: string;
  };
}

type Tab = 'upcoming' | 'past' | 'cancelled';

const num = (v: unknown) => parseFloat(String(v ?? 0)) || 0;
const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const dayMs = 86400000;

/** Local-date parse of 'YYYY-MM-DD' (avoids the UTC off-by-one). */
function parseDay(v?: string | null): Date | null {
  if (!v) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate());
}
const short = (d: Date | null) => (d ? d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '');
const withYear = (d: Date | null) => (d ? d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

/** Everything a card needs, worked out the same way as the booking detail page. */
function describe(b: Booking, globalDueDays?: number) {
  const trip = b.trips;
  const today = new Date();
  const todayMid = new Date(today.getFullYear(), today.getMonth(), today.getDate());

  const startStr = trip?.is_recurring && b.departure_date ? b.departure_date : trip?.start_date;
  const start = parseDay(startStr);
  let end = parseDay(trip?.is_recurring && b.departure_date ? null : trip?.end_date);
  if (!end && start) end = new Date(start.getTime() + Math.max(0, (trip?.duration_days || 1) - 1) * dayMs);

  const closed = b.booking_status === 'cancelled' || b.booking_status === 'rejected';
  const daysToStart = start ? Math.round((start.getTime() - todayMid.getTime()) / dayMs) : null;
  const home = trip ? parseDay(lastTripDay(trip, b.departure_date)) : end;
  const ended = b.booking_status === 'completed' || (!!home && home.getTime() < todayMid.getTime());
  const live = !!start && !ended && (daysToStart ?? 1) <= 0;

  // Money: trip price − coupon − wallet − discount + add-ons = total; total − paid = left.
  const pax = Number(b.number_of_participants) || 1;
  const seatLock = b.payment_method === 'seat_lock' || ['seat_locked', 'remaining_submitted'].includes(b.booking_status);
  const tripPrice = seatLock ? seatLockBaseOf(b as any, trip as any) : (num(b.total_price) || num(trip?.discounted_price) * pax);
  const total = Math.max(0, tripPrice - num(b.coupon_discount) - num(b.wallet_amount_used) - num(b.waived_amount)) + num(b.addons_total);
  const txns = Array.isArray(b.payment_transactions) ? b.payment_transactions : [];
  const verified = txns.filter((t) => t.payment_status === 'verified').reduce((s, t) => s + num(t.amount), 0);
  const paid = verified || num(b.amount_paid);
  const verifying = txns.filter((t) => t.payment_status === 'pending').reduce((s, t) => s + num(t.amount), 0);
  const refunded = txns.reduce((s, t) => s + num(t.amount_refunded), 0);
  const left = Math.max(0, total - paid);
  const dueBy = resolveDueDate(start, trip?.payment_due_days_before, globalDueDays, b.created_at);
  const cash = isPendingCashBooking(b as any);

  // Status chip — same words as the booking page.
  const s = b.booking_status;
  const chip =
    s === 'cancelled' ? { label: 'Cancelled', cls: 'bg-gray-100 text-gray-700', icon: <XCircle className="h-3 w-3" /> }
    : s === 'rejected' ? { label: 'Not confirmed', cls: 'bg-red-50 text-red-700', icon: <XCircle className="h-3 w-3" /> }
    : cash ? { label: 'Pay in cash', cls: 'bg-amber-50 text-amber-800', icon: <IndianRupee className="h-3 w-3" /> }
    : s === 'pending' ? { label: 'Under review', cls: 'bg-blue-50 text-blue-700', icon: <Clock className="h-3 w-3" /> }
    : s === 'remaining_submitted' ? { label: 'Verifying payment', cls: 'bg-blue-50 text-blue-700', icon: <Clock className="h-3 w-3" /> }
    : ended ? { label: 'Completed', cls: 'bg-purple-50 text-purple-700', icon: <CheckCircle className="h-3 w-3" /> }
    : s === 'seat_locked' ? { label: 'Seat reserved', cls: 'bg-amber-50 text-amber-800', icon: <Lock className="h-3 w-3" /> }
    : live ? { label: 'On trip', cls: 'bg-blue-50 text-blue-700', icon: <MapPin className="h-3 w-3" /> }
    : { label: 'Confirmed', cls: 'bg-green-50 text-green-700', icon: <CheckCircle className="h-3 w-3" /> };

  // Countdown shown on the photo (active upcoming / live trips only).
  const badge = closed || ended || !start ? null
    : live ? 'On trip'
    : daysToStart === 1 ? 'Tomorrow'
    : `In ${daysToStart} days`;

  // One line that tells the customer what (if anything) they need to do.
  const action: { tone: 'amber' | 'blue' | 'red'; text: string } | null =
    s === 'rejected' ? { tone: 'red', text: b.rejection_reason || "We couldn't verify your payment. Chat with us if this is a mistake." }
    : closed ? null
    : ended ? (left > 0 && verifying <= 0 && !cash && s !== 'pending' && s !== 'remaining_submitted' ? { tone: 'amber', text: `Trip over. ${inr(left)} is still to pay` } : null)
    : cash ? { tone: 'amber', text: 'Pay in cash to confirm your seat' }
    : s === 'pending' || s === 'remaining_submitted' || verifying > 0 ? { tone: 'blue', text: "We're verifying your payment. We'll email you once it's confirmed." }
    : s === 'seat_locked' && left > 0 ? { tone: 'amber', text: `Pay the ${inr(left)} balance${dueBy ? ` by ${short(dueBy)}` : ' before the trip'} to confirm your seat` }
    : null;

  const tab: Tab = closed ? 'cancelled' : ended ? 'past' : 'upcoming';
  return { start, end, closed, ended, live, badge, chip, action, tab, pax, total, paid, left, refunded, verifying };
}

export default function BookingsPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [dueDays, setDueDays] = useState<number | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab | null>(null);
  const router = useRouter();
  const supabase = createClient();

  useEffect(() => {
    const init = async () => {
      const { data: { user: currentUser } } = await getSessionUser(supabase);
      if (!currentUser) {
        router.push('/auth/signin?redirect=/bookings');
        return;
      }

      const [{ data }, settings] = await Promise.all([
        supabase
          .from('bookings')
          .select(`
            id, booking_status, payment_status, payment_method, payment_mode,
            amount_paid, total_price, final_amount, coupon_discount, wallet_amount_used,
            waived_amount, addons_total, number_of_participants, created_at,
            rejection_reason, departure_date,
            payment_transactions ( amount, payment_status, amount_refunded ),
            trips (id, title, destination, start_date, end_date, duration_days, duration_text, is_recurring,
                   discounted_price, payment_due_days_before, image_url, cover_image_url)
          `)
          .eq('user_id', currentUser.id)
          .order('created_at', { ascending: false }),
        fetch('/api/payment/settings').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);

      setBookings((data || []) as any);
      if (settings?.dueDaysBefore != null) setDueDays(Number(settings.dueDaysBefore));
      setLoading(false);
    };
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading) {
    return <BookingsListSkeleton />;
  }

  const rows = bookings.map((b) => ({ b, d: describe(b, dueDays) }));
  const groups: Record<Tab, typeof rows> = {
    // Next trip first; past trips most recent first.
    upcoming: rows.filter((r) => r.d.tab === 'upcoming').sort((x, y) => (x.d.start?.getTime() ?? Infinity) - (y.d.start?.getTime() ?? Infinity)),
    past: rows.filter((r) => r.d.tab === 'past').sort((x, y) => (y.d.start?.getTime() ?? 0) - (x.d.start?.getTime() ?? 0)),
    cancelled: rows.filter((r) => r.d.tab === 'cancelled'),
  };
  // Open on the first tab that has something in it.
  const activeTab: Tab = tab ?? (groups.upcoming.length ? 'upcoming' : groups.past.length ? 'past' : groups.cancelled.length ? 'cancelled' : 'upcoming');
  const list = groups[activeTab];
  const needsAction = [...groups.upcoming, ...groups.past].filter((r) => r.d.action && r.d.action.tone === 'amber').length;

  const tabs: { key: Tab; label: string }[] = [
    { key: 'upcoming', label: 'Upcoming' },
    { key: 'past', label: 'Past' },
    { key: 'cancelled', label: 'Cancelled' },
  ];

  const subtitle = bookings.length === 0
    ? 'Your trips will show up here'
    : needsAction > 0
      ? `${needsAction} ${needsAction === 1 ? 'booking needs' : 'bookings need'} a payment`
      : groups.upcoming.length > 0
        ? `${groups.upcoming.length} upcoming ${groups.upcoming.length === 1 ? 'trip' : 'trips'}`
        : 'No upcoming trips';

  const empty = {
    upcoming: { title: 'No upcoming trips', text: 'Pick your next adventure and it will show up here.' },
    past: { title: 'No past trips yet', text: 'Trips you have completed will show up here.' },
    cancelled: { title: 'No cancelled bookings', text: 'Good news: nothing here.' },
  }[activeTab];

  return (
    <AppScreen
      title="My bookings"
      subtitle={<span className={needsAction > 0 ? 'font-semibold text-amber-700' : ''}>{subtitle}</span>}
      action={<AppBarButton href="/trips" label="Explore trips" icon={Compass} />}
      width="wide"
    >
      {/* Tabs — stick under the phone app bar while the list scrolls */}
      {bookings.length > 0 && (
        <div className="sticky top-[calc(env(safe-area-inset-top,0px)+56px)] z-30 -mx-4 mb-4 bg-[#F6F5FB]/95 px-4 pb-2 pt-1 backdrop-blur md:static md:mx-0 md:bg-transparent md:px-0 md:pt-0 md:backdrop-blur-none">
          <div role="tablist" aria-label="Bookings" className="flex w-full rounded-2xl bg-[#ECE9F6]/70 p-1 md:inline-flex md:w-auto">
            {tabs.map((t) => {
              const on = activeTab === t.key;
              const n = groups[t.key].length;
              return (
                <button
                  key={t.key}
                  role="tab"
                  aria-selected={on}
                  onClick={() => { setTab(t.key); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                  className={`no-min-touch flex h-10 min-w-0 flex-1 items-center justify-center gap-1 rounded-xl px-1.5 text-[13px] font-semibold transition-all min-[360px]:gap-1.5 min-[360px]:px-3 min-[360px]:text-sm md:flex-none md:px-4 ${
                    on ? 'bg-white text-[#191b23] shadow-[0_1px_3px_rgba(15,23,42,0.12)]' : 'text-[#5B6070] hover:text-[#191b23]'
                  }`}
                >
                  {t.label}
                  {n > 0 && (
                    <span className={`min-w-[18px] shrink-0 rounded-full px-1 py-px text-[11px] tabular-nums ${on ? 'bg-[#EFE9FD] text-[#6D28D9]' : 'bg-white/70 text-[#5B6070]'}`}>{n}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* List */}
      {list.length === 0 ? (
        <div className="rounded-[24px] border border-[#ECE9F6] bg-white px-6 py-14 text-center">
          <span className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-[#EFE9FD] text-[#6D28D9]">
            <Mountain className="h-8 w-8" />
          </span>
          <h2 className="text-lg font-bold">{bookings.length === 0 ? 'No bookings yet' : empty.title}</h2>
          <p className="mx-auto mb-6 mt-1 max-w-xs text-sm text-[#5B6070]">{bookings.length === 0 ? 'Book your first trip and it will show up here.' : empty.text}</p>
          {activeTab !== 'cancelled' && (
            <Link href="/trips" className="inline-flex h-12 items-center gap-2 rounded-2xl bg-[#6D28D9] px-6 text-sm font-bold text-white transition-colors hover:bg-[#5B21B6]">
              <Compass className="h-4 w-4" /> Explore trips
            </Link>
          )}
        </div>
      ) : (
        <ul key={activeTab} className="app-in grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4">
          {list.map(({ b, d }) => <BookingCard key={b.id} b={b} d={d} />)}
        </ul>
      )}
    </AppScreen>
  );
}

function BookingCard({ b, d }: { b: Booking; d: ReturnType<typeof describe> }) {
  const [imgBroken, setImgBroken] = useState(false);
  const cover = b.trips?.cover_image_url || b.trips?.image_url || '';
  const dates = d.start ? (d.end && d.end.getTime() !== d.start.getTime() ? `${short(d.start)} – ${short(d.end)}` : withYear(d.start)) : 'Dates to be announced';
  const actionCls = d.action?.tone === 'amber' ? 'bg-amber-50 text-amber-900'
    : d.action?.tone === 'blue' ? 'bg-blue-50 text-blue-900'
    : 'bg-red-50 text-red-800';

  // Money line: what they paid, what it costs, what's left.
  const money = d.closed
    ? (d.paid > 0
        ? { left: `Paid ${inr(d.paid)}`, right: d.refunded > 0 ? `${inr(d.refunded)} refunded` : b.booking_status === 'cancelled' ? 'Refund in progress' : '', rightCls: d.refunded > 0 ? 'text-green-700' : 'text-gray-500' }
        : { left: 'No payment made', right: '', rightCls: '' })
    : d.left > 0 && d.verifying > 0
      ? { left: `Paid ${inr(d.paid)} of ${inr(d.total)}`, right: `${inr(Math.min(d.verifying, d.left))} being verified`, rightCls: 'text-blue-700' }
    : d.left > 0
      ? { left: d.paid > 0 ? `Paid ${inr(d.paid)} of ${inr(d.total)}` : `Total ${inr(d.total)}`, right: `${inr(d.left)} left`, rightCls: 'text-amber-700' }
      : { left: `Paid ${inr(d.paid)}`, right: 'Fully paid', rightCls: 'text-green-700' };

  return (
    <li className="min-w-0">
      <Link
        href={`/bookings/${b.id}`}
        className={`group flex h-full flex-col overflow-hidden rounded-[22px] border border-[#ECE9F6] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-[transform,box-shadow] duration-150 hover:shadow-[0_10px_30px_-12px_rgba(15,23,42,0.18)] active:scale-[0.985] ${d.closed ? 'opacity-90' : ''}`}
      >
        <div className="flex gap-3 p-3">
          {/* Photo */}
          <div className="relative h-[92px] w-[92px] flex-shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-purple-100 to-purple-50 sm:h-[104px] sm:w-[120px]">
            {cover && !imgBroken ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={IMG.cardThumb(cover)}
                alt=""
                loading="lazy"
                onError={() => setImgBroken(true)}
                className={`absolute inset-0 h-full w-full object-cover ${d.closed ? 'grayscale-[60%]' : ''}`}
              />
            ) : (
              <Mountain aria-hidden className="absolute inset-0 m-auto h-8 w-8 text-purple-300" />
            )}
            {d.badge && (
              <span className="absolute inset-x-1.5 bottom-1.5 truncate rounded-full bg-black/55 px-2 py-0.5 text-center text-[10px] font-bold text-white backdrop-blur-sm">
                {d.badge}
              </span>
            )}
          </div>

          {/* Details */}
          <div className="min-w-0 flex-1 py-0.5">
            <div className="flex items-start justify-between gap-2">
              <span className={`inline-flex max-w-full items-center gap-1 truncate rounded-full px-2 py-0.5 text-[11px] font-semibold ${d.chip.cls}`}>
                {d.chip.icon}{d.chip.label}
              </span>
              <ChevronRight aria-hidden className="h-4 w-4 flex-shrink-0 text-[#B8BCC8] transition-colors group-hover:text-[#6D28D9]" />
            </div>
            <h2 className="mt-1.5 line-clamp-2 text-[15px] font-bold leading-snug">{b.trips?.title || 'Your trip'}</h2>
            <p className="mt-1 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] text-[#5B6070]">
              <span className="inline-flex items-center gap-1"><Calendar className="h-3.5 w-3.5 text-[#9AA0AE]" />{dates}</span>
              <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5 text-[#9AA0AE]" />{d.pax}</span>
            </p>
            {b.trips?.destination && (
              <p className="mt-0.5 flex min-w-0 items-center gap-1 text-[12px] text-[#5B6070]">
                <MapPin className="h-3.5 w-3.5 flex-shrink-0 text-[#9AA0AE]" /><span className="truncate">{b.trips.destination}</span>
              </p>
            )}
          </div>
        </div>

        {/* Money */}
        <div className="mt-auto flex items-center justify-between gap-3 border-t border-[#F1EFF7] px-4 py-2.5 text-[13px]">
          <span className="truncate tabular-nums text-[#5B6070]">{money.left}</span>
          {money.right && <span className={`flex-shrink-0 font-semibold tabular-nums ${money.rightCls}`}>{money.right}</span>}
        </div>

        {/* What to do next */}
        {d.action && (
          <p className={`px-4 py-2.5 text-[13px] font-medium leading-snug ${actionCls}`}>{d.action.text}</p>
        )}
      </Link>
    </li>
  );
}
