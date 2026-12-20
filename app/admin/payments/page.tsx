'use client';

import { AdminPageReveal } from '@/components/admin/AdminPageReveal';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Bone } from '@/components/ui/Skeleton';
import SettlementsPanel from '@/components/admin/payments/SettlementsPanel';
import PaymentLinksPanel from '@/components/admin/payments/PaymentLinksPanel';
import { RefundsPanel, DisputesPanel } from '@/components/admin/payments/RazorpayListPanel';
import {
  ui, Badge, CardTitle, CardState, Segmented, StatCard, SearchBox, FilterToggle, ResultBar, type Tone,
} from '@/components/admin/payments/ui';
import {
  PRESETS, rangeOf, rangeLabel, pickPreset, ymd, dayStart, relDay, relDayLower, settlementOverview,
  type DateFilter, type Preset, type SettlementOverview,
} from '@/components/admin/payments/periods';
import {
  Filter, IndianRupee, RefreshCcw, Eye, X, ArrowLeft, Copy, Download, ExternalLink,
  CalendarDays, TrendingUp, Landmark, Wallet, Link2, Undo2, ShieldAlert,
} from 'lucide-react';

interface Payment {
  id: string;
  booking_id: string;
  user_id: string | null;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  transaction_id: string;
  amount: number;
  amount_refunded: number;
  currency: string;
  payment_status: string;
  payment_method: string | null;
  payment_mode: string | null;
  payment_type: string | null;
  captured: boolean;
  vpa: string | null;
  upi_provider: string | null;
  card_network: string | null;
  card_type: string | null;
  card_last4: string | null;
  card_issuer: string | null;
  bank: string | null;
  wallet: string | null;
  customer_name: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  paid_at: string | null;
  created_at: string;
  primary_passenger_name: string | null;
  primary_passenger_email: string | null;
  trip_title: string | null;
  trip_destination: string | null;
}

interface SettlementLine {
  settlement_id: string;
  entity_id: string;
  type: string;
  amount: number;
  fee: number;
  tax: number;
  credit: number;
  debit: number;
  settled_at: string | null;
  settlement_utr: string | null;
}

interface Refund {
  id: string;
  razorpay_refund_id: string | null;
  amount: number;
  status: string;
  reason: string | null;
  processed_at: string | null;
  created_at: string;
}

const statusBadge = (s: string): { label: string; cls: string; tone: Tone } => {
  switch (s) {
    case 'verified': return { label: 'Paid', tone: 'green', cls: 'bg-green-100 text-green-700 border-green-200' };
    case 'refunded': return { label: 'Refunded', tone: 'purple', cls: 'bg-purple-100 text-purple-700 border-purple-200' };
    case 'partially_refunded': return { label: 'Partial refund', tone: 'amber', cls: 'bg-amber-100 text-amber-700 border-amber-200' };
    case 'failed': return { label: 'Failed', tone: 'red', cls: 'bg-red-100 text-red-700 border-red-200' };
    case 'rejected': return { label: 'Rejected', tone: 'red', cls: 'bg-red-100 text-red-700 border-red-200' };
    case 'pending': return { label: 'Pending', tone: 'amber', cls: 'bg-yellow-100 text-yellow-700 border-yellow-200' };
    default: return { label: s, tone: 'gray', cls: 'bg-gray-100 text-gray-700 border-gray-200' };
  }
};

const METHOD_NAMES: Record<string, string> = {
  upi: 'UPI', card: 'Card', netbanking: 'Net banking', wallet: 'Wallet', emi: 'EMI',
  razorpay: 'Razorpay', cash: 'Cash', manual: 'Manual', paylater: 'Pay later',
};
const methodName = (m: string | null | undefined) => (m ? METHOD_NAMES[m.toLowerCase()] || m.replace(/_/g, ' ') : '—');

/** ₹7,811.20 when there are paise, ₹7,000 when there aren't. */
const fmtINR = (n: number | string | null | undefined) => {
  const v = Number(n || 0);
  return '₹' + v.toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 });
};

const fmtDate = (d: string | null) => d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
const fmtDay = (d: string | null) => d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
const fmtTime = (d: string | null) => d ? new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '';
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;


const TABS = [
  ['payments', 'Payments', Wallet],
  ['links', 'Payment links', Link2],
  ['refunds', 'Refunds', Undo2],
  ['disputes', 'Disputes', ShieldAlert],
  ['settlements', 'Settlements', Landmark],
] as const;
type TabKey = (typeof TABS)[number][0];
const TAB_SUB: Record<TabKey, string> = {
  payments: 'Every payment received, online and offline, by day and month',
  links: 'Collect balances online with Razorpay payment links',
  refunds: 'Refund status and bank references from Razorpay',
  disputes: 'Chargebacks and their response deadlines',
  settlements: 'Razorpay payouts to your bank, by booking and customer',
};

type Channel = '' | 'online' | 'offline';
interface PayFilters extends DateFilter { status: string; method: string; channel: Channel }
const DEFAULT_PAY_FILTERS: PayFilters = { preset: 'all', from: '', to: '', status: '', method: '', channel: '' };

const STATUS_NAMES: Record<string, string> = {
  verified: 'Paid', partially_refunded: 'Partially refunded', refunded: 'Refunded',
  pending: 'Pending', failed: 'Failed', rejected: 'Rejected',
};
const PAID_STATUSES = ['verified', 'partially_refunded', 'refunded'];
const isOnline = (p: Pick<Payment, 'payment_mode'>) => p.payment_mode === 'razorpay';
/** When a payment counts as received: paid_at, else when it was recorded. */
const whenOf = (p: Pick<Payment, 'paid_at' | 'created_at'>) => new Date(p.paid_at || p.created_at).getTime();
const pctChange = (now: number, before: number) => (before > 0 ? ((now - before) / before) * 100 : null);
const trendText = (pct: number | null, what: string) =>
  pct === null ? `Nothing ${what} to compare` : `${pct >= 0 ? '▲' : '▼'} ${Math.abs(pct).toFixed(0)}% vs ${what}`;

/** Paid, collected-by-us totals for a set of payment rows. */
function sumPaid(rows: Payment[], from = -Infinity, to = Infinity) {
  let amount = 0, count = 0, online = 0, offline = 0, refunded = 0;
  rows.forEach((p) => {
    if ((p as any).collected_by === 'partner' || !PAID_STATUSES.includes(p.payment_status)) return;
    const t = whenOf(p);
    if (t < from || t >= to) return;
    const amt = Number(p.amount || 0);
    amount += amt; count++;
    refunded += Number(p.amount_refunded || 0);
    if (isOnline(p)) online += amt; else offline += amt;
  });
  return { amount, count, online, offline, refunded, net: amount - refunded };
}

