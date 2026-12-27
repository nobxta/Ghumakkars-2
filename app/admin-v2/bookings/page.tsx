'use client';

import { useSearchParams } from 'next/navigation';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Plus, RefreshCw, Search, SlidersHorizontal, X } from 'lucide-react';
import {
  type Booking, type FilterKey, SORT_OPTIONS, bookingStatus, bookingStatuses, commissionAmount, customerContact, customerName, departureDate, fmtDate, fmtMoney,
  hasPendingTransaction, isReferralBooking, methodKey, methodLabel, needsReview, optionKey, partnerMoney, paymentMethods, paymentState, paymentStates, statusLabel, titleCase,
} from '@/lib/admin-bookings';
import { moneyOf } from '@/lib/booking-money';
import OfflineBookingForm from '@/components/admin/OfflineBookingForm';
import { useAdminLive } from '@/components/admin/live/AdminLiveProvider';
import { BookingSheet, DeleteBooking, dueOn, RecordCash, ReviewPayment, isCashPending, toneOf } from '@/components/admin-v2/BookingActions';
import { Avatar, Bones, Count, Field, Land, LoadError, PageHead, Pager, Segmented, Sheet, Tag, num, plural } from '@/components/admin-v2/ui';

/* Filters live in the URL under the same names as the classic page, so links work in both. */
const DEFAULTS = {
  q: '', trip: 'all', createdFrom: '', createdTo: '', seated: '', from: '', to: '', bookingStatus: 'all', paymentStatus: 'all',
  paymentMethod: 'all', paymentOption: 'all', source: 'all', sort: 'created_desc', quick: 'all',
};
type Filters = typeof DEFAULTS;
const KEYS = Object.keys(DEFAULTS) as (keyof Filters)[];
const PANEL: (keyof Filters)[] = ['trip', 'from', 'to', 'bookingStatus', 'paymentStatus', 'paymentMethod', 'paymentOption', 'source'];
const SIZE = 25;
const SEATED = ['confirmed', 'seat_locked', 'remaining_submitted', 'on_trip', 'completed'];
const OPTION_LABEL: Record<string, string> = { seat_lock: 'Seat Lock', full: 'Full Payment', cash: 'Pay in Person' };
const SOURCE_LABEL: Record<string, string> = { direct: 'Direct', referral: 'Partner bookings', partner_owes: 'Partner owes you', we_owe: 'You owe partner' };
const METHOD_LABEL = (m: string) => methodLabel({ payment_mode: m });

function applyFilters(rows: Booking[], f: Filters): Booking[] {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const weekEnd = new Date(today); weekEnd.setDate(today.getDate() + 7);
  const start = Date.parse(f.createdFrom + 'T00:00:00+05:30'), end = Date.parse(f.createdTo + 'T23:59:59.999+05:30');
  const q = f.q.trim().toLowerCase();
  const out = rows.filter((b) => {
    if (start <= end) { // counts opened from the dashboard: active bookings created in that period
      const at = Date.parse(b.created_at);
      if (!(at >= start && at <= end) || ['cancelled', 'rejected'].includes(b.booking_status)) return false;
      if (f.seated === '1' && !SEATED.includes(b.booking_status)) return false;
    }
    if (q && ![b.id, customerName(b), customerContact(b), b.primary_passenger_phone, b.profiles?.phone, b.trips?.title, b.trips?.destination].filter(Boolean).join(' ').toLowerCase().includes(q)) return false;
    if (f.trip !== 'all' && b.trip_id !== f.trip) return false;
    const dep = departureDate(b);
    if ((f.from && (!dep || dep < f.from)) || (f.to && (!dep || dep > f.to))) return false;
    if (f.bookingStatus !== 'all' && bookingStatus(b) !== f.bookingStatus && b.booking_status !== f.bookingStatus) return false;
    if (f.paymentStatus !== 'all' && paymentState(b) !== f.paymentStatus) return false;
    if (f.paymentMethod !== 'all' && methodKey(b) !== f.paymentMethod) return false;
    if (f.paymentOption !== 'all' && optionKey(b) !== f.paymentOption) return false;
    const partner = isReferralBooking(b);
    if (f.source === 'direct' && partner) return false;
    if (f.source === 'referral' && !partner) return false;
    if (f.source === 'partner_owes' && (!partner || partnerMoney(b).state !== 'they_owe')) return false;
    if (f.source === 'we_owe' && (!partner || partnerMoney(b).state !== 'we_owe')) return false;
    if (f.quick === 'needs_review') return needsReview(b);
    if (f.quick === 'referrals') return partner;
    if (['pending', 'seat_locked', 'confirmed', 'cancelled'].includes(f.quick)) return b.booking_status === f.quick;
    if (['upcoming', 'today', 'week'].includes(f.quick)) {
      if (!dep) return false;
      const d = new Date(dep);
      return f.quick === 'today' ? d.toDateString() === today.toDateString() : d >= today && (f.quick === 'upcoming' || d <= weekEnd);
    }
    return true;
  });
  const by: Record<string, (a: Booking, b: Booking) => number> = {
    departure_asc: (a, b) => String(departureDate(a) || '').localeCompare(String(departureDate(b) || '')),
    amount_desc: (a, b) => moneyOf(b).owed - moneyOf(a).owed,
    due_desc: (a, b) => moneyOf(b).remaining - moneyOf(a).remaining,
    status: (a, b) => bookingStatus(a).localeCompare(bookingStatus(b)),
  };
  return out.sort(by[f.sort] || ((a, b) => Date.parse(b.created_at || 0) - Date.parse(a.created_at || 0)));
}

