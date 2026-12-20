'use client';

import { useCurvePath } from './Motion';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Wallet, PiggyBank, Filter, Trophy, CreditCard, Users, Flame, ArrowRight } from 'lucide-react';
import { Card, CardHeader, inr, inrShort, fmtDay } from './utils';

type SeriesPoint = { day: string; end?: string; collected: number; bookings: number; users: number };

const spanLabel = (point: SeriesPoint) => point.end && point.end !== point.day
  ? fmtDay(point.day) + ' – ' + fmtDay(point.end) : fmtDay(point.day, true);

export function RevenueCard({ pending, collected, dayCount, bucketDays, series, prevSeries, avgBookingValue, rangeLabel }: {
  pending: boolean; collected: number; dayCount: number; bucketDays: number; series: SeriesPoint[]; prevSeries: number[]; avgBookingValue: number; rangeLabel: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const cur = series.map((s) => s.collected || 0);
  const prev = series.map((_, i) => prevSeries[i] || 0);
  const W = 600, H = 170, P = 6;
  const max = Math.max(...cur, ...prev, 1) * 1.1;
  const x = (i: number) => (series.length <= 1 ? W / 2 : (i / (series.length - 1)) * W);
  const y = (v: number) => H - P - (v / max) * (H - 2 * P);
  const curve = useCurvePath(cur.map(y), W, H - P);
  const comparison = useCurvePath(prev.map(y), W, H - P);
  const moving = curve.moving || comparison.moving;
  useEffect(() => setHover(null), [pending, series]);
  const best = cur.indexOf(Math.max(...cur));
  const h = !moving && !pending && hover != null ? series[hover] : null;
  const tickCount = Math.min(7, series.length);
  const ticks = Array.from({ length: tickCount }, (_, i) =>
    Math.round(i * (series.length - 1) / Math.max(1, tickCount - 1)));

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col gap-4 px-4 pt-4 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between sm:px-5">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900"><Wallet size={16} className="text-emerald-500" />Collections</h2>
          <p className="mt-1 text-xs text-slate-500">{rangeLabel} · {bucketDays > 1 ? bucketDays + '-day groups' : 'daily'} · IST</p>
        </div>
        <div className="grid grid-cols-3 divide-x divide-slate-100 rounded-xl bg-slate-50/80 py-2 sm:flex sm:gap-5 sm:divide-x-0 sm:bg-transparent sm:py-0 sm:text-right">
          <MiniFigure label="Per day" value={inrShort(dayCount ? collected / dayCount : 0)} />
          <MiniFigure label={bucketDays > 1 ? "Best group" : "Best day"} value={cur[best] > 0 ? inrShort(cur[best]) : '—'} sub={cur[best] > 0 ? spanLabel(series[best]) : undefined} />
          <MiniFigure label="Avg booking" value={inrShort(avgBookingValue)} />
        </div>
      </div>

      <div className="relative px-2 pb-2 pt-3">
        {series.length < 2 && !moving ? (
          <div className="flex items-center justify-center gap-4 py-5 text-xs text-slate-500">Current {inr(collected)} · Previous {inr(prev[0] || 0)}</div>
        ) : (
          <><div className="pointer-events-none absolute left-3 top-3 text-[10px] text-slate-500">{inrShort(max)}</div>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            className="block h-[170px] w-full cursor-crosshair rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
            tabIndex={0}
            role="slider"
            aria-label={bucketDays > 1 ? "Grouped collections" : "Daily collections"}
            aria-valuemin={1} aria-valuemax={Math.max(1, series.length)}
            aria-valuenow={Math.min(series.length, (hover ?? series.length - 1) + 1)}
            aria-valuetext={series.length ? spanLabel(series[hover ?? series.length - 1] || series[series.length - 1]) + ', ' + inr(cur[hover ?? series.length - 1] || 0) : undefined}
            onFocus={() => setHover(series.length - 1)}
            onBlur={() => setHover(null)}
            onKeyDown={e => {
              if (moving || pending || !series.length) return;
              const last = series.length - 1;
              const index = hover ?? last;
              switch (e.key) {
                case 'ArrowLeft': case 'ArrowDown': setHover(Math.max(0, index - 1)); break;
                case 'ArrowRight': case 'ArrowUp': setHover(Math.min(last, index + 1)); break;
                case 'Home': setHover(0); break;
                case 'End': setHover(last); break;
                case 'Escape': setHover(null); break;
                default: return;
              }
              e.preventDefault();
            }}
            onPointerMove={(e) => {
              if (pending || moving || series.length < 2) return;
              const r = (e.currentTarget as SVGElement).getBoundingClientRect();
              setHover(Math.max(0, Math.min(series.length - 1, Math.round(((e.clientX - r.left) / r.width) * (series.length - 1)))));
            }}
            onPointerLeave={() => setHover(null)}
            style={{ touchAction: 'pan-y' }}
          >
            <defs>
              <linearGradient id="revFill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#10B981" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[0.33, 0.66].map((g) => <line key={g} x1="0" x2={W} y1={H * g} y2={H * g} stroke="currentColor" className="text-slate-400" strokeOpacity=".2" vectorEffect="non-scaling-stroke" />)}
            <path d={comparison.d} fill="none" stroke="#94A3B8" strokeOpacity=".75" strokeWidth="1.5" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
            <path d={`${curve.d} L${W},${H} L0,${H} Z`} fill="url(#revFill)" />
            <path d={curve.d} fill="none" stroke="#10B981" strokeWidth="2.25" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            {h && hover != null && <line x1={x(hover)} x2={x(hover)} y1="0" y2={H} stroke="#94A3B8" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />}
          </svg></>
        )}
        {h && hover != null && series.length >= 2 && (
          <>
          <div className="pointer-events-none absolute z-10 w-36 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg"
            style={{ left: `clamp(4px, calc(${x(hover) / W * 100}% - 72px), 100% - 148px)`, top: y(cur[hover]) < 85 ? 102 : 10 }}>
            <div className="text-[11px] font-medium text-slate-500">{spanLabel(h)}</div>
            <div className="my-0.5 font-bold text-emerald-600">{inr(h.collected)}</div>
            <div className="text-[11px] text-slate-500">Prior {inr(prev[hover])}</div>
          </div>
          <span
            className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-emerald-500 shadow"
            style={{ left: `calc(0.5rem + (100% - 1rem) * ${x(hover) / W})`, top: `calc(0.75rem + 170px * ${y(cur[hover]) / H})` }}
          />
          </>
        )}
        {series.length > 1 && <><div className="relative mt-1 h-3 text-[10px] text-slate-400">
          {ticks.map((i, index) => (
            <span key={series[i].day} style={{ left: x(i) / W * 100 + '%', transform: 'translateX(' + (index === 0 ? 0 : index === ticks.length - 1 ? -100 : -50) + '%)' }}
              className={'absolute whitespace-nowrap ' + (index % 2 && index !== ticks.length - 1 ? 'hidden sm:block' : '')}>{fmtDay(index === ticks.length - 1 ? series[i].end : series[i].day)}</span>
          ))}
        </div>
        <div className="mt-2 flex gap-4 px-3 text-[11px] text-slate-500">
          <span className="flex items-center gap-1.5"><i className="h-0.5 w-4 rounded bg-emerald-500" />This period</span>
          <span className="flex items-center gap-1.5"><i className="h-0 w-4 border-t-2 border-dashed border-slate-300" />Period before</span>
        </div></>}
      </div>
    </Card>
  );
}