export default function AdminPaymentsPage() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [pf, setPf] = useState<PayFilters>(DEFAULT_PAY_FILTERS);
  const setFilter = <K extends keyof PayFilters>(k: K, v: PayFilters[K]) => setPf((o) => ({ ...o, [k]: v }));
  const [selected, setSelected] = useState<Payment | null>(null);
  const [detail, setDetail] = useState<{ payment: Payment; refunds: Refund[]; razorpay_raw: any; settlements?: SettlementLine[] } | null>(null);
  const [tab, setTab] = useState<TabKey>('payments');
  const [refundOpen, setRefundOpen] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  // Lightweight rows for EVERY payment matching the filters, so the totals aren't
  // limited to the page of rows currently shown in the table.
  const [summaryRows, setSummaryRows] = useState<Payment[]>([]);
  // The same, ignoring the filters: feeds the fixed overview cards.
  const [allRows, setAllRows] = useState<Payment[] | null>(null);
  const [settleOv, setSettleOv] = useState<SettlementOverview | null | undefined>(undefined);
  const [loadingMore, setLoadingMore] = useState(false);
  const [trendView, setTrendView] = useState<'daily' | 'monthly'>('daily');
  const [filtersOpen, setFiltersOpen] = useState(false);
  // Only the newest request may update the list (typing fires several).
  const reqSeq = useRef(0);

  const range = rangeOf(pf);
  const buildParams = (offset = 0) => {
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (pf.status) params.set('status', pf.status);
    if (pf.method) params.set('method', pf.method);
    if (pf.channel) params.set('channel', pf.channel);
    if (range && Number.isFinite(range[0])) params.set('from', new Date(range[0]).toISOString());
    if (range && Number.isFinite(range[1])) params.set('to', new Date(range[1]).toISOString());
    if (offset) params.set('offset', String(offset));
    return params;
  };

  const load = async () => {
    const seq = ++reqSeq.current;
    setLoading(true);
    try {
      const r = await fetch(`/api/admin/payments?${buildParams()}`);
      const j = await r.json();
      if (seq !== reqSeq.current) return;
      if (r.ok) {
        setPayments(j.payments || []);
        setSummaryRows(j.summaryRows || j.payments || []);
        setTotal(j.total || 0);
      } else {
        setToast({ type: 'error', msg: j.error || 'Failed to load payments' });
      }
    } catch {
      if (seq === reqSeq.current) setToast({ type: 'error', msg: 'Failed to load payments' });
    }
    if (seq === reqSeq.current) setLoading(false);
  };

  /** Unfiltered totals + the Razorpay payout queue, for the overview cards. */
  const loadOverview = async () => {
    try {
      const [p, s] = await Promise.all([fetch('/api/admin/payments?limit=1'), fetch('/api/admin/settlements')]);
      const pj = await p.json();
      if (p.ok) setAllRows(pj.summaryRows || []);
      const sj = await s.json();
      setSettleOv(s.ok ? settlementOverview(sj.settlements || [], sj.items || [], sj.pending || []) : null);
    } catch {
      setSettleOv(null);
    }
  };
  useEffect(() => { loadOverview(); }, []);
  const refresh = () => { load(); loadOverview(); };

  const loadMore = async () => {
    const seq = reqSeq.current;
    setLoadingMore(true);
    try {
      const r = await fetch(`/api/admin/payments?${buildParams(payments.length)}`);
      const j = await r.json();
      if (seq !== reqSeq.current) return;
      if (r.ok) {
        setPayments((prev) => {
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...(j.payments || []).filter((p: Payment) => !seen.has(p.id))];
        });
      } else {
        setToast({ type: 'error', msg: j.error || 'Failed to load more payments' });
      }
    } catch {
      setToast({ type: 'error', msg: 'Failed to load more payments' });
    }
    setLoadingMore(false);
  };

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q, pf]);

  // ?tab=settlements opens the Settlements tab directly (and survives reloads).
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('tab');
    if (TABS.some(([k]) => k === t)) setTab(t as TabKey);
  }, []);
  // Keep the active tab visible in the sideways-scrolling bar on phones.
  const tabBar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = tabBar.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    const bar = tabBar.current;
    if (el && bar) bar.scrollTo({ left: el.offsetLeft - (bar.clientWidth - el.offsetWidth) / 2, behavior: 'smooth' });
  }, [tab]);
  const switchTab = (t: TabKey) => {
    setTab(t);
    const url = new URL(window.location.href);
    if (t !== 'payments') url.searchParams.set('tab', t); else url.searchParams.delete('tab');
    window.history.replaceState(null, '', url.toString());
  };

  /* Fixed overview: today / this month / overall, regardless of filters. */
  const overview = useMemo(() => {
    if (!allRows) return null;
    const now = new Date();
    const today = dayStart(now).getTime();
    const D = 86400000;
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();
    // Same point in last month, so a half-finished month compares fairly.
    const lastMonthSameDay = Math.min(lastMonthStart + (Date.now() - monthStart), monthStart);
    const pendingCount = allRows.filter((p) => p.payment_status === 'pending').length;
    return {
      today: sumPaid(allRows, today, today + D),
      yesterday: sumPaid(allRows, today - D, today),
      month: sumPaid(allRows, monthStart, Infinity),
      lastMonthToDate: sumPaid(allRows, lastMonthStart, lastMonthSameDay),
      lastMonth: sumPaid(allRows, lastMonthStart, monthStart),
      overall: sumPaid(allRows),
      pendingCount,
    };
  }, [allRows]);

  /* Figures for whatever the filters select. */
  const totals = useMemo(() => {
    let collected = 0, refunded = 0, pending = 0, failed = 0, paidCount = 0;
    const methodStats: Record<string, { n: number; amount: number }> = {};
    const tripRevenue: Record<string, { name: string; amount: number; n: number }> = {};

    summaryRows.forEach(p => {
      // Cash a customer paid straight to a partner never reached us.
      if ((p as any).collected_by === 'partner') return;
      const amt = Number(p.amount || 0);
      const isPaid = PAID_STATUSES.includes(p.payment_status);

      if (isPaid) { collected += amt; paidCount++; }
      refunded += Number(p.amount_refunded || 0);
      if (p.payment_status === 'pending') pending += amt;
      if (p.payment_status === 'failed' || p.payment_status === 'rejected') failed += amt;

      if (isPaid) {
        const m = (p.payment_method || p.payment_mode || 'other').toLowerCase();
        methodStats[m] = methodStats[m] || { n: 0, amount: 0 };
        methodStats[m].n++; methodStats[m].amount += amt;
        if (p.trip_title) {
          const k = p.trip_title;
          if (!tripRevenue[k]) tripRevenue[k] = { name: k, amount: 0, n: 0 };
          tripRevenue[k].amount += amt; tripRevenue[k].n++;
        }
      }
    });

    const topTrips = Object.values(tripRevenue).sort((a, b) => b.amount - a.amount).slice(0, 5);
    const methods = Object.entries(methodStats)
      .map(([k, s]) => ({ k, ...s, pct: collected > 0 ? (s.amount / collected) * 100 : 0 }))
      .sort((a, b) => b.amount - a.amount);

    return { collected, pending, refunded, failed, paidCount, topTrips, methods };
  }, [summaryRows]);

  /* Day-by-day or month-by-month collections, within the chosen range. */
  const trend = useMemo(() => {
    const D = 86400000;
    const now = Date.now();
    const end = range && Number.isFinite(range[1]) ? Math.min(range[1], dayStart(new Date()).getTime() + D) : dayStart(new Date()).getTime() + D;
    const start = range && Number.isFinite(range[0]) ? range[0] : -Infinity;
    const buckets: { key: string; label: string; sub?: string; from: number; to: number }[] = [];
    if (trendView === 'daily') {
      // Up to 31 days of a chosen range, else the last 14 days.
      const maxDays = range ? 31 : 14;
      for (let t = end - D, i = 0; t >= start && i < maxDays; t -= D, i++) {
        const d = new Date(t);
        const isToday = t <= now && now < t + D;
        buckets.push({
          key: ymd(d), from: t, to: t + D,
          label: isToday ? 'Today' : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
          sub: d.toLocaleDateString('en-IN', { weekday: 'short' }),
        });
      }
    } else {
      const last = new Date(end - 1);
      for (let i = 0; i < 12; i++) {
        const a = new Date(last.getFullYear(), last.getMonth() - i, 1).getTime();
        const b = new Date(last.getFullYear(), last.getMonth() - i + 1, 1).getTime();
        if (b <= start) break;
        buckets.push({
          key: `${a}`, from: Math.max(a, start), to: b,
          label: new Date(a).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }),
        });
      }
    }
    const rows = buckets.map((b) => ({ ...b, ...sumPaid(summaryRows, b.from, b.to) }));
    // Drop empty periods older than the first payment.
    while (rows.length > 1 && rows[rows.length - 1].count === 0) rows.pop();
    const max = Math.max(1, ...rows.map((r) => r.amount));
    return { rows, max };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summaryRows, trendView, pf]);

  const net = totals.collected - totals.refunded;
  const todayTrend = overview ? pctChange(overview.today.amount, overview.yesterday.amount) : null;
  const monthTrend = overview ? pctChange(overview.month.amount, overview.lastMonthToDate.amount) : null;

  const chips: { label: string; clear: () => void }[] = [];
  if (pf.preset !== 'all') chips.push({ label: rangeLabel(pf), clear: () => setPf((o) => ({ ...o, preset: 'all', from: '', to: '' })) });
  if (pf.status) chips.push({ label: STATUS_NAMES[pf.status] || pf.status, clear: () => setFilter('status', '') });
  if (pf.method) chips.push({ label: methodName(pf.method), clear: () => setFilter('method', '') });
  if (pf.channel) chips.push({ label: pf.channel === 'online' ? 'Online (Razorpay)' : 'Offline', clear: () => setFilter('channel', '') });
  if (q.trim()) chips.push({ label: `“${q.trim()}”`, clear: () => setQ('') });
  const clearAll = () => { setPf(DEFAULT_PAY_FILTERS); setQ(''); };
  // Filters hidden behind the phone-only "Filters" button.
  const extraFilters = [pf.status, pf.method, pf.channel].filter(Boolean).length;

  const downloadCsv = () => {
    const rows: (string | number | null)[][] = [[
      'Date', 'Customer', 'Email', 'Phone', 'Trip', 'Payment ID', 'Channel', 'Method', 'Amount', 'Refunded', 'Status', 'Booking ID',
    ]];
    payments.forEach((p) => rows.push([
      p.paid_at || p.created_at, p.customer_name || p.primary_passenger_name, p.customer_email || p.primary_passenger_email,
      p.customer_phone, p.trip_title, p.razorpay_payment_id || p.transaction_id, isOnline(p) ? 'Online' : 'Offline',
      methodName(p.payment_method || p.payment_mode), p.amount, p.amount_refunded || 0, statusBadge(p.payment_status).label, p.booking_id,
    ]));
    const csv = rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = `payments-${pf.preset === 'all' ? 'all-time' : rangeLabel(pf).replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const openDetail = async (p: Payment) => {
    setSelected(p);
    setDetail(null);
    const r = await fetch(`/api/admin/payments/${p.id}`);
    const j = await r.json();
    if (r.ok) setDetail(j);
    else setToast({ type: 'error', msg: j.error || 'Failed to load payment' });
  };

  const copy = (s: string) => { navigator.clipboard?.writeText(s); setToast({ type: 'success', msg: 'Copied' }); };

  const syncFromRazorpay = async () => {
    if (!selected) return;
    setDetail(null);
    try {
      const r = await fetch(`/api/admin/payments/${selected.id}/sync`, { method: 'POST' });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Sync failed');
      setToast({ type: 'success', msg: 'Synced from Razorpay' });
      // reload detail + list
      const d = await fetch(`/api/admin/payments/${selected.id}`); const dj = await d.json();
      if (d.ok) setDetail(dj);
      load();
    } catch (e: any) {
      setToast({ type: 'error', msg: e.message });
      // try reloading detail anyway
      const d = await fetch(`/api/admin/payments/${selected.id}`); const dj = await d.json();
      if (d.ok) setDetail(dj);
    }
  };

  return (
    <div>
      {(tab !== 'payments' || !loading) && <AdminPageReveal key={tab} />}
      <div className="max-w-7xl mx-auto">
        <div className="mb-4 sm:mb-5">
          <Link href="/admin" className="inline-flex items-center text-purple-700 hover:text-purple-900 text-xs sm:text-sm font-medium mb-1.5">
            <ArrowLeft className="h-4 w-4 mr-1" /> Admin
          </Link>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-gray-900">Payments</h1>
          <p className="text-xs sm:text-sm text-gray-500 mt-0.5">{TAB_SUB[tab]}</p>
        </div>

        {/* Tabs: a pill bar that scrolls sideways on phones instead of wrapping */}
        <div ref={tabBar} className="relative -mx-3 sm:mx-0 mb-4 sm:mb-5 overflow-x-auto px-3 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="inline-flex min-w-max gap-1 rounded-xl border border-gray-200 bg-white p-1 shadow-[0_1px_2px_rgba(16,24,40,0.04)]" role="tablist">
            {TABS.map(([k, label, Icon]) => (
              <button
                key={k}
                role="tab"
                aria-selected={tab === k}
                onClick={() => switchTab(k)}
                className={`inline-flex h-8 sm:h-9 items-center gap-1.5 rounded-lg px-3 sm:px-3.5 text-[13px] sm:text-sm font-medium whitespace-nowrap transition ${tab === k ? 'bg-purple-700 text-white shadow-sm' : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'}`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
        </div>

        {tab === 'settlements' ? (
          <SettlementsPanel onToast={setToast} />
        ) : tab === 'links' ? (
          <PaymentLinksPanel />
        ) : tab === 'refunds' ? (
          <RefundsPanel />
        ) : tab === 'disputes' ? (
          <DisputesPanel />
        ) : (
        <div className="space-y-4">
          {/* Overview: fixed figures, not affected by the filters below */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
            <StatCard
              label="Today" tone="green" icon={<CalendarDays className="h-4 w-4" />} loading={!overview}
              value={fmtINR(overview?.today.amount)}
              sub={overview && <>{plural(overview.today.count, 'payment')} · yesterday {fmtINR(overview.yesterday.amount)}</>}
              foot={overview && trendText(todayTrend, 'yesterday')}
              footTone={todayTrend === null ? undefined : todayTrend >= 0 ? 'good' : 'bad'}
            />
            <StatCard
              label="This month" tone="purple" icon={<TrendingUp className="h-4 w-4" />} loading={!overview}
              value={fmtINR(overview?.month.amount)}
              sub={overview && <>{plural(overview.month.count, 'payment')} · last month {fmtINR(overview.lastMonth.amount)}</>}
              foot={overview && trendText(monthTrend, 'this time last month')}
              footTone={monthTrend === null ? undefined : monthTrend >= 0 ? 'good' : 'bad'}
            />
            <StatCard
              label="Next settlement" tone="amber" icon={<Landmark className="h-4 w-4" />} loading={settleOv === undefined || !overview}
              value={settleOv?.upcoming.next ? fmtINR(settleOv.upcoming.next.amount) : settleOv ? '₹0' : '—'}
              sub={settleOv === null
                ? 'Could not load Razorpay payouts'
                : settleOv?.upcoming.next
                  ? <>Expected {relDayLower(settleOv.upcoming.next.at)} · {plural(settleOv.upcoming.next.count, 'payment')}, before fees</>
                  : 'Nothing waiting for a payout'}
              onClick={() => switchTab('settlements')}
              foot={settleOv && (
                <>
                  {settleOv.upcoming.count > (settleOv.upcoming.next?.count || 0)
                    ? `${fmtINR(settleOv.upcoming.total)} awaiting in all`
                    : settleOv.last ? `Last payout ${fmtINR(settleOv.last.amount)} · ${relDay(settleOv.last.settled_at)}` : 'No payouts yet'}
                  {settleOv.upcoming.late > 0 && ` · ${settleOv.upcoming.late} late`} →
                </>
              )}
              footTone={settleOv && settleOv.upcoming.late > 0 ? 'bad' : undefined}
            />
            <StatCard
              label="Overall collected" tone="blue" icon={<Wallet className="h-4 w-4" />} loading={!overview}
              value={fmtINR(overview?.overall.net)}
              sub={overview && <>{plural(overview.overall.count, 'payment')} · {fmtINR(overview.overall.refunded)} refunded</>}
              foot={overview && <>Online {fmtINR(overview.overall.online)} · Offline {fmtINR(overview.overall.offline)}</>}
            />
          </div>

          <div className={`${ui.card} overflow-hidden`}>
            {/* One compact filter row; on phones the extra filters fold behind "Filters" */}
            <div className={ui.bar}>
              <SearchBox value={q} onChange={setQ} placeholder="Search name, phone, email, trip, payment ID" className="w-full lg:w-auto lg:flex-1 lg:min-w-[220px]" />
              <select value={pf.preset} onChange={(e) => setPf((o) => pickPreset(o, e.target.value as Preset))} className={`${ui.select} flex-1 lg:flex-none`} aria-label="Date range">
                {PRESETS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
              </select>
              {pf.preset === 'custom' && (
                <span className="flex w-full items-center gap-1.5 sm:w-auto">
                  <input type="date" aria-label="From" value={pf.from} max={pf.to || ymd(new Date())} onChange={(e) => setFilter('from', e.target.value)} className={`${ui.select} flex-1 pr-2.5`} />
                  <span className="text-gray-400">–</span>
                  <input type="date" aria-label="To" value={pf.to} min={pf.from || undefined} max={ymd(new Date())} onChange={(e) => setFilter('to', e.target.value)} className={`${ui.select} flex-1 pr-2.5`} />
                </span>
              )}
              <div className="lg:hidden"><FilterToggle open={filtersOpen} count={extraFilters} onClick={() => setFiltersOpen((o) => !o)} /></div>
              <div className={`${filtersOpen ? 'grid' : 'hidden'} order-last w-full grid-cols-3 gap-2 lg:order-none lg:flex lg:w-auto`}>
                <select value={pf.status} onChange={(e) => setFilter('status', e.target.value)} className={`${ui.select} lg:w-32`} aria-label="Status">
                  <option value="">Status</option>
                  {Object.entries(STATUS_NAMES).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                </select>
                <select value={pf.channel} onChange={(e) => setFilter('channel', e.target.value as Channel)} className={`${ui.select} lg:w-32`} aria-label="Channel">
                  <option value="">Channel</option>
                  <option value="online">Online (Razorpay)</option>
                  <option value="offline">Offline</option>
                </select>
                <select value={pf.method} onChange={(e) => setFilter('method', e.target.value)} className={`${ui.select} lg:w-32`} aria-label="Method">
                  <option value="">Method</option>
                  <option value="upi">UPI</option>
                  <option value="card">Card</option>
                  <option value="netbanking">Net banking</option>
                  <option value="wallet">Wallet</option>
                  <option value="emi">EMI</option>
                  <option value="cash">Cash</option>
                  <option value="manual">Manual</option>
                </select>
              </div>
              <button onClick={downloadCsv} disabled={!payments.length} className={ui.iconBtn} title="Export the rows below (CSV)" aria-label="Export CSV">
                <Download className="h-4 w-4" />
              </button>
              <button onClick={refresh} className={ui.iconBtn} title="Refresh" aria-label="Refresh">
                <RefreshCcw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>

            <ResultBar chips={chips} onClearAll={clearAll} items={[
              { label: 'Payments', value: String(total) },
              { label: 'Paid', value: fmtINR(totals.collected) },
              { label: 'Refunded', value: fmtINR(totals.refunded) },
              { label: 'Net', value: fmtINR(net), tone: 'good' },
              ...(totals.pending > 0 ? [{ label: 'Pending', value: fmtINR(totals.pending), tone: 'warn' as const }] : []),
              ...(totals.failed > 0 ? [{ label: 'Failed', value: fmtINR(totals.failed), tone: 'bad' as const }] : []),
            ]} />

            {loading ? (
              <div role="status" aria-busy="true">
                <span className="sr-only">Loading payments</span>
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="flex items-center gap-4 px-4 py-3.5 border-b border-gray-100 last:border-b-0">
                    <div className="flex-1 min-w-0 space-y-2">
                      <Bone className="h-3.5 w-2/5" />
                      <Bone className="h-3 w-1/4" tone="soft" />
                    </div>
                    <Bone className="hidden sm:block h-3.5 w-28" tone="soft" />
                    <Bone className="h-4 w-20" />
                    <Bone className="h-5 w-16 rounded-full" tone="soft" />
                  </div>
                ))}
              </div>
            ) : payments.length === 0 ? (
              <CardState
                icon={<Filter className="h-5 w-5" />}
                title="No payments match these filters"
                sub="Try a wider date range, or clear a filter."
                action={chips.length > 0 ? <button onClick={clearAll} className={ui.btn}>Clear filters</button> : undefined}
              />
            ) : (
              <>
                {/* Desktop table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className={ui.table}>
                    <thead className={ui.thead}>
                      <tr>
                        <th className={ui.th}>Date</th>
                        <th className={ui.th}>Customer</th>
                        <th className={ui.th}>Method</th>
                        <th className={ui.th}>Payment ID</th>
                        <th className={`${ui.th} text-right`}>Amount</th>
                        <th className={ui.th}>Status</th>
                        <th className={ui.th}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {payments.map(p => {
                        const b = statusBadge(p.payment_status);
                        const name = p.customer_name || p.primary_passenger_name || '—';
                        const when = p.paid_at || p.created_at;
                        return (
                          <tr key={p.id} className={`${ui.tr} cursor-pointer`} onClick={() => openDetail(p)}>
                            <td className={`${ui.td} whitespace-nowrap`}>
                              <p className="text-gray-900">{fmtDay(when)}</p>
                              <p className="text-xs text-gray-500">{fmtTime(when)}</p>
                            </td>
                            <td className={ui.td}>
                              <p className="font-medium text-gray-900">{name}</p>
                              <p className="text-xs text-gray-500 truncate max-w-xs">{p.trip_title || '—'}</p>
                            </td>
                            <td className={`${ui.td} whitespace-nowrap`}>
                              <span className="text-gray-800">{methodName(p.payment_method || p.payment_mode)}</span>
                              <span className={`ml-2 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${isOnline(p) ? 'bg-sky-50 text-sky-700' : 'bg-gray-100 text-gray-600'}`}>
                                {isOnline(p) ? 'Online' : 'Offline'}
                              </span>
                              {(p as any).collected_by === 'partner' && <span className="block text-[11px] font-semibold text-indigo-700">Paid to partner</span>}
                            </td>
                            <td className={`${ui.td} ${ui.mono}`}>{p.razorpay_payment_id || p.transaction_id || '—'}</td>
                            <td className={ui.num}>
                              <span className="font-semibold text-gray-900">{fmtINR(p.amount)}</span>
                              {Number(p.amount_refunded) > 0 && <span className="block text-xs text-purple-700">−{fmtINR(p.amount_refunded)} refunded</span>}
                            </td>
                            <td className={ui.td}><Badge tone={b.tone}>{b.label}</Badge></td>
                            <td className={`${ui.td} text-right`}>
                              <button className="p-1.5 rounded-md text-gray-400 hover:text-purple-700 hover:bg-purple-50" onClick={(e) => { e.stopPropagation(); openDetail(p); }} aria-label="View payment">
                                <Eye className="h-4 w-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile list */}
                <div className="md:hidden">
                  {payments.map(p => {
                    const b = statusBadge(p.payment_status);
                    return (
                      <button key={p.id} onClick={() => openDetail(p)} className="w-full text-left px-4 py-3.5 border-b border-gray-100 last:border-b-0 hover:bg-purple-50/40">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-medium text-gray-900 text-sm truncate">{p.customer_name || p.primary_passenger_name || '—'}</p>
                            <p className="text-xs text-gray-500 truncate">{p.trip_title || '—'}</p>
                          </div>
                          <p className="font-semibold text-gray-900 tabular-nums text-sm flex-shrink-0">{fmtINR(p.amount)}</p>
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-2">
                          <span className="text-xs text-gray-500 truncate">{fmtDate(p.paid_at || p.created_at)} · {methodName(p.payment_method || p.payment_mode)} · {isOnline(p) ? 'online' : 'offline'}{(p as any).collected_by === 'partner' ? ' · paid to partner' : ''}</span>
                          <Badge tone={b.tone}>{b.label}</Badge>
                        </div>
                      </button>
                    );
                  })}
                </div>
                {payments.length < total && (
                  <div className="border-t border-gray-200 px-4 py-3 flex items-center justify-between gap-3">
                    <span className="text-xs text-gray-500 tabular-nums">{payments.length} of {total} shown</span>
                    <button onClick={loadMore} disabled={loadingMore} className={ui.btn}>
                      {loadingMore ? 'Loading…' : 'Load more'}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Collections over time (follows the filters) */}
          <div className={`${ui.card} overflow-hidden`}>
            <div className={ui.cardHeader}>
              <CardTitle title="Collections" sub={`Paid payments${chips.length ? ' matching the filters' : ''}, ${trendView === 'daily' ? 'day by day' : 'month by month'}`} />
              <Segmented<'daily' | 'monthly'>
                value={trendView}
                onChange={setTrendView}
                items={[{ value: 'daily', label: 'Daily' }, { value: 'monthly', label: 'Monthly' }]}
              />
            </div>
            {trend.rows.length === 0 ? (
              <CardState title="Nothing in this range" />
            ) : (
              <div className="overflow-x-auto">
                <table className={ui.table}>
                  <thead className={ui.thead}>
                    <tr>
                      <th className={ui.th}>{trendView === 'daily' ? 'Day' : 'Month'}</th>
                      <th className={`${ui.th} w-full`}>Collected</th>
                      <th className={`${ui.th} text-right`}>Payments</th>
                      <th className={`${ui.th} text-right`}>Online</th>
                      <th className={`${ui.th} text-right`}>Offline</th>
                      <th className={`${ui.th} text-right`}>Refunded</th>
                    </tr>
                  </thead>
                  <tbody>
                    {trend.rows.map((r) => (
                      <tr key={r.key} className={ui.tr}>
                        <td className={`${ui.td} whitespace-nowrap`}>
                          <span className="font-medium text-gray-900">{r.label}</span>
                          {r.sub && <span className="ml-1.5 text-xs text-gray-400">{r.sub}</span>}
                        </td>
                        <td className={ui.td}>
                          <div className="flex items-center gap-3">
                            <div className="h-2 flex-1 min-w-[80px] rounded-full bg-gray-100 overflow-hidden flex">
                              <div className="h-full bg-sky-500" style={{ width: `${(r.online / trend.max) * 100}%` }} />
                              <div className="h-full bg-purple-500" style={{ width: `${(r.offline / trend.max) * 100}%` }} />
                            </div>
                            <span className={`w-24 text-right tabular-nums ${r.amount ? 'font-semibold text-gray-900' : 'text-gray-400'}`}>{fmtINR(r.amount)}</span>
                          </div>
                        </td>
                        <td className={ui.num}>{r.count || '—'}</td>
                        <td className={ui.num}>{r.online ? fmtINR(r.online) : '—'}</td>
                        <td className={ui.num}>{r.offline ? fmtINR(r.offline) : '—'}</td>
                        <td className={ui.num}>{r.refunded ? fmtINR(r.refunded) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className={ui.tfoot}>
                    <tr>
                      <td className={ui.td}>Total</td>
                      <td className={`${ui.td} text-right tabular-nums`}>{fmtINR(trend.rows.reduce((n, r) => n + r.amount, 0))}</td>
                      <td className={ui.num}>{trend.rows.reduce((n, r) => n + r.count, 0)}</td>
                      <td className={ui.num}>{fmtINR(trend.rows.reduce((n, r) => n + r.online, 0))}</td>
                      <td className={ui.num}>{fmtINR(trend.rows.reduce((n, r) => n + r.offline, 0))}</td>
                      <td className={ui.num}>{fmtINR(trend.rows.reduce((n, r) => n + r.refunded, 0))}</td>
                    </tr>
                  </tfoot>
                </table>
                <p className="flex items-center gap-4 border-t border-gray-200 px-4 py-2 text-xs text-gray-500">
                  <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-sky-500" /> Online (Razorpay)</span>
                  <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-purple-500" /> Offline</span>
                </p>
              </div>
            )}
          </div>

          {/* Breakdowns (follow the filters) */}
          {(totals.topTrips.length > 0 || totals.methods.length > 0) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {totals.topTrips.length > 0 && (
                <div className={`${ui.card} overflow-hidden`}>
                  <div className={ui.cardHeader}><CardTitle title="Top trips by revenue" /></div>
                  <ul className="divide-y divide-gray-100">
                    {totals.topTrips.map((t) => {
                      const share = totals.collected > 0 ? (t.amount / totals.collected) * 100 : 0;
                      return (
                        <li key={t.name} className="px-4 py-3">
                          <div className="flex items-baseline justify-between gap-3 text-sm">
                            <span className="truncate text-gray-900">{t.name}</span>
                            <span className="flex-shrink-0 tabular-nums font-semibold text-gray-900">{fmtINR(t.amount)}</span>
                          </div>
                          <div className="mt-1.5 flex items-center gap-3">
                            <div className="h-1.5 flex-1 rounded-full bg-gray-100 overflow-hidden"><div className="h-full rounded-full bg-purple-500" style={{ width: `${share}%` }} /></div>
                            <span className="w-24 text-right text-xs tabular-nums text-gray-500">{share.toFixed(1)}% · {t.n}</span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
              {totals.methods.length > 0 && (
                <div className={`${ui.card} overflow-hidden`}>
                  <div className={ui.cardHeader}><CardTitle title="Payment methods" sub="Share of the amount collected" /></div>
                  <ul className="divide-y divide-gray-100">
                    {totals.methods.map((m) => (
                      <li key={m.k} className="px-4 py-3">
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                          <span className="text-gray-900">{methodName(m.k)}</span>
                          <span className="tabular-nums font-semibold text-gray-900">{fmtINR(m.amount)}</span>
                        </div>
                        <div className="mt-1.5 flex items-center gap-3">
                          <div className="h-1.5 flex-1 rounded-full bg-gray-100 overflow-hidden"><div className="h-full rounded-full bg-sky-500" style={{ width: `${m.pct}%` }} /></div>
                          <span className="w-24 text-right text-xs tabular-nums text-gray-500">{m.pct.toFixed(1)}% · {m.n}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
        )}
      </div>

      {/* Detail modal */}
      {selected && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => { setSelected(null); setDetail(null); }}>
          <div className="bg-white w-full sm:max-w-2xl sm:rounded-2xl rounded-t-2xl max-h-[92vh] overflow-y-auto shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="sticky top-0 bg-white border-b border-gray-200 px-4 sm:px-6 py-4 flex items-center justify-between z-10">
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-extrabold text-gray-900 truncate">Payment Details</h2>
                <p className="text-xs text-gray-500 font-mono truncate">{selected.razorpay_payment_id || selected.transaction_id}</p>
              </div>
              <div className="flex items-center gap-1.5 flex-shrink-0">
                <button onClick={syncFromRazorpay} title="Re-sync from Razorpay" className="px-2 py-1.5 hover:bg-purple-50 text-purple-700 rounded-lg text-xs font-bold flex items-center gap-1">
                  <RefreshCcw className="h-3.5 w-3.5" /><span className="hidden sm:inline">Sync</span>
                </button>
                <a href={`https://dashboard.razorpay.com/app/payments/${selected.razorpay_payment_id || selected.transaction_id}`} target="_blank" rel="noopener noreferrer" title="Open in Razorpay" className="p-1.5 hover:bg-gray-100 rounded-lg">
                  <ExternalLink className="h-4 w-4 text-gray-600" />
                </a>
                <button onClick={() => { setSelected(null); setDetail(null); }} className="p-1.5 hover:bg-gray-100 rounded-lg"><X className="h-5 w-5" /></button>
              </div>
            </div>

            {!detail ? (
              <div className="p-4 sm:p-6 space-y-5" role="status" aria-busy="true">
                <span className="sr-only">Loading details</span>
                <div className="rounded-2xl border border-gray-100 p-5 space-y-3">
                  <Bone className="h-3.5 w-24" tone="soft" />
                  <Bone className="h-9 w-40" />
                  <Bone className="h-6 w-24 rounded-full" tone="purple" />
                </div>
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="flex justify-between gap-4">
                    <Bone className="h-3.5 w-1/3" tone="soft" />
                    <Bone className="h-3.5 w-1/4" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-4 sm:p-6 space-y-5">
                {/* Hero: amount + status */}
                <div className="bg-gradient-to-br from-purple-50 to-fuchsia-50 border border-purple-200 rounded-2xl p-4 sm:p-5">
                  <div className="flex items-baseline justify-between flex-wrap gap-2">
                    <div>
                      <p className="text-3xl sm:text-4xl font-extrabold text-gray-900 flex items-baseline">
                        <IndianRupee className="h-6 w-6 sm:h-7 sm:w-7" />{Number(detail.payment.amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </p>
                      <p className="text-xs text-gray-500 mt-0.5">{detail.payment.currency || 'INR'} · {detail.payment.captured ? 'Captured' : 'Not captured'}</p>
                    </div>
                    <span className={`inline-block px-3 py-1.5 rounded-full text-xs font-extrabold border ${statusBadge(detail.payment.payment_status).cls}`}>
                      {statusBadge(detail.payment.payment_status).label}
                    </span>
                  </div>
                  {Number(detail.payment.amount_refunded || 0) > 0 && (
                    <p className="text-sm font-bold text-purple-700 mt-2">Refunded: {fmtINR(detail.payment.amount_refunded)}</p>
                  )}
                </div>

                {/* What Razorpay charged, and what reaches the bank */}
                <RazorpayCharges raw={detail.razorpay_raw} amount={Number(detail.payment.amount)} refunded={Number(detail.payment.amount_refunded || 0)} />

                {/* Timeline (Razorpay-style) */}
                <div>
                  <p className="text-xs uppercase tracking-wider font-bold text-gray-500 mb-2.5">Timeline</p>
                  <Timeline payment={detail.payment} raw={detail.razorpay_raw} settlements={detail.settlements || []} />
                </div>

                {/* Two-column details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  <Sec title="Payment">
                    <Row label="Payment ID" value={
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span className="font-mono text-xs truncate">{detail.payment.razorpay_payment_id || detail.payment.transaction_id}</span>
                        <button onClick={() => copy(detail.payment.razorpay_payment_id || detail.payment.transaction_id)} className="flex-shrink-0"><Copy className="h-3 w-3 text-gray-400" /></button>
                      </span>
                    } />
                    <Row label="Order ID" value={
                      detail.payment.razorpay_order_id ? (
                        <span className="flex items-center gap-1.5 min-w-0">
                          <span className="font-mono text-xs truncate">{detail.payment.razorpay_order_id}</span>
                          <button onClick={() => copy(detail.payment.razorpay_order_id!)} className="flex-shrink-0"><Copy className="h-3 w-3 text-gray-400" /></button>
                        </span>
                      ) : '—'
                    } />
                    <Row label="Method" value={<span className="uppercase font-bold text-gray-900">{detail.payment.payment_method || detail.payment.payment_mode || '—'}</span>} />
                    <Row label="Bank RRN" value={<span className="font-mono text-xs">{(detail.razorpay_raw as any)?.acquirer_data?.rrn || '—'}</span>} />
                    <Row label="Paid at" value={fmtDate(detail.payment.paid_at)} />
                  </Sec>

                  <Sec title="Customer">
                    <Row label="Name" value={detail.payment.customer_name || detail.payment.primary_passenger_name || '—'} />
                    <Row label="Email" value={detail.payment.customer_email || detail.payment.primary_passenger_email || '—'} />
                    <Row label="Phone" value={
                      detail.payment.customer_phone ? (
                        <a href={`tel:${detail.payment.customer_phone}`} className="text-purple-700">{detail.payment.customer_phone}</a>
                      ) : '—'
                    } />
                  </Sec>
                </div>

                {/* Method-specific section */}
                {(detail.payment.vpa || detail.payment.upi_provider) && (
                  <Sec title="UPI">
                    {detail.payment.vpa && <Row label="VPA" value={<span className="font-mono">{detail.payment.vpa}</span>} />}
                    {detail.payment.upi_provider && <Row label="Provider" value={detail.payment.upi_provider} />}
                  </Sec>
                )}
                {(detail.payment.card_network || detail.payment.card_last4) && (
                  <Sec title="Card">
                    {detail.payment.card_network && <Row label="Network" value={detail.payment.card_network.toUpperCase()} />}
                    {detail.payment.card_type && <Row label="Type" value={detail.payment.card_type} />}
                    {detail.payment.card_last4 && <Row label="Last 4" value={`•••• ${detail.payment.card_last4}`} />}
                    {detail.payment.card_issuer && <Row label="Issuer" value={detail.payment.card_issuer} />}
                  </Sec>
                )}
                {detail.payment.bank && <Sec title="Net Banking"><Row label="Bank" value={detail.payment.bank} /></Sec>}
                {detail.payment.wallet && <Sec title="Wallet"><Row label="Wallet" value={detail.payment.wallet} /></Sec>}

                <Sec title="Booking & Trip">
                  <Row label="Trip" value={detail.payment.trip_title || '—'} />
                  <Row label="Destination" value={detail.payment.trip_destination || '—'} />
                  <Row label="Booking" value={
                    <Link href={`/admin/bookings/${detail.payment.booking_id}`} className="text-purple-700 font-semibold underline">View booking →</Link>
                  } />
                </Sec>

                {/* Refund history */}
                <div>
                  <p className="text-xs uppercase tracking-wider font-bold text-gray-500 mb-2">Refunds ({detail.refunds.length})</p>
                  {detail.refunds.length === 0 ? (
                    <div className="bg-gray-50 rounded-xl p-4 text-center">
                      <p className="text-sm text-gray-500">No refunds yet.</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {detail.refunds.map(r => (
                        <div key={r.id} className="border border-gray-200 rounded-xl p-3 text-sm">
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-bold text-gray-900">{fmtINR(r.amount)}</span>
                            <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md uppercase tracking-wider ${r.status === 'processed' ? 'bg-green-600 text-white' : r.status === 'failed' ? 'bg-red-600 text-white' : 'bg-yellow-500 text-white'}`}>{r.status}</span>
                          </div>
                          <p className="text-xs text-gray-500 font-mono break-all">{r.razorpay_refund_id}</p>
                          {r.reason && <p className="text-xs text-gray-700 mt-1">Reason: {r.reason}</p>}
                          <p className="text-[10px] text-gray-400 mt-1">{fmtDate(r.created_at)}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Refund action */}
                {['verified', 'partially_refunded'].includes(detail.payment.payment_status) && detail.payment.payment_mode === 'razorpay' && (
                  <button
                    onClick={() => setRefundOpen(true)}
                    className="w-full px-4 py-3 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl shadow-sm"
                  >
                    Initiate Refund
                  </button>
                )}

                {(!detail.payment.razorpay_order_id || !detail.payment.paid_at) && (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900">
                    <p className="font-bold mb-1">⚠️ Some fields missing</p>
                    <p>This payment was created before rich Razorpay data was captured. Click the <strong>Sync</strong> button (top right) to fetch complete details from Razorpay.</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Refund modal */}
      {refundOpen && detail && (
        <RefundModal
          payment={detail.payment}
          alreadyRefunded={Number(detail.payment.amount_refunded || 0)}
          onClose={() => setRefundOpen(false)}
          onDone={(msg) => {
            setRefundOpen(false);
            setToast({ type: 'success', msg });
            if (selected) openDetail(selected); // refresh detail
            load();
          }}
          onError={(msg) => setToast({ type: 'error', msg })}
        />
      )}

      {/* Toast */}
      {toast && (
        <div className={`fixed top-20 left-1/2 -translate-x-1/2 z-[60] px-4 py-3 rounded-xl shadow-lg text-sm font-semibold ${toast.type === 'success' ? 'bg-green-600 text-white' : 'bg-red-600 text-white'} animate-fade-in`}
             onAnimationEnd={() => setTimeout(() => setToast(null), 2800)}>
          {toast.msg}
        </div>
      )}
    </div>
  );
}

function Timeline({ payment, raw, settlements }: { payment: Payment; raw: any; settlements: SettlementLine[] }) {
  // Razorpay-style timeline derived from payment + raw data
  const events: { label: string; at: string | null; status: 'done' | 'pending' }[] = [];
  const createdTs = raw?.created_at ? new Date(raw.created_at * 1000).toISOString() : payment.created_at;
  events.push({ label: 'Payment created', at: createdTs, status: 'done' });
  // Authorized & captured: Razorpay marks both at the same time for instant methods
  if (payment.captured || raw?.captured) {
    events.push({ label: 'Payment authorized', at: payment.paid_at || createdTs, status: 'done' });
    events.push({ label: 'Payment captured', at: payment.paid_at || createdTs, status: 'done' });
  } else if (payment.payment_status === 'verified') {
    events.push({ label: 'Payment authorized', at: payment.paid_at || createdTs, status: 'done' });
  }
  // Actual payout(s) once Razorpay has settled; otherwise an estimate.
  const settledLine = settlements.find((s) => s.type === 'payment');
  if (settledLine) {
    const net = Number(settledLine.credit) - Number(settledLine.debit);
    events.push({
      label: `Settled to bank · ${fmtINR(net)} (fee ${fmtINR(settledLine.fee)})${settledLine.settlement_utr ? ` · UTR ${settledLine.settlement_utr}` : ''}`,
      at: settledLine.settled_at,
      status: 'done',
    });
    settlements.filter((s) => s.type === 'refund').forEach((s) => {
      events.push({ label: `Refund ${fmtINR(s.debit || s.amount)} deducted from payout`, at: s.settled_at, status: 'done' });
    });
  } else if (payment.captured || raw?.captured) {
    const settleBy = new Date(new Date(payment.paid_at || createdTs).getTime() + 2 * 86400000).toISOString();
    events.push({ label: 'Settlement (to be processed)', at: settleBy, status: 'pending' });
  }
  if (payment.payment_status === 'refunded') {
    events.push({ label: 'Payment refunded', at: null, status: 'done' });
  }
  if (payment.payment_status === 'partially_refunded') {
    events.push({ label: 'Partial refund issued', at: null, status: 'done' });
  }

  return (
    <ol className="relative border-l-2 border-gray-200 ml-2 pl-5 space-y-3.5">
      {events.map((e, i) => (
        <li key={i} className="relative">
          <span className={`absolute -left-[27px] top-1 h-3.5 w-3.5 rounded-full ring-4 ring-white ${e.status === 'done' ? 'bg-green-500' : 'bg-gray-300'}`}></span>
          <p className="text-sm font-semibold text-gray-900">{e.label}</p>
          <p className="text-xs text-gray-500">{e.at ? fmtDate(e.at) : '—'}</p>
        </li>
      ))}
    </ol>
  );
}

function Sec({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wider font-bold text-gray-500 mb-2">{title}</p>
      <dl className="bg-gray-50 rounded-xl px-3 py-2 divide-y divide-gray-200">{children}</dl>
    </div>
  );
}
function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-2 text-sm">
      <dt className="text-gray-500 min-w-[110px]">{label}</dt>
      <dd className="font-medium text-gray-900 break-all min-w-0 flex-1">{value}</dd>
    </div>
  );
}

function RefundModal({
  payment, alreadyRefunded, onClose, onDone, onError,
}: {
  payment: Payment;
  alreadyRefunded: number;
  onClose: () => void;
  onDone: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const remaining = Number(payment.amount) - alreadyRefunded;
  const [amount, setAmount] = useState<string>(remaining.toFixed(2));
  const [reason, setReason] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0 || amt > remaining + 0.001) {
      onError(`Amount must be between ₹0.01 and ₹${remaining.toFixed(2)}`);
      return;
    }
    setBusy(true);
    try {
      const r = await fetch(`/api/admin/payments/${payment.id}/refund`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: amt, reason }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Refund failed');
      onDone(`Refund of ₹${amt} initiated successfully`);
    } catch (e: any) {
      onError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 z-[55] flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose}>
      <div className="bg-white w-full sm:max-w-md sm:rounded-2xl rounded-t-2xl p-5 sm:p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-xl font-extrabold text-gray-900 mb-1">Refund Payment</h2>
        <p className="text-sm text-gray-600 mb-4">
          Paid: <strong>{fmtINR(payment.amount)}</strong> · Already refunded: <strong>{fmtINR(alreadyRefunded)}</strong> · Refundable: <strong className="text-purple-700">{fmtINR(remaining)}</strong>
        </p>

        <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Refund amount (₹)</label>
        <div className="flex gap-2 mb-3">
          <input
            type="number" step="0.01" min="0.01" max={remaining}
            value={amount} onChange={(e) => setAmount(e.target.value)}
            className="flex-1 px-3 py-2.5 border-2 border-gray-200 rounded-lg focus:border-purple-500 outline-none"
          />
          <button type="button" onClick={() => setAmount(remaining.toFixed(2))}
                  className="px-3 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-xs font-bold">Full</button>
        </div>

        <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Reason</label>
        <textarea
          rows={3} value={reason} onChange={(e) => setReason(e.target.value)}
          placeholder="Why is this being refunded? (visible to your team)"
          className="w-full px-3 py-2.5 border-2 border-gray-200 rounded-lg focus:border-purple-500 outline-none mb-4"
        />

        <label className="flex items-start gap-2 text-sm mb-4">
          <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} className="mt-1" />
          <span className="text-gray-700">I confirm this refund. Razorpay will debit ₹{Number(amount).toLocaleString('en-IN')} from our settlement balance.</span>
        </label>

        <div className="flex gap-2">
          <button onClick={onClose} className="flex-1 px-4 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold">Cancel</button>
          <button
            onClick={submit}
            disabled={!confirm || busy}
            className="flex-1 px-4 py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {busy ? 'Processing…' : 'Refund Now'}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Fee, GST and net from Razorpay's payment data, plus bank references. */
function RazorpayCharges({ raw, amount, refunded }: { raw: any; amount: number; refunded: number }) {
  if (!raw || raw.fee == null) return null;
  const fee = Number(raw.fee || 0) / 100;
  const tax = Number(raw.tax || 0) / 100;
  const net = amount - fee - refunded;
  const acq = raw.acquirer_data || {};
  const refs: [string, string][] = [
    ['Bank ref (RRN)', acq.rrn],
    ['UPI transaction id', acq.upi_transaction_id],
    ['Bank transaction id', acq.bank_transaction_id],
    ['Auth code', acq.auth_code],
  ].filter(([, v]) => !!v) as [string, string][];
  const cell = 'min-w-0 px-3 py-2.5';
  const rs = (n: number) => '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
  return (
    <div className="overflow-hidden rounded-2xl border border-gray-200">
      <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-gray-100 bg-gray-50/70">
        <div className={cell}>
          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-gray-500">Paid</p>
          <p className="truncate text-sm font-semibold tabular-nums text-gray-900">{rs(amount)}</p>
        </div>
        <div className={cell}>
          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-gray-500">Razorpay fee</p>
          <p className="truncate text-sm font-semibold tabular-nums text-gray-900">−{rs(fee - tax)}</p>
        </div>
        <div className={`${cell} border-t border-gray-100 sm:border-t-0`}>
          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-gray-500">GST on fee</p>
          <p className="truncate text-sm font-semibold tabular-nums text-gray-900">−{rs(tax)}</p>
        </div>
        <div className={`${cell} border-t border-gray-100 sm:border-t-0 bg-emerald-50/70`}>
          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-emerald-700">You keep</p>
          <p className="truncate text-sm font-semibold tabular-nums text-emerald-800">{rs(net)}</p>
        </div>
      </div>
      {(refs.length > 0 || raw.international || refunded > 0) && (
        <div className="space-y-1.5 border-t border-gray-100 px-3 py-2.5 text-xs">
          {refunded > 0 && <p className="text-gray-500">“You keep” is after {fmtINR(refunded)} refunded. Razorpay doesn't return its fee on refunds.</p>}
          {raw.international && <p className="font-medium text-amber-700">International card{raw.card?.country ? ` (${raw.card.country})` : ''}: higher fee and higher dispute risk.</p>}
          {refs.map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-3">
              <span className="text-gray-500">{k}</span>
              <span className="truncate font-mono text-gray-700">{v}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