export default function BookingsV2() {
  const params = useSearchParams();
  const { toast, notifyChanged, dataVersion } = useAdminLive();
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [f, setF] = useState<Filters>(DEFAULTS);
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const [mode, setMode] = useState<'' | 'review' | 'cash' | 'delete' | 'offline' | 'filters'>('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/bookings', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setBookings(json.bookings || []); setSummary(json.summary || {}); setError('');
    } catch { setError('Bookings could not be loaded.'); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  // Something changed elsewhere (a new booking, a payment reviewed from the bell).
  const seen = useRef(dataVersion);
  useEffect(() => { if (seen.current !== dataVersion) { seen.current = dataVersion; load(); } }, [dataVersion, load]);

  // A link into this page replaces the filters; changing filters rewrites the URL in place.
  const written = useRef<string | null>(null);
  const query = params.toString();
  useEffect(() => {
    if (query === written.current) return;
    const p = new URLSearchParams(query);
    setF(Object.fromEntries(KEYS.map((k) => [k, p.get(k) || DEFAULTS[k]])) as Filters);
    setOpenId(p.get('open'));
    setPage(1);
    written.current = query;
    if (p.has('new')) { // "Add booking" on the dashboard
      setMode('offline');
      p.delete('new');
      written.current = p.toString();
      window.history.replaceState(null, '', location.pathname + (written.current ? '?' + written.current : ''));
    }
  }, [query]);
  const write = (next: Filters, open: string | null) => {
    const p = new URLSearchParams(KEYS.filter((k) => next[k] && next[k] !== DEFAULTS[k]).map((k) => [k, next[k]]));
    if (open) p.set('open', open);
    written.current = p.toString();
    window.history.replaceState(null, '', location.pathname + (written.current ? '?' + written.current : ''));
  };
  const set = (v: Partial<Filters>) => { const next = { ...f, ...v }; setF(next); setPage(1); write(next, openId); };
  const open = (id: string | null) => { setOpenId(id); write(f, id); };

  const all = useMemo(() => bookings || [], [bookings]);
  const rows = useMemo(() => applyFilters(all, f), [all, f]);
  const trips = useMemo(() => Array.from(new Map(all.filter((b) => b.trip_id).map((b) => [b.trip_id, String(b.trips?.title || b.trips?.destination || 'Trip')] as [string, string]))).sort((a, b) => a[1].localeCompare(b[1])), [all]);
  const partner = useMemo(() => {
    const list = all.filter(isReferralBooking);
    return { count: list.length, margin: list.reduce((s, b) => s + (Number(commissionAmount(b)) || 0), 0) };
  }, [all]);
  const at = Math.min(page, Math.max(1, Math.ceil(rows.length / SIZE)));
  const shown = rows.slice((at - 1) * SIZE, at * SIZE);
  const selected = all.find((b) => b.id === openId) || null;
  const missing = !!openId && !!bookings && !loading && !selected;
  useEffect(() => { if (missing) toast('That booking was not found', 'error'); }, [missing, toast]);

  const done = (message: string) => { toast(message); if (mode === 'delete') open(null); setMode(''); notifyChanged(); };
  const count = (s: string) => all.filter((b) => b.booking_status === s).length;
  const panelCount = PANEL.filter((k) => f[k] !== DEFAULTS[k]).length;
  const toggle = (k: keyof Filters, v: string) => set({ [k]: f[k] === v ? DEFAULTS[k] : v });

  const chips: [string, Partial<Filters>][] = [];
  if (f.createdFrom && f.createdTo) chips.push([`${f.seated ? 'Seated, booked' : 'Booked'} ${fmtDate(f.createdFrom)} – ${fmtDate(f.createdTo)}`, { createdFrom: '', createdTo: '', seated: '' }]);
  if (f.trip !== 'all') chips.push([trips.find(([id]) => id === f.trip)?.[1] || 'Trip', { trip: 'all' }]);
  if (f.from) chips.push(['Leaves from ' + fmtDate(f.from), { from: '' }]);
  if (f.to) chips.push(['Leaves by ' + fmtDate(f.to), { to: '' }]);
  if (f.bookingStatus !== 'all') chips.push([statusLabel(f.bookingStatus, 'booking'), { bookingStatus: 'all' }]);
  if (f.paymentStatus !== 'all') chips.push(['Payment: ' + statusLabel(f.paymentStatus), { paymentStatus: 'all' }]);
  if (f.paymentMethod !== 'all') chips.push([METHOD_LABEL(f.paymentMethod), { paymentMethod: 'all' }]);
  if (f.paymentOption !== 'all') chips.push([OPTION_LABEL[f.paymentOption] || titleCase(f.paymentOption), { paymentOption: 'all' }]);
  if (f.source !== 'all') chips.push([SOURCE_LABEL[f.source] || f.source, { source: 'all' }]);

  const tiles: { label: string; value: number; money?: boolean; meta: string; on: boolean; click: () => void; tone: string }[] = [
    { label: 'Collected', value: summary?.collected || 0, money: true, meta: 'Show fully paid', on: f.paymentStatus === 'paid', click: () => toggle('paymentStatus', 'paid'), tone: 'v2-tile v2-sky' },
    { label: 'Outstanding', value: summary?.outstanding || 0, money: true, meta: 'Sort by highest due', on: f.sort === 'due_desc', click: () => toggle('sort', 'due_desc'), tone: 'v2-pane' },
    { label: 'Needs review', value: summary?.needsReview || 0, meta: summary?.needsReview ? 'Payments to check' : 'All caught up', on: f.quick === 'needs_review', click: () => toggle('quick', 'needs_review'), tone: 'v2-pane' },
    { label: 'Active bookings', value: summary?.activeBookings || 0, meta: `of ${num(summary?.totalBookings || 0)}, show upcoming`, on: f.quick === 'upcoming', click: () => toggle('quick', 'upcoming'), tone: 'v2-pane' },
    { label: 'Partner margin', value: partner.margin, money: true, meta: plural(partner.count, 'partner booking'), on: f.quick === 'referrals', click: () => toggle('quick', 'referrals'), tone: 'v2-pane' },
  ];
  const select = (k: keyof Filters, label: string, options: [string, string][]) => (
    <Field label={label}><select className="v2-input" value={f[k]} onChange={(e) => set({ [k]: e.target.value })}><option value="all">All</option>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
  );

  return (
    <>
      <PageHead title="Bookings" sub={bookings && <span>{plural(all.length, 'booking')}, {num(summary?.activeBookings || 0)} active</span>}>
        <button type="button" className="v2-btn icon" onClick={load} disabled={loading} aria-label="Refresh" title="Refresh"><RefreshCw size={16} className={loading ? 'v2-spin' : ''} /></button>
        <button type="button" className="v2-btn ink max-sm:flex-1" onClick={() => setMode('offline')}><Plus size={16} />Offline booking</button>
      </PageHead>
      {error && <LoadError message={error} retry={load} />}

      {!bookings ? !error && <Bones rows={9} h={58} /> : (
        <>
          <div className="v2-cq mb-4"><section aria-label="Booking figures" className="v2-kpis five">
            {tiles.map((t, i) => (
              <Land key={t.label} i={i} className={i === 4 ? 'max-sm:col-span-2' : ''}>
                <button type="button" aria-pressed={t.on} onClick={t.click} className={`${t.tone} grid h-full w-full content-start gap-1.5 !rounded-[22px] px-5 py-[18px] text-left max-sm:p-4`} style={t.on ? { outline: '2px solid var(--v-text)', outlineOffset: 2 } : undefined}>
                  <span className="v2-muted text-[13px] font-semibold">{t.label}</span>
                  <span className="v2-num"><Count value={t.value} format={t.money ? fmtMoney : num} /></span>
                  <span className="v2-faint truncate text-[12.5px]">{t.meta}</span>
                </button>
              </Land>
            ))}
          </section></div>

          <div className="mb-3 grid grid-cols-[minmax(0,1fr)] gap-3">
            <div className="v2-xscroll"><Segmented label="Booking status" value={f.quick as FilterKey} onChange={(quick) => set({ quick })} items={[
              { id: 'all', label: 'All', count: all.length }, { id: 'needs_review', label: 'Needs review', count: all.filter(needsReview).length }, { id: 'pending', label: 'Pending', count: count('pending') },
              { id: 'seat_locked', label: 'Seat locked', count: count('seat_locked') }, { id: 'confirmed', label: 'Confirmed', count: count('confirmed') }, { id: 'cancelled', label: 'Cancelled', count: count('cancelled') },
            ]} /></div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Departure">
                {([['today', 'Leaving today'], ['week', 'Next 7 days'], ['upcoming', 'Upcoming'], ['referrals', 'Partner']] as const).map(([k, l]) => <button key={k} type="button" className="v2-chip" aria-pressed={f.quick === k} onClick={() => toggle('quick', k)}>{l}</button>)}
              </div>
              <label className="v2-search ml-auto sm:max-w-[320px]"><span className="sr-only">Search bookings</span><Search size={16} /><input type="search" className="v2-input" placeholder="Name, phone, trip or ID" value={f.q} onChange={(e) => set({ q: e.target.value })} /></label>
              <select aria-label="Sort" className="v2-input v2-round !w-auto max-sm:flex-1" value={f.sort} onChange={(e) => set({ sort: e.target.value })}>{SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
              <button type="button" className="v2-btn" onClick={() => setMode('filters')}><SlidersHorizontal size={15} />Filters{panelCount ? ` (${panelCount})` : ''}</button>
            </div>
            {chips.length > 0 && <div className="flex flex-wrap items-center gap-1.5">{chips.map(([l, clear]) => <button key={l} type="button" className="v2-chip" aria-label={'Remove filter ' + l} onClick={() => set(clear)}>{l}<X size={13} /></button>)}<button type="button" className="v2-link ml-1" onClick={() => set(DEFAULTS)}>Clear all</button></div>}
          </div>

          <Land i={3} className="v2-pane overflow-hidden" label="Bookings">
            {!rows.length ? <div className="v2-empty"><b>No bookings here</b><span>{all.length ? 'Nothing matches these filters.' : 'New bookings will show up here.'}</span>{all.length > 0 && <button type="button" className="v2-link" onClick={() => set(DEFAULTS)}>Clear all filters</button>}</div> : (
              <>
                <div className="v2-scroll max-md:hidden">
                  <table className="v2-table">
                    <thead><tr><th scope="col">Customer</th><th scope="col">Trip</th><th scope="col">Leaves</th><th scope="col" className="r max-xl:hidden">People</th><th scope="col">Booking</th><th scope="col">Payment</th><th scope="col" className="r">Total</th><th scope="col" className="r">Due</th><th scope="col"><span className="sr-only">Action</span></th></tr></thead>
                    <tbody>{shown.map((b) => <Row key={b.id} b={b} open={() => open(b.id)} act={(m) => { open(b.id); setMode(m); }} />)}</tbody>
                  </table>
                </div>
                <ul className="v2-list px-4 md:hidden">
                  {shown.map((b) => {
                    const m = moneyOf(b), s = bookingStatus(b), p = paymentState(b), due = dueOn(b);
                    return (
                      <li key={b.id}><button type="button" className="flex w-full items-start gap-3 py-3.5 text-left" onClick={() => open(b.id)}>
                        <Avatar name={customerName(b)} size={38} />
                        <span className="min-w-0 flex-1"><b className="block truncate font-semibold">{customerName(b)}</b><span className="v2-faint block truncate text-[12.5px]">{b.trips?.title || 'Trip'} · {fmtDate(departureDate(b))}</span><span className="mt-2 flex flex-wrap gap-1.5"><Tag tone={toneOf(s)}>{statusLabel(s, 'booking')}</Tag><Tag tone={toneOf(p)}>{statusLabel(p)}</Tag></span></span>
                        <span className="text-right"><b className="block font-semibold">{fmtMoney(m.owed)}</b>{due > 0 && <span className="block text-[12.5px]" style={{ color: 'var(--v-warn)' }}>{fmtMoney(due)} due</span>}</span>
                      </button></li>
                    );
                  })}
                </ul>
                <Pager page={at} size={SIZE} total={rows.length} onPage={setPage} noun="bookings" />
              </>
            )}
          </Land>
        </>
      )}

      <BookingSheet booking={selected} onClose={() => open(null)} onReview={() => setMode('review')} onCash={() => setMode('cash')} onDelete={() => setMode('delete')} />
      {selected && mode === 'review' && <ReviewPayment booking={selected} onClose={() => setMode('')} onDone={done} />}
      {selected && mode === 'cash' && <RecordCash booking={selected} onClose={() => setMode('')} onDone={done} />}
      {selected && mode === 'delete' && <DeleteBooking booking={selected} onClose={() => setMode('')} onDone={done} />}
      <Sheet open={mode === 'offline'} dialog width={920} title="Add offline booking" sub="Trip, batch, passengers, add-ons and the amount collected" onClose={() => setMode('')}>
        <OfflineBookingForm onCreated={() => done('Offline booking added.')} />
      </Sheet>
      <Sheet open={mode === 'filters'} title="Filters" onClose={() => setMode('')} footer={<><button type="button" className="v2-btn" disabled={!panelCount} onClick={() => set(Object.fromEntries(PANEL.map((k) => [k, DEFAULTS[k]])))}>Reset</button><button type="button" className="v2-btn ink" onClick={() => setMode('')}>Show {plural(rows.length, 'booking')}</button></>}>
        {select('trip', 'Trip', trips)}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Leaves from"><input type="date" className="v2-input" value={f.from} max={f.to || undefined} onChange={(e) => set({ from: e.target.value })} /></Field>
          <Field label="Leaves by"><input type="date" className="v2-input" value={f.to} min={f.from || undefined} onChange={(e) => set({ to: e.target.value })} /></Field>
        </div>
        {select('bookingStatus', 'Booking status', bookingStatuses.map((s) => [s, statusLabel(s, 'booking')]))}
        {select('paymentStatus', 'Payment status', paymentStates.map((s) => [s, statusLabel(s)]))}
        {select('paymentMethod', 'Paid by', paymentMethods.map((m) => [m, METHOD_LABEL(m)]))}
        {select('paymentOption', 'Payment option', Object.entries(OPTION_LABEL))}
        {select('source', 'Source', Object.entries(SOURCE_LABEL))}
      </Sheet>
    </>
  );
}

function Row({ b, open, act }: { b: Booking; open: () => void; act: (mode: 'review' | 'cash') => void }) {
  const m = moneyOf(b), s = bookingStatus(b), p = paymentState(b), name = customerName(b), due = dueOn(b);
  const next: 'review' | 'cash' | null = hasPendingTransaction(b) ? 'review' : isCashPending(b) ? 'cash' : null;
  const cell = (children: ReactNode, sub?: ReactNode) => <>{children}{sub && <small className="v2-faint block max-w-[220px] truncate text-[12px]">{sub}</small>}</>;
  return (
    <tr tabIndex={0} aria-label={`${name}, ${statusLabel(s, 'booking')}`} onClick={open} onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(); } }}>
      <td><span className="flex items-center gap-2.5"><Avatar name={name} size={34} /><span className="min-w-0">{cell(<b className="block max-w-[200px] truncate font-semibold">{name}</b>, customerContact(b))}</span></span></td>
      <td>{cell(<span className="block max-w-[220px] truncate">{b.trips?.title || b.trips?.destination || 'Trip'}</span>, isReferralBooking(b) ? 'Partner booking' : null)}</td>
      <td className="v2-muted">{fmtDate(departureDate(b))}</td>
      <td className="r max-xl:hidden">{num(Number(b.number_of_participants) || 1)}</td>
      <td><Tag tone={toneOf(s)}>{statusLabel(s, 'booking')}</Tag></td>
      <td><Tag tone={toneOf(p)}>{statusLabel(p)}</Tag></td>
      <td className="r font-semibold">{fmtMoney(m.owed)}</td>
      <td className="r" style={due > 0 ? { color: 'var(--v-warn)', fontWeight: 600 } : undefined}>{due > 0 ? fmtMoney(due) : <span className="v2-faint">–</span>}</td>
      <td className="r">{next && <button type="button" className="v2-btn ink sm" onClick={(e) => { e.stopPropagation(); act(next); }}>{next === 'review' ? 'Review' : 'Record cash'}</button>}</td>
    </tr>
  );
}
