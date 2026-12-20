'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  MapPin, Search, ChevronDown, Tag,
  Check, RefreshCw, AlertCircle, Wallet, Ticket, UsersRound, UserPlus,
} from 'lucide-react';
import { MosaicReveal } from '@/components/admin/MosaicReveal';
import { RollingFigure } from '@/components/admin/dashboard/Motion';
import { DashboardSkeleton } from '@/components/admin/PageSkeletons';
import { Sparkline, Delta, timeAgo, inr, inrShort } from '@/components/admin/dashboard/utils';
import ActionInbox, { type InboxData } from '@/components/admin/dashboard/ActionInbox';
import DeparturesBoard, { type Departure } from '@/components/admin/dashboard/DeparturesBoard';
import LiveActivity from '@/components/admin/dashboard/LiveActivity';
import { RevenueCard, MoneyHealth, BookingFunnel, TopTrips, PaymentMethods, AudienceCard, BookingHeatmap } from '@/components/admin/dashboard/Insights';
import { useAdminLive } from '@/components/admin/live/AdminLiveProvider';
import styles from './dashboard-page.module.css';

type RangePreset = '1d' | '1w' | '1m' | '3m' | 'custom';
const RANGE_LABELS: Record<RangePreset, string> = { '1d': 'Today', '1w': '7d', '1m': '30d', '3m': '90d', custom: 'Custom' };
const RANGE_LONG: Record<RangePreset, string> = { '1d': 'today', '1w': 'last 7 days', '1m': 'last 30 days', '3m': 'last 90 days', custom: 'selected range' };
const ranges = Object.keys(RANGE_LABELS) as RangePreset[];
const RANGE_KEY = 'gk_admin_dash_range';
const AUTO_REFRESH_MS = 60_000;

function QuickActions() {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  return (
    <div ref={root} role="group" aria-label="Quick actions" className={styles.quick}
      data-open={open}
      onPointerEnter={e => { if (e.pointerType === 'mouse') setOpen(true); }}
      onPointerLeave={e => { if (e.pointerType === 'mouse' && !root.current?.querySelector(':focus-visible')) setOpen(false); }}
      onFocus={e => { if (e.target.matches(':focus-visible')) setOpen(true); }}
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
      onKeyDown={e => { if (e.key === 'Escape') { toggle.current?.focus(); setOpen(false); } }}>
      <Link href="/admin/trips/create" title="New trip" aria-label="New trip"><MapPin size={16} /></Link>
      <button title="Find booking" aria-label="Find booking" onClick={() => {
        setOpen(false);
        window.dispatchEvent(new CustomEvent('admin:open-search'));
      }}><Search size={16} /></button>
      <button ref={toggle} aria-expanded={open} aria-label="More quick actions" onClick={() => setOpen(!open)}>
        <ChevronDown size={13} />
      </button>
      <div className={styles.quickMenu} aria-hidden={!open}>
        <div className="rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
          <Link href="/admin/bookings"><Ticket size={15} />Bookings</Link>
          <Link href="/admin/coupons?new=1"><Tag size={15} />New coupon</Link>
        </div>
      </div>
    </div>
  );
}