function MiniFigure({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="min-w-0 px-1.5 sm:px-0">
      <p className="truncate text-[10px] font-medium uppercase tracking-wider text-slate-400">{label}</p>
      <p className="text-sm font-semibold text-slate-800">{value}</p>
      {sub && <p className="text-[10px] text-slate-400">{sub}</p>}
    </div>
  );
}



function Meter({ percent, color = 'var(--dash-brand)' }: { percent: number; color?: string }) {
  return <div className="mt-1.5 h-1.5 overflow-hidden rounded-full" style={{ background: 'var(--dash-track)' }} aria-hidden>
    <div data-meter className="h-full origin-left rounded-full" style={{ background: color, transform: 'scaleX(' + Math.max(0, Math.min(1, percent / 100)) + ')' }} />
  </div>;
}

export function MoneyHealth({ collected, outstanding, outstandingBookings, partnerCommission, partnersOweYou, youOwePartners, refunded, pendingBalance }: {
  collected: number; outstanding: number; outstandingBookings: number; partnerCommission: number;
  partnersOweYou: number; youOwePartners: number; refunded: number; pendingBalance: number;
}) {
  const expected = collected + outstanding;
  const percent = expected > 0 ? collected * 100 / expected : 0;
  return (
    <Card>
      <CardHeader icon={<PiggyBank size={16} />} title="Payment collection" right={<span className="text-xs text-slate-500">All time</span>} />
      <div className="space-y-3 p-4 text-xs text-slate-600">
        <div>
          <p className="flex justify-between gap-2">Collected after refunds <strong className="text-emerald-700">{inr(collected)}</strong></p>
          <Meter percent={percent} color="var(--dash-success)" />
          <p className="mt-1.5 text-[11px] text-slate-500">{expected ? Math.round(percent) + '% collected' : 'No payments due'} · Active direct bookings</p>
        </div>
        <Link href="/admin/bookings?sort=due_desc" className="flex items-center justify-between gap-2 rounded-lg bg-amber-50 p-2 font-semibold text-amber-700">
          <span>Outstanding · {outstandingBookings} bookings</span><span className="flex items-center gap-1">{inr(outstanding)} <ArrowRight size={13} /></span>
        </Link>
        {pendingBalance > 0 && <p className="flex justify-between">Of which pending bookings <b>{inr(pendingBalance)}</b></p>}
        {refunded > 0 && <p className="flex justify-between">Refunds deducted <b>{inr(refunded)}</b></p>}
        <Link href="/admin/partners" className="block space-y-2 border-t border-slate-100 pt-3 hover:text-violet-600">
          <p className="flex justify-between">Partner margin <b>{inr(partnerCommission)}</b></p>
          {partnersOweYou > 0 && <p className="flex justify-between">Partners owe you <b>{inr(partnersOweYou)}</b></p>}
          {youOwePartners > 0 && <p className="flex justify-between">You owe partners <b>{inr(youOwePartners)}</b></p>}
        </Link>
      </div>
    </Card>
  );
}

