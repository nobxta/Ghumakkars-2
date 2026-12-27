'use client';

import { type KeyboardEvent, useEffect, useId, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { inr, inrShort, fmtDay } from '@/components/admin/dashboard/utils';
import { Count, EXPO, IN_OUT, num } from './ui';

export interface Point { day: string; end: string; collected: number; bookings: number; travellers: number; users: number }

/** Splits `n` points into at most `max` groups as [start, end). Groups are equal and end on the last point.
    A short first group would look like a dip, so a size that leaves (almost) none is preferred. */
export function groups(n: number, max: number): [number, number][] {
  const least = Math.max(1, Math.ceil(n / max));
  let size = least;
  for (let s = least; s <= least * 2; s++) if (n % s === 0 || n % s >= s * 0.66) { size = s; break; }
  const out: [number, number][] = [];
  for (let end = n; end > 0; end -= size) out.unshift([Math.max(0, end - size), end]);
  return out;
}
/** Adds neighbours together until at most `max` values are left, so long ranges stay readable. */
export const fold = (values: number[], max: number) => groups(values.length, max).map(([a, b]) => values.slice(a, b).reduce((x, y) => x + y, 0));

/* ── Small tile pictures ── */
export function MiniBars({ values, thin = false }: { values: number[]; thin?: boolean }) {
  const v = fold(values, thin ? 10 : 5), max = Math.max(1, ...v);
  return (
    <span className="flex h-[42px] items-stretch gap-[4px]">
      {v.map((x, i) => (
        <span key={i} className={`v2-well relative overflow-hidden ${thin ? 'w-[5px] rounded-[3px]' : 'w-[12px] rounded-[5px]'}`}>
          <motion.span className="absolute inset-0 rounded-[inherit]" style={{ background: i === v.length - 1 ? 'var(--v-primary)' : 'var(--v-c2)' }}
            initial={{ y: '100%' }} animate={{ y: `${(1 - x / max) * 100}%` }} transition={{ duration: 0.9, ease: EXPO, delay: 0.35 + i * 0.05 }} />
        </span>
      ))}
    </span>
  );
}

export function Spark({ values }: { values: number[] }) {
  const id = useId().replace(/:/g, '');
  const v = fold(values, 12);
  if (v.length < 2) return null;
  const max = Math.max(1, ...v);
  const xy = v.map((x, i) => [4 + i * (76 / (v.length - 1)), 35 - (x / max) * 29]);
  const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const [ex, ey] = xy[xy.length - 1];
  return (
    <svg viewBox="0 0 84 40" className="h-10 w-[84px] overflow-visible">
      <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" style={{ stopColor: 'var(--v-c1)', stopOpacity: 0.28 }} /><stop offset="1" style={{ stopColor: 'var(--v-c1)', stopOpacity: 0 }} /></linearGradient></defs>
      <motion.path key={'a' + line} d={`${line} L80 40 L4 40 Z`} fill={`url(#${id})`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.7 }} />
      <motion.path key={line} d={line} fill="none" stroke="var(--v-c1)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.1, ease: IN_OUT, delay: 0.3 }} />
      <circle cx={ex} cy={ey} r={3.4} fill="var(--v-float)" stroke="var(--v-c1)" strokeWidth={2} />
    </svg>
  );
}

