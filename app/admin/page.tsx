'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  RefreshCw, AlertCircle, Wallet, Ticket, UsersRound, UserPlus,
} from 'lucide-react';
import { Skeleton, Sparkline, Delta, timeAgo, inr, inrShort } from '@/components/admin/dashboard/utils';
import ActionInbox, { type InboxData } from '@/components/admin/dashboard/ActionInbox';
import DeparturesBoard, { type Departure } from '@/components/admin/dashboard/DeparturesBoard';
import LiveActivity from '@/components/admin/dashboard/LiveActivity';
import { RevenueCard, MoneyHealth, BookingFunnel, TopTrips, PaymentDonut, AudienceCard, BookingHeatmap } from '@/components/admin/dashboard/Insights';
import { useAdminLive } from '@/components/admin/live/AdminLiveProvider';
import styles from './dashboard-page.module.css';

type RangePreset = '1d' | '1w' | '1m' | '3m' | 'custom';
const RANGE_LABELS: Record<RangePreset, string> = { '1d': 'Today', '1w': '7d', '1m': '30d', '3m': '90d', custom: 'Custom' };
const RANGE_LONG: Record<RangePreset, string> = { '1d': 'today', '1w': 'last 7 days', '1m': 'last 30 days', '3m': 'last 90 days', custom: 'selected range' };
const RANGE_KEY = 'gk_admin_dash_range';
const AUTO_REFRESH_MS = 60_000;