export type Pipeline = { pending: number; seatLocked: number; confirmed: number; completed: number; referred: number; cancelled: number; total: number };

export function BookingFunnel({ pipeline: p }: { pipeline: Pipeline }) {
  const confirmed = p.confirmed + p.completed;
  const stages = [
    { name: 'Started', count: p.total },
    { name: 'Seat secured or confirmed', count: p.seatLocked + confirmed },
    { name: 'Confirmed or completed', count: confirmed },
  ];
  return <Card>
    <CardHeader icon={<Filter size={16} />} title="Booking funnel" />
    {p.total ? <div className="space-y-3 p-4 text-xs text-slate-600">
      {stages.map(({ name, count }, i) => {
        const percent = count * 100 / p.total;
        return <div key={name}>
          <p className="flex justify-between gap-2"><span>{name}</span><b className="shrink-0 text-slate-900">{count} · {Math.round(percent)}%</b></p>
          <Meter percent={percent} color={i === 2 ? 'var(--dash-success)' : undefined} />
        </div>;
      })}
      <p className="border-t border-slate-100 pt-3 text-[11px]">Pending {p.pending} · Referred {p.referred} · Cancelled / rejected {p.cancelled}</p>
    </div> : <p className="p-4 text-xs text-slate-500">No bookings started in this period.</p>}
  </Card>;
}

export type TopTrip = { tripId: string; title: string; cover: string | null; bookings: number; travellers: number; collected: number; due: number };