/* ── Gauge ── */
const ARC = 'M30 125 A90 90 0 0 1 210 125';
const TICKS = Array.from({ length: 31 }, (_, i) => {
  const a = Math.PI - (i / 30) * Math.PI, r = i % 5 ? 109 : 113;
  const at = (n: number) => n.toFixed(2); // same text on the server and in the browser
  return { x1: at(120 + 104 * Math.cos(a)), y1: at(125 - 104 * Math.sin(a)), x2: at(120 + r * Math.cos(a)), y2: at(125 - r * Math.sin(a)) };
});
export function Gauge({ percent, label }: { percent: number; label: string }) {
  const id = useId().replace(/:/g, '');
  const p = Math.max(0, Math.min(100, percent));
  const a = Math.PI - (p / 100) * Math.PI;
  return (
    <div className="relative mx-auto w-full max-w-[310px]">
      <svg viewBox="0 0 240 136" className="block h-auto w-full overflow-visible" role="img" aria-label={`${Math.round(p)}% ${label}`}>
        <defs><linearGradient id={id}><stop offset="0" style={{ stopColor: 'var(--v-c2)' }} /><stop offset="1" style={{ stopColor: 'var(--v-c1)' }} /></linearGradient></defs>
        {TICKS.map((t, i) => <line key={i} {...t} stroke="var(--v-primary)" strokeWidth={2} strokeLinecap="round" style={{ opacity: i / 30 <= p / 100 ? 0.85 : 0.16, transition: 'opacity .4s' }} />)}
        <path d={ARC} fill="none" stroke="var(--v-well)" strokeWidth={16} strokeLinecap="round" />
        {p > 0 && <motion.path d={ARC} fill="none" stroke={`url(#${id})`} strokeWidth={16} strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: p / 100 }} transition={{ duration: 1.3, ease: IN_OUT, delay: 0.25 }} />}
        <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.3, duration: 0.3 }}>
          <circle r={10} cx={(120 + 90 * Math.cos(a)).toFixed(2)} cy={(125 - 90 * Math.sin(a)).toFixed(2)} fill="var(--v-float)" stroke="var(--v-primary)" strokeWidth={3} />
        </motion.g>
      </svg>
      <div className="absolute inset-x-0 bottom-0 text-center">
        <p className="text-[34px] font-semibold leading-none tracking-[-.035em]"><Count value={p} format={(n) => `${Math.round(n)}%`} duration={1.3} delay={0.25} /></p>
        <p className="v2-faint mt-1 text-xs">{label}</p>
      </div>
    </div>
  );
}

