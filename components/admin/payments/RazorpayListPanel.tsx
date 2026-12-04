'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ExternalLink, RefreshCcw, XCircle, Undo2, ShieldAlert, CalendarDays, Clock, Zap, CheckCircle2, IndianRupee, AlertTriangle } from 'lucide-react';
import { Bone } from '@/components/ui/Skeleton';
import { ui, Badge, CardState, Segmented, StatCard, SearchBox, fmtINR, fmtUnix, type Tone } from './ui';

/**
 * Refunds and Disputes tabs. Both read straight from Razorpay, link each row to
 * our booking where we know it, and share one layout: headline numbers, a
 * filter bar, a table on desktop and a card list on phones.
 */

type Ours = { id: string; booking_id: string | null; customer: string | null; trip: string | null } | null;

interface Column<T> {
  head: string;
  align?: 'right';
  /** Only shown on large screens (keeps tablets from scrolling sideways). */
  wide?: boolean;
  cell: (row: T) => ReactNode;
}

interface Stat {
  k: string;
  v: string;
  n: string;
  tone?: 'warn' | 'bad';
  icon: ReactNode;
  accent: Tone;
  /** Clicking the card switches to this view. */
  view?: string;
}

interface Config<T> {
  endpoint: string;
  key: string; // response field holding the rows
  title: string;
  sub: string;
  emptyTitle: string;
  emptySub: string;
  icon: ReactNode;
  views: { value: string; label: string; match: (row: T) => boolean }[];
  search: (row: T) => string;
  stats: (rows: T[]) => Stat[];
  columns: Column<T>[];
  mobile: (row: T) => { title: string; sub: string; amount: string; badge: ReactNode; meta: string };
  razorpayUrl: (row: T) => string;
  ours: (row: T) => Ours;
  rowId: (row: T) => string;
}