export function TopTrips({ trips }: { trips: TopTrip[] }) {
  const max = Math.max(1, ...trips.map(t => t.collected));
  return <Card>
    <CardHeader icon={<Trophy size={16} />} title="Top trips by collection" right={<Link href="/admin/trips" className="text-xs text-violet-600">All trips</Link>} />
    {trips.length === 0 && <p className="p-4 text-xs text-slate-500">No sales in this period.</p>}
    <ol className="divide-y divide-slate-100">
      {trips.map((t, i) => <li key={t.tripId}>
        <Link href={'/admin/trips/' + t.tripId} className="block px-4 py-2.5 text-xs hover:bg-slate-50">
          <div className="flex gap-2 font-semibold text-slate-900"><span className="text-slate-500">{i+1}</span>
            <span title={t.title} className="min-w-0 flex-1 truncate">{t.title}</span><span title={inr(t.collected)}>{inrShort(t.collected)}</span></div>
          <p className="mt-0.5 text-[11px] text-slate-500">{t.bookings} booking{t.bookings === 1 ? '' : 's'} · {t.travellers} traveller{t.travellers === 1 ? '' : 's'}</p>
          <Meter percent={100 * t.collected / max} />
        </Link>
      </li>)}
    </ol>
  </Card>;
}

export type MixRow = { method: string; amount: number; count: number };
const MIX_HEX: Record<string, string> = { Online: '#8B5CF6', UPI: '#10B981', Cash: '#F59E0B', Bank: '#0EA5E9', Wallet: '#EC4899', Other: '#CBD5E1' };

export function PaymentMethods({ mix }: { mix: MixRow[] }) {
  const total = mix.reduce((s, r) => s + r.amount, 0);
  const count = mix.reduce((s, r) => s + r.count, 0);
  return <Card>
    <CardHeader icon={<CreditCard size={16} />} title="Payment methods" right={<span className="text-xs text-slate-500">{count} payment{count === 1 ? '' : 's'}</span>} />
    <div className="space-y-3 p-4 text-xs text-slate-600">
      {!total && <p>No verified payments in this period.</p>}
      {total > 0 && mix.length > 1 && <div className="flex h-2 overflow-hidden rounded-full" aria-hidden>
        {mix.map(r => <div key={r.method} style={{ width: r.amount * 100 / total + '%', background: MIX_HEX[r.method] }} />)}
      </div>}
      {total > 0 && mix.map(r => <div key={r.method} className="flex items-center gap-2">
        <i className="h-2 w-2 rounded-full" style={{ background: MIX_HEX[r.method] }} />
        {r.method} · {r.count}<strong className="ml-auto text-slate-900">{inr(r.amount)}</strong>
        <span>{Math.round(100 * r.amount / total)}%</span>
      </div>)}
    </div>
  </Card>;
}