/* ── Trend: hatched bars with one highlighted bar, or a line, over the same hover columns ── */
export type Metric = 'collected' | 'bookings' | 'travellers' | 'users';
const niceMax = (v: number, money: boolean) => {
  if (!money && v <= 10) return Math.max(2, Math.ceil(v / 2) * 2); // whole numbers on the middle line too
  const step = 10 ** Math.floor(Math.log10(Math.max(v, 1)));
  return ([1, 1.5, 2, 3, 4, 5, 6, 8, 10].find((m) => m * step >= v && (money || (m * step) % 2 === 0)) || 10) * step;
};
export function TrendChart({ series, previous, metric, line, compare }: { series: Point[]; previous: number[]; metric: Metric; line: boolean; compare: boolean }) {
  const most = line ? 31 : 15;
  const money = metric === 'collected';
  const full = money ? inr : num, short = money ? inrShort : num;
  const cur = fold(series.map((s) => s[metric] || 0), most), prev = fold(series.map((_, i) => previous[i] || 0), most);
  const spans = groups(series.length, most).map(([a, b]) => {
    const from = series[a].day, to = series[b - 1].end;
    return { from, label: from === to ? fmtDay(from, true) : `${fmtDay(from)} – ${fmtDay(to)}` };
  });
  const n = cur.length, last = n - 1;
  const [at, setAt] = useState(last);
  const [entered, setEntered] = useState(false);
  const reduce = useReducedMotion();
  const id = useId().replace(/:/g, '');
  useEffect(() => { setAt(last); }, [last, series]);
  useEffect(() => { const t = setTimeout(() => setEntered(true), reduce ? 0 : 900); return () => clearTimeout(t); }, [reduce]);
  if (!n) return null;
  const on = Math.min(at, last);
  const max = niceMax(Math.max(...cur, ...(compare ? prev : []), 1), money);
  const avg = cur.reduce((a, b) => a + b, 0) / n;
  const glide = { duration: entered ? 0.45 : 0, ease: EXPO };
  const every = Math.ceil(n / 8);
  const x = (i: number) => ((i + 0.5) / n) * 100, y = (v: number) => (1 - v / max) * 100;
  const path = (v: number[]) => v.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(2)} ${y(p).toFixed(2)}`).join(' ');
  const onKey = (e: KeyboardEvent) => {
    const next = { ArrowRight: on + 1, ArrowLeft: on - 1, Home: 0, End: last }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    setAt(Math.max(0, Math.min(last, next)));
  };
  return (
    <>
      <div className="relative h-[268px] pb-7 pt-[70px] max-sm:h-[236px]">
        <div className="relative h-full">
          <div aria-hidden="true" className="absolute inset-0 flex flex-col justify-between">
            {[1, 0.5, 0].map((f) => (
              <div key={f} className="relative h-0 border-t border-dashed" style={{ borderColor: 'var(--v-line-2)', marginLeft: 52 }}>
                <span className="v2-faint absolute -top-2 right-full mr-2 whitespace-nowrap text-[11px]">{short(max * f)}</span>
              </div>
            ))}
          </div>
          <div className="absolute inset-y-0 right-0 grid cursor-pointer rounded-lg" style={{ left: 52, gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}
            role="slider" tabIndex={0} aria-label="Trend over time" aria-valuemin={1} aria-valuemax={n} aria-valuenow={on + 1}
            aria-valuetext={`${spans[on].label}: ${full(cur[on])}${compare ? `, period before ${full(prev[on])}` : ''}`} onKeyDown={onKey}
            onPointerMove={(e) => { const b = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(last, Math.floor(((e.clientX - b.left) / b.width) * n)))); }}>
            {line && (
              <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
                <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" style={{ stopColor: 'var(--v-c1)', stopOpacity: 0.22 }} /><stop offset="1" style={{ stopColor: 'var(--v-c1)', stopOpacity: 0 }} /></linearGradient></defs>
                {compare && <path d={path(prev)} fill="none" stroke="var(--v-c4)" strokeWidth={1.5} strokeDasharray="5 5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
                <motion.path key={'a' + metric + n} d={`${path(cur)} L${x(last)} 100 L${x(0)} 100 Z`} fill={`url(#${id})`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.7, delay: 0.2 }} />
                <motion.path key={'l' + metric + n} d={path(cur)} fill="none" stroke="var(--v-c1)" strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }} />
                <line x1={x(on)} x2={x(on)} y1={0} y2={100} stroke="var(--v-text)" strokeOpacity={0.35} strokeWidth={1} vectorEffect="non-scaling-stroke" />
              </svg>
            )}
            {cur.map((v, i) => (
              <span key={spans[i].from} className="relative flex justify-center">
                {!line && (
                  <span className="relative h-full w-[min(28px,68%)] overflow-hidden rounded-t-[9px]">
                    <motion.span className="v2-hatch absolute inset-0 rounded-t-[9px]" initial={{ y: '100%' }} animate={{ y: `${y(v)}%` }} transition={{ duration: 0.8, ease: EXPO, delay: entered ? 0 : 0.2 + i * 0.03 }} />
                    <motion.span className="v2-lens absolute inset-0 rounded-t-[9px]" initial={false} animate={{ y: `${y(v)}%`, opacity: i === on ? 1 : 0 }} transition={{ duration: 0.3, ease: EXPO }} />
                  </span>
                )}
                {!line && compare && prev[i] > 0 && <span className="absolute h-[2px] w-[min(34px,84%)] rounded-full" style={{ bottom: `${(prev[i] / max) * 100}%`, background: 'var(--v-c4)' }} />}
                {line && i === on && <span aria-hidden="true" className="absolute h-3 w-3 -translate-y-1/2 rounded-full" style={{ top: `${y(v)}%`, background: 'var(--v-c1)', boxShadow: '0 0 0 3px var(--v-float)' }} />}
                {(i % every === 0 || i === on) && <span className={`absolute -bottom-6 whitespace-nowrap text-[11px] ${i === on ? 'font-semibold' : 'v2-faint'} ${i !== on && Math.abs(i - on) * (100 / n) < 9 ? 'invisible' : ''} ${i !== on && (i % (2 * every) || Math.abs(i - on) * (100 / n) < 19) ? 'max-sm:invisible' : ''}`}>{fmtDay(spans[i].from)}</span>}
              </span>
            ))}
          </div>
          {!line && avg > 0 && n > 1 && (
            <div aria-hidden="true" className="pointer-events-none absolute right-0 border-t-[1.5px] border-dotted" style={{ left: 52, bottom: `${(avg / max) * 100}%`, borderColor: 'var(--v-text)', opacity: 0.45 }} />
          )}
          <motion.div aria-hidden="true" className="pointer-events-none absolute" style={{ width: 0, top: -68 }} initial={false}
            animate={{ left: `calc(52px + (100% - 52px) * ${(on + 0.5) / n})` }} transition={glide}>
            <motion.div className="v2-tooltip w-max min-w-[150px] px-3 py-2" initial={false} animate={{ x: `-${8 + (n > 1 ? on / last : 0.5) * 84}%` }} transition={glide}>
              <p className="flex justify-between gap-4 font-semibold"><span className="opacity-75">{spans[on].label}</span><span>{full(cur[on])}</span></p>
              {compare && <p className="mt-0.5 flex justify-between gap-4 opacity-75"><span>Period before</span><span>{full(prev[on])}</span></p>}
            </motion.div>
          </motion.div>
        </div>
      </div>
      <p className="v2-faint mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[12px]">
        <span className="flex items-center gap-1.5">{line ? <i className="h-[2px] w-4 rounded" style={{ background: 'var(--v-c1)' }} /> : <i className="v2-hatch h-3 w-3 rounded-[3px]" />}This period</span>
        {compare && <span className="flex items-center gap-1.5">{line ? <i className="w-4 border-t-2 border-dashed" style={{ borderColor: 'var(--v-c4)' }} /> : <i className="h-[2px] w-4 rounded" style={{ background: 'var(--v-c4)' }} />}Period before</span>}
        {!line && avg > 0 && n > 1 && <span className="flex items-center gap-1.5"><i className="w-4 border-t-[1.5px] border-dotted" style={{ borderColor: 'var(--v-text)', opacity: 0.6 }} />Average {money ? inrShort(avg) : avg.toFixed(1)}</span>}
      </p>
    </>
  );
}