export default function AdminDashboard() {
  const [loading, setLoading] = useState(true);
  const [d, setD] = useState<any>(null);
  const [loadError, setLoadError] = useState('');
  const [range, setRange] = useState<RangePreset>('1m');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const { toast, openReview, dataVersion } = useAdminLive();
  const [, setTick] = useState(0); // re-render "updated Xs ago"
  const reqId = useRef(0);

  // Remember the chosen range per browser.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(RANGE_KEY) as RangePreset | null;
      if (saved && saved !== 'custom' && saved in RANGE_LABELS) setRange(saved);
    } catch { /* storage blocked */ }
  }, []);

  const pickRange = (r: RangePreset) => {
    setRange(r);
    try { if (r !== 'custom') localStorage.setItem(RANGE_KEY, r); } catch { /* ignore */ }
  };

  const resolveRange = useCallback((): { from: string; to: string } => {
    const now = new Date();
    const start = new Date(); start.setHours(0, 0, 0, 0);
    // Parse the picked dates as LOCAL days ("YYYY-MM-DD" alone parses as UTC, which
    // shifted the custom range by 5½ hours in India).
    if (range === 'custom' && customFrom && customTo) return { from: new Date(`${customFrom}T00:00:00`).toISOString(), to: new Date(`${customTo}T23:59:59.999`).toISOString() };
    if (range === '1w') start.setDate(start.getDate() - 6);
    else if (range === '1m') start.setDate(start.getDate() - 29);
    else if (range === '3m') start.setDate(start.getDate() - 89);
    else if (range !== '1d') start.setDate(start.getDate() - 29);
    return { from: start.toISOString(), to: now.toISOString() };
  }, [range, customFrom, customTo]);

  const load = useCallback(async (silent = false) => {
    if (range === 'custom' && !(customFrom && customTo)) return;
    const id = ++reqId.current;
    if (!silent) setLoading(true);
    try {
      // Aggregates run server-side (service role) so RLS doesn't scope them to
      // the admin's own rows.
      const { from, to } = resolveRange();
      const res = await fetch(`/api/admin/dashboard?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to load dashboard');
      const json = await res.json();
      if (id === reqId.current) { setD(json); setLoadError(''); }
    } catch (error: any) {
      console.error('Error fetching dashboard:', error);
      if (id === reqId.current) setLoadError(error.message || 'Failed to load dashboard');
    }
    if (id === reqId.current) setLoading(false);
  }, [range, customFrom, customTo, resolveRange]);

  useEffect(() => { load(); }, [load]);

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

  const remind = useCallback(async (bookingIds: string[], label: string) => {
    try {
      const res = await fetch('/api/admin/dashboard/remind', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookingIds }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not send reminders');
      if (json.sent > 0 && json.failed === 0) toast(`WhatsApp reminder sent to ${label}`);
      else if (json.sent > 0) toast(`Sent ${json.sent}, ${json.failed} failed (${json.results.find((r: any) => !r.ok)?.reason || 'error'})`, 'error');
      else throw new Error(json.results?.[0]?.reason || 'Nothing was sent');
    } catch (e: any) {
      toast(e.message || 'Could not send reminders', 'error');
      throw e;
    }
  }, [toast]);

  /* ───────────── First load: skeleton in the final layout's shape ───────────── */
  if (!d) {
    return (
      <div className="space-y-3 sm:space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"><Skeleton className="h-11 w-64" /><Skeleton className="h-9 w-full lg:w-80" /></div>
        {loadError ? (
          <div className="flex items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <AlertCircle className="h-4 w-4 shrink-0" /> <span className="min-w-0 flex-1">{loadError}</span>
            <button onClick={() => load()} className="h-8 rounded-lg bg-white px-3 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">Retry</button>
          </div>
        ) : null}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[104px] rounded-2xl" />)}</div>
        <Skeleton className="h-28 w-full rounded-2xl" />
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          <div className="min-w-0 space-y-3 lg:col-span-8"><Skeleton className="h-[300px] rounded-2xl" /><Skeleton className="h-40 rounded-2xl" /></div>
          <div className="min-w-0 space-y-3 lg:col-span-4"><Skeleton className="h-48 rounded-2xl" /><Skeleton className="h-[244px] rounded-2xl" /></div>
        </div>
      </div>
    );
  }

  const period = d.period || {};
  const prev = d.prev || {};
  const series: any[] = d.series || [];
  const inbox: InboxData = d.inbox || { approvals: [], cashPending: [], dueSoon: [], lowFill: [] };
  const departures: Departure[] = d.departures || [];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const todayLabel = new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  const needs = inbox.approvals.length + inbox.cashPending.length + inbox.dueSoon.length;
  const rangeLong = RANGE_LONG[range];
  // Stagger cards in on first paint only, not on every refresh.
  const rise = (i: number, cls = '') => ({ className: `${cls} ${styles.rise}`, style: { animationDelay: `${Math.min(i, 8) * 45}ms` } });

  const kpis = [
    { label: 'Revenue', icon: Wallet, tone: 'bg-emerald-50 text-emerald-600', color: '#10B981', value: inrShort(period.collected || 0), title: inr(period.collected || 0), cur: period.collected || 0, prev: prev.collected || 0, spark: series.map((s) => s.collected || 0) },
    { label: 'Bookings', icon: Ticket, tone: 'bg-violet-50 text-violet-600', color: '#8B5CF6', value: (period.bookings || 0).toLocaleString('en-IN'), cur: period.bookings || 0, prev: prev.bookings || 0, spark: series.map((s) => s.bookings || 0) },
    { label: 'Travellers', icon: UsersRound, tone: 'bg-sky-50 text-sky-600', color: '#0EA5E9', value: (period.travellers || 0).toLocaleString('en-IN'), cur: period.travellers || 0, prev: prev.travellers || 0, spark: [] as number[] },
    { label: 'New sign-ups', icon: UserPlus, tone: 'bg-amber-50 text-amber-600', color: '#F59E0B', value: (period.newUsers || 0).toLocaleString('en-IN'), cur: period.newUsers || 0, prev: prev.newUsers || 0, spark: series.map((s) => s.users || 0) },
  ];

  return (
    <div className={`space-y-3 tabular-nums transition-opacity duration-300 sm:space-y-4 ${loading ? 'opacity-70' : ''}`}>
      {/* ── Header: greeting + status line │ range + primary action ── */}
      <header className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">{todayLabel}</p>
            <h1 className="mt-0.5 truncate text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              {greeting}{d.adminName ? `, ${d.adminName}` : ''}
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
              {needs > 0
                ? <span className="inline-flex items-center gap-1.5 font-medium text-amber-700"><span className="h-1.5 w-1.5 rounded-full bg-amber-500" />{needs} item{needs > 1 ? 's' : ''} need{needs === 1 ? 's' : ''} you</span>
                : <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />Nothing waiting on you</span>}
              <span className="text-slate-300">•</span>
              <span>{loading ? 'Updating…' : `Updated ${timeAgo(d.generatedAt)}`}</span>
            </p>
          </div>
          <button
            onClick={() => load()}
            aria-label="Refresh now"
            title="Refresh now"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:border-slate-300 hover:text-slate-800 active:scale-95 lg:hidden"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center lg:justify-end">
          <div className="grid grid-cols-5 rounded-xl border border-slate-200 bg-slate-100/70 p-1 sm:inline-grid" role="tablist" aria-label="Date range">
            {(['1d', '1w', '1m', '3m', 'custom'] as RangePreset[]).map((r) => (
              <button
                key={r}
                role="tab"
                aria-selected={range === r}
                onClick={() => pickRange(r)}
                className={`h-8 rounded-lg px-3 text-xs font-semibold transition-all duration-200 ${range === r ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/80' : 'text-slate-500 hover:text-slate-800'}`}
              >
                {RANGE_LABELS[r]}
              </button>
            ))}
          </div>
          {range === 'custom' && (
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 sm:flex">
              <input type="date" value={customFrom} max={customTo || undefined} onChange={(e) => setCustomFrom(e.target.value)} className="h-10 min-w-0 rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-900 sm:h-9" aria-label="From" />
              <span className="text-xs text-slate-400">–</span>
              <input type="date" value={customTo} min={customFrom || undefined} onChange={(e) => setCustomTo(e.target.value)} className="h-10 min-w-0 rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-900 sm:h-9" aria-label="To" />
            </div>
          )}
          <button
            onClick={() => load()}
            className="hidden h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 shadow-sm transition hover:border-slate-300 hover:text-slate-900 active:scale-[0.98] lg:inline-flex"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </header>

      {/* ── KPI tiles ── */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map((k, i) => (
          <div key={k.label} {...rise(i)}>
            <KpiTile {...k} />
          </div>
        ))}
      </div>

      {/* ── Action inbox ── */}
      <div {...rise(4)}>
        <ActionInbox inbox={inbox} unresolvedErrors={d.unresolvedErrors || 0} onReview={openReview} onRemind={remind} />
      </div>

      {/* ── Row 1: revenue curve │ money health + live feed (fills to the left column's height) ── */}
      <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-12">
        <div {...rise(5, "min-w-0 space-y-3 sm:space-y-4 lg:col-span-8")}>
          <RevenueCard
            collected={period.collected || 0}
            prevCollected={prev.collected || 0}
            series={series}
            prevSeries={d.prevSeries || []}
            avgBookingValue={d.avgBookingValue || 0}
            rangeLabel={rangeLong}
          />
          <DeparturesBoard departures={departures} onRemind={remind} />
        </div>
        <aside {...rise(6, "flex min-w-0 flex-col gap-3 sm:gap-4 lg:col-span-4")}>
          <MoneyHealth
            collected={d.collected || 0}
            outstanding={d.outstanding || 0}
            outstandingBookings={d.outstandingBookings || 0}
            partnerCommission={d.partnerCommission || 0}
            partnersOweYou={d.partnersOweYou || 0}
            youOwePartners={d.youOwePartners || 0}
          />
          <div className="relative flex-1 lg:min-h-[320px]">
            <LiveActivity className="lg:absolute lg:inset-0" />
          </div>
        </aside>
      </div>

      {/* ── Row 2: three different lenses on sales ── */}
      <div {...rise(7, "grid grid-cols-1 items-stretch gap-3 sm:gap-4 md:grid-cols-2 xl:grid-cols-3")}>
        <BookingFunnel
          pipeline={d.pipeline || { pending: 0, seatLocked: 0, confirmed: 0, completed: 0, referred: 0, cancelled: 0, total: 0 }}
          travellers={period.travellers || 0}
          bookings={period.bookings || 0}
          prevBookings={prev.bookings || 0}
        />
        <TopTrips trips={d.topTrips || []} />
        <div className="md:col-span-2 xl:col-span-1"><PaymentDonut mix={d.paymentMix || []} /></div>
      </div>

      {/* ── Row 3: people ── */}
      <div {...rise(8, "grid grid-cols-1 items-stretch gap-3 sm:gap-4 lg:grid-cols-12")}>
        <div className="flex min-w-0 lg:col-span-5">
          <AudienceCard
            newUsers={period.newUsers || 0}
            prevNewUsers={prev.newUsers || 0}
            totalUsers={d.totalUsers || 0}
            verifiedUsers={d.verifiedUsers || 0}
            series={series}
          />
        </div>
        <div className="flex min-w-0 lg:col-span-7">
          <BookingHeatmap heat={d.bookingHeat || []} />
        </div>
      </div>

      <p className="px-4 pb-2 pt-1 text-center text-[11px] leading-relaxed text-slate-400">Figures cover {rangeLong} and compare with the period just before it. Money health and dues are all-time.</p>
    </div>
  );
}

function KpiTile({ label, icon: Icon, tone, color, value, title, cur, prev, spark }: {
  label: string; icon: React.ComponentType<{ className?: string }>; tone: string; color: string;
  value: string; title?: string; cur: number; prev: number; spark: number[];
}) {
  return (
    <div className="group relative h-full overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:-translate-y-0.5 hover:shadow-md sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-[11px] font-medium text-slate-500 sm:text-xs">{label}</p>
        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${tone}`}><Icon className="h-3.5 w-3.5" /></span>
      </div>
      <p className="mt-1 truncate text-[22px] font-bold leading-tight tracking-tight text-slate-900 sm:text-2xl" title={title}>{value}</p>
      <div className="mt-0.5 h-[18px] truncate leading-[18px]"><Delta cur={cur} prev={prev} /></div>
      <div className="-mx-3.5 -mb-3.5 mt-2 sm:-mx-4 sm:-mb-4">
        <Sparkline values={spark} color={color} height={30} />
      </div>
    </div>
  );
}