export default function AdminDashboard() {
  const [loading, setLoading] = useState(true);
  const [d, setD] = useState<any>(null);
  const [refreshed, setRefreshed] = useState(false);
  useEffect(() => {
    if (!refreshed) return;
    const timer = window.setTimeout(() => setRefreshed(false), 1800);
    return () => window.clearTimeout(timer);
  }, [refreshed]);
  const [loadError, setLoadError] = useState('');
  const [range, setRange] = useState<RangePreset>('1m');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const { toast, openReview, dataVersion } = useAdminLive();
  const [, setTick] = useState(0); // re-render "updated Xs ago"
  const request = useRef<AbortController | null>(null);
  const [shownPeriod, setShownPeriod] = useState('');
  const incomplete = range === 'custom' && !(customFrom && customTo && customFrom <= customTo);
  const selectedPeriod = range === 'custom' ? customFrom + ' – ' + customTo : RANGE_LONG[range];

  // Remember the chosen range per browser.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(RANGE_KEY) as RangePreset | null;
      if (saved && saved !== 'custom' && ranges.includes(saved)) setRange(saved);
    } catch { /* storage blocked */ }
  }, []);

  const pickRange = (r: RangePreset) => {
    setRange(r);
    try { if (r !== 'custom') localStorage.setItem(RANGE_KEY, r); } catch { /* ignore */ }
  };

  const resolveRange = useCallback((): { from: string; to: string } => {
    // Match the server's IST calendar and compare complete, equal calendar windows.
    const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
    const days = range === '1d' ? 1 : range === '1w' ? 7 : range === '3m' ? 90 : 30;
    const first = range === 'custom' ? customFrom : new Date(Date.parse(today) - (days - 1) * 86400000).toISOString().slice(0, 10);
    const last = range === 'custom' ? customTo : today;
    return { from: new Date(first + 'T00:00:00+05:30').toISOString(), to: new Date(last + 'T23:59:59.999+05:30').toISOString() };
  }, [range, customFrom, customTo]);

  const load = useCallback(async (silent = false, manual = false) => {
    if (silent && request.current) return;
    request.current?.abort();
    if (!silent) setRefreshed(false);
    if (incomplete) {
      request.current = null;
      setLoading(false);
      setLoadError('');
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    const timeout = window.setTimeout(() => controller.abort('timeout'), 30000);
    if (!silent) {
      setLoading(true);
      setLoadError('');
    }
    try {
      // Aggregates run server-side (service role) so RLS doesn't scope them to
      // the admin's own rows.
      const { from, to } = resolveRange();
      const res = await fetch(`/api/admin/dashboard?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`, { cache: 'no-store', signal: controller.signal });
      if (!res.ok) throw new Error('Failed to load dashboard');
      const json = await res.json();
      if (!controller.signal.aborted) {
        setD(json);
        if (manual) setRefreshed(true);
        setShownPeriod(selectedPeriod);
        setLoadError('');
      }
    } catch {
      if (controller.signal.reason === 'timeout') setLoadError('The dashboard took too long to respond.');
      else if (!controller.signal.aborted) setLoadError('Could not update dashboard figures.');
      if (request.current === controller) setRefreshed(false);
    } finally {
      window.clearTimeout(timeout);
      if (request.current === controller) {
        request.current = null;
        setLoading(false);
      }
    }
  }, [incomplete, selectedPeriod, resolveRange]);

  useEffect(() => {
    load();
    return () => request.current?.abort();
  }, [load]);

  // New activity or an action elsewhere (review popup, quick add) → quiet refresh.
  const firstVersion = useRef(dataVersion);
  useEffect(() => {
    if (dataVersion !== firstVersion.current) load(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataVersion]);

  // Keep it live: quiet refresh every minute and when the tab regains focus.
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(true); }, AUTO_REFRESH_MS);
    const onVis = () => document.visibilityState === 'visible' && load(true);
    document.addEventListener('visibilitychange', onVis);
    const tick = setInterval(() => setTick((x) => x + 1), 15_000);
    return () => { clearInterval(t); clearInterval(tick); document.removeEventListener('visibilitychange', onVis); };
  }, [load]);

  // The audit log covers registered users. Also remember sends for guest bookings while mounted.
  const [localReminders, setReminded] = useState<Record<string, string>>({});
  const lastReminder: Record<string, string> = { ...d?.lastReminder };
  for (const [id, at] of Object.entries(localReminders)) {
    if (!lastReminder[id] || Date.parse(lastReminder[id]) < Date.parse(at)) lastReminder[id] = at;
  }
  const reminded = Object.fromEntries(Object.entries(lastReminder).filter(([, at]) => Date.now() - Date.parse(at) < 10 * 60000));
  const sending = useRef(false);
  const remind = async (bookingIds: string[], label: string) => {
    if (sending.current) return [];
    bookingIds = Array.from(new Set(bookingIds)).filter(id => !reminded[id]);
    if (bookingIds.length > 100) { toast('Send up to 100 reminders at once.', 'error'); return []; }
    if (!bookingIds.length || !window.confirm('Send WhatsApp balance reminders for ' + bookingIds.length + ' booking(s)?\n' + label)) return [];
    sending.current = true;
    try {
      const res = await fetch('/api/admin/dashboard/remind', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookingIds }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not send reminders');
      const sent = (json.results as { bookingId: string; ok: boolean }[]).filter(r => r.ok).map(r => r.bookingId);
      if (sent.length === bookingIds.length) toast(`WhatsApp reminder sent to ${label}`);
      else if (json.sent > 0) toast(`Sent ${json.sent}, ${bookingIds.length - sent.length} failed (${json.results.find((r: any) => !r.ok)?.reason || 'error'})`, 'error');
      else throw new Error(json.results?.[0]?.reason || 'Nothing was sent');
      const time = new Date().toISOString();
      setReminded(old => ({ ...old, ...Object.fromEntries(sent.map(id => [id, time])) }));
      return sent;
    } catch (e: any) {
      toast(e.message || 'Could not send reminders', 'error');
      throw e;
    } finally { sending.current = false; }
  };

  if (!d && loadError) {
    return (
      <div role="alert" className="flex items-center gap-3 rounded-2xl bg-rose-50 p-4 text-sm text-rose-800">
        <AlertCircle className="h-4 w-4" />{loadError}
        <button onClick={() => load()} className="rounded-lg bg-white px-3 py-2 font-semibold">Retry</button>
      </div>
    );
  }

  const period = d?.period || {};
  const prev = d?.prev || {};
  const series: any[] = d?.series || [];
  const inbox: InboxData = d?.inbox || { approvals: [], cashPending: [], dueSoon: [], lowFill: [] };
  const departures: Departure[] = d?.departures || [];
  const hour = new Date(Date.now() + 330 * 60000).getUTCHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const todayLabel = new Date().toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short' });
  const needs = inbox.approvals.length + inbox.cashPending.length + inbox.dueSoon.length + inbox.lowFill.length + (d?.unresolvedErrors ? 1 : 0);
  const dayIST = (iso: string) => new Date(Date.parse(iso) + 330 * 60000).toISOString().slice(0, 10);
  const bookingHref = d ? '/admin/bookings?createdFrom=' + dayIST(period.from) + '&createdTo=' + dayIST(period.to) : '/admin/bookings';
  const rangeLong = shownPeriod;

  const refreshButton = (
    <button type="button" disabled={loading || incomplete} onClick={() => load(false, true)}
      className={styles.refresh} data-state={loading ? 'busy' : refreshed ? 'done' : loadError ? 'error' : 'idle'}
      aria-label="Refresh dashboard" title={refreshed ? 'Dashboard updated' : 'Refresh dashboard'}>
      {refreshed ? <Check size={16} strokeWidth={2.5} /> : <RefreshCw size={15} />}
    </button>
  );
  const kpis = [
    { label: 'Collected', href: '/admin/payments', icon: Wallet, tone: 'bg-emerald-50 text-emerald-600', color: '#10B981', title: inr(period.collected || 0), cur: period.collected || 0, prev: prev.collected || 0, spark: series.map((s) => s.collected || 0) },
    { label: 'Bookings', href: bookingHref, icon: Ticket, tone: 'bg-violet-50 text-violet-600', color: '#8B5CF6', cur: period.bookings || 0, prev: prev.bookings || 0, spark: series.map((s) => s.bookings || 0) },
    { label: 'Travellers', href: d ? bookingHref + '&seated=1' : bookingHref, icon: UsersRound, tone: 'bg-sky-50 text-sky-600', color: '#0EA5E9', cur: period.travellers || 0, prev: prev.travellers || 0, spark: series.map((s) => s.travellers || 0) },
    { label: 'New sign-ups', href: '/admin/users', icon: UserPlus, tone: 'bg-amber-50 text-amber-600', color: '#F59E0B', cur: period.newUsers || 0, prev: prev.newUsers || 0, spark: series.map((s) => s.users || 0) },
  ];

  return (
    <div className={`space-y-3 tabular-nums sm:space-y-4 ${styles.dashboard}`}>
      {/* ── Header: greeting + status line │ range + primary action ── */}
      <header className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start justify-between gap-3 lg:max-w-[46%]">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">{todayLabel}</p>
            <h1 className="mt-0.5 truncate text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              {greeting}{d?.adminName ? `, ${d?.adminName}` : ''}
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
              {!d ? null : needs > 0
                ? <span className="inline-flex items-center gap-1.5 font-medium text-amber-700"><span className="h-1.5 w-1.5 rounded-full bg-amber-500" />{needs} item{needs > 1 ? 's' : ''} need{needs === 1 ? 's' : ''} you</span>
                : <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />Nothing waiting on you</span>}
              {d && <span className="text-slate-300">•</span>}
              <span role="status" className={refreshed ? styles.success : undefined}>{refreshed ? 'Dashboard updated' : incomplete ? 'Choose a valid date range' : loading ? 'Updating figures…' : loadError ? 'Update failed' : `Updated ${timeAgo(d?.generatedAt)}`}</span>
            </p>
          </div>
          <div className="flex shrink-0 gap-1 lg:hidden"><QuickActions />{refreshButton}</div>
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-2 lg:justify-end lg:pt-3">
          <div className="relative grid w-full grid-cols-5 rounded-xl border border-slate-200 bg-slate-100/70 p-1 sm:w-auto sm:inline-grid" role="group" aria-label="Date range">
            <span aria-hidden className={styles.pill} style={{ transform: 'translateX(' + ranges.indexOf(range) * 100 + '%)' }} />
            {ranges.map((r) => (
              <button
                key={r}
                aria-pressed={range === r}
                onClick={() => pickRange(r)}
                className={`relative h-8 rounded-lg px-0.5 lg:h-7 text-xs font-semibold transition-colors duration-200 sm:px-3 ${range === r ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'}`}
              >
                {RANGE_LABELS[r]}
              </button>
            ))}
          </div>
          {range === 'custom' && (
            <div className={styles.dates + " order-last grid w-full grid-cols-[1fr_auto_1fr] items-center gap-1.5 sm:flex sm:justify-end"}>
              <input type="date" value={customFrom} max={customTo || undefined} onChange={(e) => setCustomFrom(e.target.value)} className="h-10 min-w-0 rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-900 sm:h-9" aria-label="From" />
              <span className="text-xs text-slate-400">–</span>
              <input type="date" value={customTo} min={customFrom || undefined} onChange={(e) => setCustomTo(e.target.value)} className="h-10 min-w-0 rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-900 sm:h-9" aria-label="To" />
            </div>
          )}
          <div className="hidden gap-2 lg:flex"><QuickActions />{refreshButton}</div>
        </div>
      </header>

      {(loadError || incomplete) && (
        <p role="alert" className="rounded-xl bg-amber-50 px-4 py-2 text-sm text-amber-900">
          {loadError || 'Select both dates in order.'} {d && `Showing figures for ${shownPeriod}.`}
          {loadError && <button className="ml-2 font-semibold underline" onClick={() => load()}>Retry</button>}
        </p>
      )}

      {d?.limited && <p role="alert" className="rounded-xl bg-amber-50 px-4 py-2 text-xs text-amber-700">Some data reached a reporting limit. Totals or charts may be incomplete.</p>}
      {/* ── KPI tiles ── */}
      <div aria-busy={loading} className="grid grid-cols-2 gap-3 lg:grid-cols-4 dashboard-kpis">
        {kpis.map((k, i) => (
          <Link key={k.label} href={k.href} className="block min-w-0 rounded-2xl" style={{ animationDelay: i * 45 + 'ms' }}
            title={d ? k.label + ' · ' + dayIST(prev.from) + ' to ' + dayIST(prev.to) + ' IST · ' + (i === 0 ? inr(k.prev) : formatCount(k.prev)) : k.label}>
            <KpiTile initial={!d} pending={loading && selectedPeriod !== shownPeriod} {...k} />
          </Link>
        ))}
      </div>

      {/* ── Action inbox ── */}
      {!d ? <DashboardSkeleton dataOnly /> : <>
      <div>
        <ActionInbox lastReminder={lastReminder} reminded={reminded} inbox={inbox} unresolvedErrors={d.unresolvedErrors || 0} onReview={openReview} onRemind={remind} />
      </div>

      {/* Operations first, then period analytics. */}
      <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-12">
        <div className="min-w-0 space-y-3 sm:space-y-4 lg:col-span-8">
          <DeparturesBoard departures={departures} reminded={reminded} onRemind={remind} />
          <RevenueCard dayCount={d.dayCount} bucketDays={d.bucketDays} pending={loading && selectedPeriod !== shownPeriod}
            collected={period.collected || 0}
            series={series}
            prevSeries={d.prevSeries || []}
            avgBookingValue={d.avgBookingValue || 0}
            rangeLabel={rangeLong}
          />

        </div>
        <aside className="flex min-w-0 flex-col gap-3 sm:gap-4 lg:col-span-4">
          <MoneyHealth refunded={d.refunded} pendingBalance={d.pendingBalance}
            collected={d.collected || 0}
            outstanding={d.outstanding || 0}
            outstandingBookings={d.outstandingBookings || 0}
            partnerCommission={d.partnerCommission || 0}
            partnersOweYou={d.partnersOweYou || 0}
            youOwePartners={d.youOwePartners || 0}
          />
          <LiveActivity />
        </aside>
      </div>

      <div className="grid grid-cols-12 items-start gap-3 sm:gap-4">
        <div className="col-span-12 min-w-0 space-y-4 md:col-span-6 xl:col-span-4">
          <BookingFunnel pipeline={d.pipeline} />
          <PaymentMethods mix={d.paymentMix || []} />
        </div>
        <div className="col-span-12 min-w-0 space-y-4 md:col-span-6 xl:col-span-4">
          <TopTrips trips={d.topTrips || []} />
          <AudienceCard totalUsers={d.totalUsers} verifiedUsers={d.verifiedUsers} series={series} />
        </div>
        <div className="col-span-12 min-w-0 space-y-4 xl:col-span-4">
          <BookingHeatmap heat={d.bookingHeat || []} />
        </div>
      </div>

      <p className="px-4 pb-2 pt-1 text-center text-[11px] leading-relaxed text-slate-400">Figures cover {rangeLong} and compare with the period just before it. Dates use IST. Collections exclude partner bookings and deduct refunds on the original payment date.</p>
      </>}
    </div>
  );
}