/** Ordered groups as columns, each with its own count on top. The biggest one is solid. */
export function Columns({ items, label }: { items: { label: string; value: number }[]; label: string }) {
  const max = Math.max(1, ...items.map((i) => i.value)), total = Math.max(1, items.reduce((s, i) => s + i.value, 0));
  return (
    <ul className="grid h-[178px] gap-2.5" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }} aria-label={label}>
      {items.map((it, i) => (
        <li key={it.label} className="flex h-full flex-col text-center" title={`${it.label}: ${num(it.value)} (${Math.round((it.value / total) * 100)}%)`}>
          <span className="relative flex-1">
            <motion.span className={`absolute inset-x-0 bottom-0 mx-auto max-w-[56px] rounded-[10px] ${it.value === max ? 'v2-lens' : it.value ? 'v2-hatch' : 'v2-well'}`} style={{ minHeight: 6 }}
              initial={{ height: 0 }} animate={{ height: `${(it.value / max) * 82}%` }} transition={{ duration: 0.8, ease: EXPO, delay: 0.15 + i * 0.05 }} />
            <motion.b className="absolute inset-x-0 text-[13px] font-semibold" initial={{ bottom: 0, opacity: 0 }} animate={{ bottom: `calc(max(6px, ${(it.value / max) * 82}%) + 5px)`, opacity: 1 }} transition={{ duration: 0.8, ease: EXPO, delay: 0.15 + i * 0.05 }}>{num(it.value)}</motion.b>
          </span>
          <span className="v2-faint mt-2 text-[11.5px] leading-tight">{it.label}</span>
        </li>
      ))}
    </ul>
  );
}

/* ── When people book ── */
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const BLOCKS = ['12a', '3a', '6a', '9a', '12p', '3p', '6p', '9p'];
export function Heatmap({ heat }: { heat: number[][] }) {
  const flat = heat.flat(), total = flat.reduce((a, b) => a + b, 0), max = Math.max(1, ...flat);
  const [cell, setCell] = useState<number | null>(null);
  const top = flat.indexOf(max);
  const describe = (i: number) => `${DAYS[Math.floor(i / 8)]} ${BLOCKS[i % 8]}–${BLOCKS[(i + 1) % 8]}`;
  const shown = cell ?? top;
  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 8, ArrowUp: -8 }[e.key];
    if (!step) return;
    e.preventDefault();
    setCell(Math.max(0, Math.min(55, shown + step)));
  };
  return (
    <>
      <header className="v2-card-head">
        <h3 className="v2-h">When people book</h3>
        {total > 0 && <span className="v2-muted text-[12.5px]"><b className="font-semibold" style={{ color: 'var(--v-text)' }}>{describe(shown)}</b> · {num(flat[shown])} booking{flat[shown] === 1 ? '' : 's'}{cell === null ? ' (busiest)' : ''}</span>}
      </header>
      {!total ? <p className="v2-empty">No bookings in this period.</p> : (
        <div className="grid grid-cols-[34px_repeat(8,minmax(0,1fr))] items-center gap-[5px] rounded-lg sm:gap-[7px]" role="slider" tabIndex={0} aria-label="Bookings by weekday and time"
          aria-valuemin={0} aria-valuemax={55} aria-valuenow={shown} aria-valuetext={`${describe(shown)}, ${flat[shown]} bookings`} onKeyDown={onKey} onBlur={() => setCell(null)} onPointerLeave={() => setCell(null)}>
          <span />{BLOCKS.map((b) => <span key={b} className="v2-faint text-center text-[11px]">{b}</span>)}
          {heat.map((row, d) => (
            <div key={d} className="contents">
              <span className="v2-faint text-[11px]">{DAYS[d]}</span>
              {row.map((v, b) => (
                <motion.i key={b} className="block h-[26px] rounded-[8px]" onPointerEnter={() => setCell(d * 8 + b)}
                  style={{ background: `var(--v-heat-${v ? Math.ceil((v * 4) / max) : 0})`, boxShadow: cell === d * 8 + b ? '0 0 0 2px var(--v-bg), 0 0 0 3.5px var(--v-primary)' : undefined }}
                  initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.5, ease: EXPO, delay: 0.2 + (d + b) * 0.03 }} />
              ))}
            </div>
          ))}
        </div>
      )}
      {total > 0 && <p className="v2-faint mt-3 flex items-center justify-between gap-2 text-[11px]"><span>India time</span><span className="flex items-center gap-1">0{[0, 1, 2, 3, 4].map((l) => <i key={l} className="h-3 w-3 rounded-[4px]" style={{ background: `var(--v-heat-${l})` }} />)}{max}</span></p>}
    </>
  );
}