export function AudienceCard({ totalUsers, verifiedUsers, series }: {
  totalUsers: number; verifiedUsers: number; series: SeriesPoint[];
}) {
  const vals = series.map((s) => s.users || 0);
  const max = Math.max(...vals, 1);
  const vPct = totalUsers > 0 ? Math.round((verifiedUsers / totalUsers) * 100) : 0;
  return (
    <Card className="flex w-full flex-col overflow-hidden">
      <CardHeader icon={<Users className="h-4 w-4" />} title="Audience" right={<Link href="/admin/users" className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-violet-600 transition hover:bg-violet-50 hover:text-violet-700">Users <ArrowRight className="h-3 w-3" /></Link>} />
      <div className="flex flex-1 flex-col px-4 py-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500">Total users</p>
            <p className="text-xl font-bold text-slate-900">{totalUsers.toLocaleString('en-IN')}</p>
          </div>
          <div className="w-32 shrink-0 text-right sm:w-36">
            <p className="text-[11px] text-slate-500"><b className="font-semibold text-slate-800">{verifiedUsers.toLocaleString('en-IN')}</b> verified</p>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-sky-100"><div className="h-full rounded-full bg-sky-500" style={{ width: `${vPct}%` }} /></div>
            <p className="mt-1 text-[11px] text-slate-500">{vPct}% email-verified</p>
          </div>
        </div>
        <div className="mt-3 flex h-16 items-end gap-px">
          {vals.map((v, i) => (
            <div key={i} className="group relative flex h-full min-w-0 flex-1 items-end" title={`${spanLabel(series[i])}: ${v} sign-up${v === 1 ? '' : 's'}`}>
              <div data-audience-bar className="mx-auto w-full max-w-[22px] rounded-full bg-sky-400/80 transition-colors group-hover:bg-sky-600" style={{ height: `${(v / max) * 100}%`, opacity: v > 0 ? 1 : 0.25 }} />
            </div>
          ))}
        </div>
        {series.length > 0 && <p className="mt-1 flex justify-between text-[11px] text-slate-500"><span>{fmtDay(series[0].day)}</span>Sign-ups<span>{fmtDay(series[series.length - 1].end)}</span></p>}
      </div>
    </Card>
  );
}

/* ───────────────────────── When people book (heatmap) ───────────────────────── */

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const BLOCKS = ['12a', '3a', '6a', '9a', '12p', '3p', '6p', '9p'];

export function BookingHeatmap({ heat }: { heat: number[][] }) {
  const [cell, setCell] = useState<number | null>(null);
  const flat = heat.flat();
  const describe = (i: number) => DAYS[Math.floor(i / 8)] + ' ' + BLOCKS[i % 8] + '–' + BLOCKS[(i + 1) % 8] + ' IST · ' + flat[i] + (flat[i] === 1 ? ' start' : ' starts');
  const max = Math.max(...flat, 1);
  const total = flat.reduce((a, b) => a + b, 0);
  let peak = { d: 0, b: 0, v: -1 };
  heat.forEach((row, d) => row.forEach((v, b) => { if (v > peak.v) peak = { d, b, v }; }));
  const clearPeak = total >= 10 && peak.v >= 2 && flat.filter(v => v === peak.v).length === 1;
  const shade = (v: number) => 'var(--dash-heat-' + (v ? Math.ceil(v * 4 / max) : 0) + ')';

  return (
    <Card className="flex w-full flex-col overflow-hidden">
      <CardHeader icon={<Flame className="h-4 w-4" />} title="Booking starts" right={<span className="text-[11px] text-slate-400">India time</span>} />
      <div className="flex flex-1 flex-col px-4 py-4">
        {total === 0 ? (
          <p className="flex flex-1 items-center justify-center py-8 text-xs text-slate-400">No bookings in this range</p>
        ) : (
          <>
            <p className="mb-3 text-[13px] text-slate-600">
              {cell !== null ? describe(cell) : clearPeak ? <strong>Peak · {DAYS[peak.d]} {BLOCKS[peak.b]}–{BLOCKS[(peak.b + 1) % 8]} ({peak.v})</strong> : total + ' starts · No clear peak'}
            </p>
            <div className="grid grid-cols-[2rem_repeat(8,minmax(0,1fr))] gap-[3px] rounded-md sm:gap-1"
              role="slider" aria-label="Booking starts by weekday and time" tabIndex={0}
              aria-valuemin={0} aria-valuemax={flat.length - 1} aria-valuenow={cell ?? 0} aria-valuetext={describe(cell ?? 0)}
              onPointerLeave={() => setCell(null)} onFocus={() => setCell(0)} onBlur={() => setCell(null)}
              onKeyDown={event => {
                const steps: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: -8, ArrowDown: 8 };
                if (event.key === 'Escape') { setCell(null); return; }
                if (!(event.key in steps)) return;
                event.preventDefault();
                setCell(i => Math.min(flat.length - 1, Math.max(0, (i ?? 0) + steps[event.key])));
              }}>
              <span />
              {BLOCKS.map((b) => <span key={b} className="text-center text-[9px] text-slate-400">{b}</span>)}
              {heat.map((row, d) => (
                <div key={d} className="contents">
                  <span className="self-center text-[10px] font-medium text-slate-500">{DAYS[d]}</span>
                  {row.map((v, b) => (
                    <div
                      key={b}
                      onPointerEnter={() => setCell(d * 8 + b)}
                      onPointerDown={() => setCell(d * 8 + b)}
                      className={'h-5 rounded-[4px] ' + (cell === d * 8 + b ? 'ring-2 ring-violet-400' : '')}
                      style={{ background: shade(v) }}
                    />
                  ))}
                </div>
              ))}
            </div>
            <div className="mt-3 flex items-center justify-end gap-1.5 text-[10px] text-slate-400">
              0
              {[0,1,2,3,4].map(level => <i key={level} className="h-2.5 w-4 rounded-sm" style={{ background: 'var(--dash-heat-' + level + ')' }} />)}
              {max} start{max === 1 ? '' : 's'}
            </div>
          </>
        )}
      </div>
    </Card>
  );
}