const formatCount = (n: number) => n.toLocaleString('en-IN');

function KpiTile({ initial, pending, label, icon: Icon, tone, color, title, cur, prev, spark }: {
  initial: boolean; pending: boolean; label: string; icon: React.ComponentType<{ className?: string }>; tone: string; color: string;
  title?: string; cur: number; prev: number; spark: number[];
}) {
  return (
    <div style={{ '--accent': color } as React.CSSProperties} className={`${styles.tile} group relative h-full overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:shadow-sm sm:p-4`}>
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-[11px] font-medium text-slate-500 sm:text-xs">{label}</p>
        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${tone}`}><Icon className="h-3.5 w-3.5" /></span>
      </div>
      {initial ? <div className="mt-1 space-y-2">
        <div className="sk sk-soft h-7 w-2/3 sm:h-8" />
        <div className="sk sk-soft h-3 w-2/5" />
        <div className="sk sk-soft -mb-3.5 h-[30px] sm:-mb-4" />
      </div> : <div className="relative">
      <MosaicReveal />
      <p className="mt-1 truncate text-[22px] font-bold leading-tight tracking-tight text-slate-900 sm:text-2xl" title={title}><RollingFigure amount={cur} pending={pending} format={title ? inrShort : formatCount} /></p>
      <div className="mt-0.5 h-[18px] truncate leading-[18px]"><Delta cur={cur} prev={prev} /></div>
      <div className="-mx-3.5 -mb-3.5 mt-2 sm:-mx-4 sm:-mb-4">
        <Sparkline values={spark} color={color} height={30} />
      </div>
      </div>}
    </div>
  );
}