function ListPanel<T>({ cfg }: { cfg: Config<T> }) {
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [view, setView] = useState(cfg.views[0].value);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const r = await fetch(cfg.endpoint, { cache: 'no-store' });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Could not load from Razorpay');
      setRows(j[cfg.key] || []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [cfg.endpoint, cfg.key]);
  useEffect(() => { load(); }, [load]);

  const counts = useMemo(() => Object.fromEntries(cfg.views.map((v) => [v.value, rows.filter(v.match).length])), [rows, cfg.views]);
  const shown = useMemo(() => {
    const m = cfg.views.find((v) => v.value === view)?.match || (() => true);
    const s = q.trim().toLowerCase();
    return rows.filter((r) => m(r) && (!s || cfg.search(r).toLowerCase().includes(s)));
  }, [rows, view, q, cfg]);
  const stats = cfg.stats(rows);

  const Actions = ({ row }: { row: T }) => {
    const o = cfg.ours(row);
    return (
      <div className="flex items-center justify-end gap-1">
        {o?.booking_id && (
          <Link href={`/admin/bookings/${o.booking_id}`} className="rounded-md px-2 py-1 text-xs font-medium text-purple-700 hover:bg-purple-50">Booking</Link>
        )}
        <a href={cfg.razorpayUrl(row)} target="_blank" rel="noopener noreferrer" className="rounded-md p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700" aria-label="Open in Razorpay" title="Open in Razorpay">
          <ExternalLink className="h-4 w-4" />
        </a>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        {stats.map((c) => (
          <StatCard
            key={c.k} label={c.k} value={c.v} loading={loading}
            icon={c.icon} tone={c.accent}
            sub={<span className={c.tone === 'bad' ? 'text-red-600' : c.tone === 'warn' ? 'text-amber-700' : undefined}>{c.n}</span>}
            onClick={c.view ? () => setView(view === c.view ? cfg.views[0].value : c.view!) : undefined}
            active={!!c.view && view === c.view}
          />
        ))}
      </div>

      <div className={`${ui.card} overflow-hidden`}>
        {/* Search, status switch and refresh in one row */}
        <div className={ui.bar}>
          <SearchBox value={q} onChange={setQ} placeholder="Search customer, trip, payment ID" className="w-full md:w-auto md:flex-1 md:min-w-[200px]" />
          <div className="min-w-0 flex-1 md:flex-none">
            <Segmented value={view} onChange={setView} items={cfg.views.map((v) => ({ value: v.value, label: v.label, count: counts[v.value] }))} />
          </div>
          <button onClick={load} disabled={loading} className={ui.iconBtn} title="Refresh" aria-label="Refresh">
            <RefreshCcw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
        <p className="border-b border-gray-200 px-3 sm:px-4 py-1.5 text-[11px] text-gray-500">{cfg.sub}</p>

        {loading ? (
          <div className="divide-y divide-gray-100">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center justify-between gap-4 px-4 py-4">
                <div className="space-y-2"><Bone className="h-3.5 w-40" /><Bone className="h-3 w-28" tone="soft" /></div>
                <Bone className="h-5 w-16 rounded-full" tone="soft" />
              </div>
            ))}
          </div>
        ) : error ? (
          <CardState icon={<XCircle className="h-5 w-5" />} title="Couldn't load from Razorpay" sub={error} action={<button onClick={load} className={ui.btn}>Try again</button>} />
        ) : shown.length === 0 ? (
          <CardState icon={cfg.icon} title={rows.length === 0 ? cfg.emptyTitle : 'Nothing matches'} sub={rows.length === 0 ? cfg.emptySub : 'Try another filter or search.'} />
        ) : (
          <>
            <div className="hidden lg:block overflow-x-auto">
              <table className={ui.table}>
                <thead className={ui.thead}>
                  <tr>
                    {cfg.columns.map((c) => <th key={c.head} className={`${ui.th} ${c.align === 'right' ? 'text-right' : ''} ${c.wide ? 'hidden xl:table-cell' : ''}`}>{c.head}</th>)}
                    <th className={ui.th}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => (
                    <tr key={cfg.rowId(r)} className={ui.tr}>
                      {cfg.columns.map((c) => <td key={c.head} className={`${c.align === 'right' ? ui.num : ui.td} ${c.wide ? 'hidden xl:table-cell' : ''}`}>{c.cell(r)}</td>)}
                      <td className={`${ui.td} w-px`}><Actions row={r} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="lg:hidden divide-y divide-gray-100">
              {shown.map((r) => {
                const m = cfg.mobile(r);
                return (
                  <li key={cfg.rowId(r)} className="px-4 py-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-gray-900">{m.title}</p>
                        <p className="truncate text-xs text-gray-500">{m.sub}</p>
                      </div>
                      <p className="flex-shrink-0 text-sm font-semibold tabular-nums text-gray-900">{m.amount}</p>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        {m.badge}
                        <span className="truncate text-xs text-gray-500">{m.meta}</span>
                      </div>
                      <Actions row={r} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}

const NOT_OURS = 'Not from the website';
const Who = ({ ours, fallback, paymentId }: { ours: Ours; fallback: string; paymentId: string }) => (
  <>
    <p className={`max-w-[16rem] truncate font-medium ${ours ? 'text-gray-900' : 'text-gray-500'}`}>{ours ? ours.customer || '—' : NOT_OURS}</p>
    <p className="max-w-[16rem] truncate text-xs text-gray-500">{ours ? ours.trip || fallback : paymentId}</p>
  </>
);

// ───────────── Refunds ─────────────
interface RRefund {
  id: string; payment_id: string; amount: number; status: string; speed: string | null;
  arn: string | null; reason: string | null; created_at: number; ours: Ours;
}
const REFUND_STATUS: Record<string, { label: string; tone: Tone }> = {
  processed: { label: 'Refunded', tone: 'green' },
  pending: { label: 'Processing', tone: 'amber' },
  created: { label: 'Processing', tone: 'amber' },
  failed: { label: 'Failed', tone: 'red' },
};
const refundBadge = (s: string) => { const b = REFUND_STATUS[s] || { label: s, tone: 'gray' as Tone }; return <Badge tone={b.tone}>{b.label}</Badge>; };
const speedLabel = (s: string | null) => (s === 'instant' || s === 'optimum' ? 'Instant' : s === 'normal' ? '5–7 days' : '—');

const sumBy = <T,>(rows: T[], f: (r: T) => number) => rows.reduce((s, r) => s + f(r), 0);

const REFUNDS: Config<RRefund> = {
  endpoint: '/api/admin/razorpay/refunds',
  key: 'refunds',
  title: 'Refunds',
  sub: 'Every refund on Razorpay, latest 100. The bank reference (ARN) helps customers trace it.',
  emptyTitle: 'No refunds yet',
  emptySub: 'Refunds you issue from a payment show up here with their status.',
  icon: <Undo2 className="h-5 w-5" />,
  views: [
    { value: 'all', label: 'All', match: () => true },
    { value: 'processing', label: 'Processing', match: (r) => r.status === 'pending' || r.status === 'created' },
    { value: 'done', label: 'Refunded', match: (r) => r.status === 'processed' },
    { value: 'failed', label: 'Failed', match: (r) => r.status === 'failed' },
  ],
  search: (r) => [r.ours?.customer, r.ours?.trip, r.payment_id, r.id, r.arn, r.reason].join(' '),
  stats: (rows) => {
    const month = new Date(); month.setDate(1); month.setHours(0, 0, 0, 0);
    const m = rows.filter((r) => r.created_at * 1000 >= month.getTime() && r.status !== 'failed');
    const proc = rows.filter((r) => r.status === 'pending' || r.status === 'created');
    const failed = rows.filter((r) => r.status === 'failed');
    return [
      { k: 'Refunded this month', v: fmtINR(sumBy(m, (r) => r.amount)), n: `${m.length} refund${m.length === 1 ? '' : 's'}`, icon: <CalendarDays className="h-4 w-4" />, accent: 'purple' },
      { k: 'Processing', v: fmtINR(sumBy(proc, (r) => r.amount)), n: `${proc.length} on the way`, tone: proc.length ? 'warn' : undefined, icon: <Clock className="h-4 w-4" />, accent: 'amber', view: 'processing' },
      { k: 'Failed', v: String(failed.length), n: failed.length ? 'Needs a retry' : 'None', tone: failed.length ? 'bad' : undefined, icon: <XCircle className="h-4 w-4" />, accent: 'red', view: 'failed' },
      { k: 'Instant refunds', v: String(rows.filter((r) => speedLabel(r.speed) === 'Instant').length), n: `Of ${rows.length} refund${rows.length === 1 ? '' : 's'}`, icon: <Zap className="h-4 w-4" />, accent: 'blue' },
    ];
  },
  columns: [
    { head: 'Customer', cell: (r) => <Who ours={r.ours} fallback={r.reason || r.payment_id} paymentId={r.payment_id} /> },
    { head: 'Amount', align: 'right', cell: (r) => <span className="font-semibold text-gray-900">{fmtINR(r.amount)}</span> },
    { head: 'Status', cell: (r) => refundBadge(r.status) },
    { head: 'Speed', wide: true, cell: (r) => <span className="text-gray-600">{speedLabel(r.speed)}</span> },
    { head: 'Bank ref (ARN)', wide: true, cell: (r) => <span className={ui.mono}>{r.arn || '—'}</span> },
    { head: 'Date', cell: (r) => <span className="whitespace-nowrap text-gray-600">{fmtUnix(r.created_at)}</span> },
  ],
  mobile: (r) => ({
    title: r.ours ? r.ours.customer || '—' : NOT_OURS,
    sub: r.ours ? r.ours.trip || r.reason || '—' : r.payment_id,
    amount: fmtINR(r.amount),
    badge: refundBadge(r.status),
    meta: `${fmtUnix(r.created_at, false)} · ${speedLabel(r.speed)}`,
  }),
  razorpayUrl: (r) => `https://dashboard.razorpay.com/app/refunds/${r.id}`,
  ours: (r) => r.ours,
  rowId: (r) => r.id,
};

// ───────────── Disputes ─────────────
interface RDispute {
  id: string; payment_id: string; amount: number; amount_deducted: number; status: string;
  phase: string | null; reason: string | null; respond_by: number | null; created_at: number; ours: Ours;
}
const DISPUTE_STATUS: Record<string, { label: string; tone: Tone }> = {
  open: { label: 'Action needed', tone: 'red' },
  under_review: { label: 'Under review', tone: 'amber' },
  won: { label: 'Won', tone: 'green' },
  lost: { label: 'Lost', tone: 'gray' },
  closed: { label: 'Closed', tone: 'gray' },
};
const disputeBadge = (s: string) => { const b = DISPUTE_STATUS[s] || { label: s, tone: 'gray' as Tone }; return <Badge tone={b.tone}>{b.label}</Badge>; };
const dueIn = (t: number | null) => {
  if (!t) return '—';
  const days = Math.ceil((t * 1000 - Date.now()) / 86400000);
  return days < 0 ? 'Deadline passed' : days === 0 ? 'Due today' : `${days} day${days === 1 ? '' : 's'} left`;
};

const DISPUTES: Config<RDispute> = {
  endpoint: '/api/admin/razorpay/disputes',
  key: 'disputes',
  title: 'Disputes',
  sub: "Chargebacks raised by customers' banks. Respond in Razorpay before the deadline or the money is taken back.",
  emptyTitle: 'No disputes',
  emptySub: "Good news: no customer's bank has disputed a payment.",
  icon: <ShieldAlert className="h-5 w-5" />,
  views: [
    { value: 'all', label: 'All', match: () => true },
    { value: 'open', label: 'Action needed', match: (d) => d.status === 'open' },
    { value: 'review', label: 'Under review', match: (d) => d.status === 'under_review' },
    { value: 'closed', label: 'Closed', match: (d) => ['won', 'lost', 'closed'].includes(d.status) },
  ],
  search: (d) => [d.ours?.customer, d.ours?.trip, d.payment_id, d.id, d.reason].join(' '),
  stats: (rows) => {
    const open = rows.filter((d) => d.status === 'open');
    const soon = open.filter((d) => d.respond_by && d.respond_by * 1000 - Date.now() < 3 * 86400000);
    return [
      { k: 'Action needed', v: String(open.length), n: soon.length ? `${soon.length} due within 3 days` : 'Nothing urgent', tone: soon.length ? 'bad' : open.length ? 'warn' : undefined, icon: <AlertTriangle className="h-4 w-4" />, accent: 'red', view: 'open' },
      { k: 'Amount disputed', v: fmtINR(sumBy(rows.filter((d) => ['open', 'under_review'].includes(d.status)), (d) => d.amount)), n: 'Open + under review', icon: <IndianRupee className="h-4 w-4" />, accent: 'amber', view: 'review' },
      { k: 'Won', v: String(rows.filter((d) => d.status === 'won').length), n: 'Money kept', icon: <CheckCircle2 className="h-4 w-4" />, accent: 'green' },
      { k: 'Lost', v: fmtINR(sumBy(rows.filter((d) => d.status === 'lost'), (d) => d.amount_deducted || d.amount)), n: 'Taken back', icon: <XCircle className="h-4 w-4" />, accent: 'gray' },
    ];
  },
  columns: [
    { head: 'Customer', cell: (d) => <Who ours={d.ours} fallback={d.payment_id} paymentId={d.payment_id} /> },
    { head: 'Amount', align: 'right', cell: (d) => <span className="font-semibold text-gray-900">{fmtINR(d.amount)}</span> },
    { head: 'Status', cell: (d) => disputeBadge(d.status) },
    { head: 'Reason', wide: true, cell: (d) => <span className="block max-w-[14rem] truncate text-gray-600" title={d.reason || ''}>{d.reason || '—'}</span> },
    { head: 'Respond by', cell: (d) => (
      <span className={`whitespace-nowrap ${d.status === 'open' ? 'font-medium text-red-600' : 'text-gray-600'}`}>
        {d.respond_by ? fmtUnix(d.respond_by, false) : '—'}
        {d.status === 'open' && d.respond_by ? <span className="block text-xs font-normal">{dueIn(d.respond_by)}</span> : null}
      </span>
    ) },
  ],
  mobile: (d) => ({
    title: d.ours ? d.ours.customer || '—' : NOT_OURS,
    sub: d.reason || d.ours?.trip || d.payment_id,
    amount: fmtINR(d.amount),
    badge: disputeBadge(d.status),
    meta: d.status === 'open' ? dueIn(d.respond_by) : fmtUnix(d.created_at, false),
  }),
  razorpayUrl: (d) => `https://dashboard.razorpay.com/app/disputes/${d.id}`,
  ours: (d) => d.ours,
  rowId: (d) => d.id,
};

export function RefundsPanel() { return <ListPanel cfg={REFUNDS} />; }
export function DisputesPanel() { return <ListPanel cfg={DISPUTES} />; }