/* ── How money came in ── */
// A method keeps its colour whatever else is on the chart.
const METHOD_COLOR: Record<string, string> = { Online: 'var(--v-d1)', UPI: 'var(--v-d2)', Cash: 'var(--v-d3)', Bank: 'var(--v-d4)', Wallet: 'var(--v-d5)', Other: 'var(--v-d6)' };
export function PaymentDonut({ mix }: { mix: { method: string; amount: number; count: number }[] }) {
  const total = mix.reduce((s, m) => s + m.amount, 0);
  const [focus, setFocus] = useState(-1);
  const shown = mix[focus] || mix[0];
  let start = 0;
  return (
    <>
      <header className="v2-card-head"><h3 className="v2-h">Payment methods</h3></header>
      {!total ? <p className="v2-empty">No verified payments in this period.</p> : (
        <div className="my-auto flex flex-wrap items-center justify-center gap-x-6 gap-y-4">
          <div className="relative w-[156px] flex-none">
            <svg viewBox="0 0 160 160" role="img" aria-label="Share of payments by method" className="block overflow-visible">
              {mix.map((m, i) => {
                const share = m.amount / total, from = start; start += share;
                const gap = mix.length > 1 ? 0.008 : 0;
                return <motion.circle key={m.method} cx="80" cy="80" r="62" fill="none" strokeWidth={19} stroke={METHOD_COLOR[m.method] || METHOD_COLOR.Other}
                  onPointerEnter={() => setFocus(i)} onPointerLeave={() => setFocus(-1)}
                  initial={{ pathLength: 0 }} animate={{ pathLength: Math.max(0.002, share - gap), opacity: focus < 0 || focus === i ? 1 : 0.35 }}
                  transition={{ pathLength: { duration: 0.9, ease: IN_OUT, delay: 0.2 }, opacity: { duration: 0.2 } }}
                  style={{ rotate: -90 + (from + gap / 2) * 360, originX: '50%', originY: '50%' }} />;
              })}
            </svg>
            <div className="pointer-events-none absolute inset-0 grid place-content-center text-center"><b className="text-[24px] font-semibold leading-tight tracking-[-.03em]">{Math.round((shown.amount / total) * 100)}%</b><small className="v2-faint text-xs">{shown.method}</small></div>
          </div>
          <ul className="min-w-[190px] flex-1">
            {mix.map((m, i) => (
              <li key={m.method} className="flex items-center gap-2.5 rounded-[9px] px-2 py-1.5 text-[13px]" onPointerEnter={() => setFocus(i)} onPointerLeave={() => setFocus(-1)} style={{ background: focus === i ? 'var(--v-well)' : undefined }}>
                <i className="h-2.5 w-2.5 flex-none rounded-[3px]" style={{ background: METHOD_COLOR[m.method] || METHOD_COLOR.Other }} />
                <span className="v2-muted flex-1">{m.method} · {num(m.count)}</span><b className="font-semibold">{inr(m.amount)}</b>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
