'use client';

import Link from 'next/link';
import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Banknote, BarChart3, Bug, CalendarDays, CalendarPlus, Check, CheckCircle2, Clock, FileDown, LineChart, Loader2, MapPin, Pencil, Receipt, Search, Send, Tag as TagIcon, TrendingDown } from 'lucide-react';
import { statusLabel } from '@/lib/admin-bookings';
import { daysLabel, fmtDay, inr, inrShort, timeAgo } from '@/components/admin/dashboard/utils';
import type { InboxData } from '@/components/admin/dashboard/ActionInbox';
import type { Departure } from '@/components/admin/dashboard/DeparturesBoard';
import type { Pipeline, TopTrip } from '@/components/admin/dashboard/Insights';
import { useAdminLive } from '@/components/admin/live/AdminLiveProvider';
import { EVENT_STYLE } from '@/components/admin/live/events';
import { toneOf } from './BookingActions';
import { Columns, Gauge, type Metric, type Point, TrendChart } from './charts';
import { V2, toV2 } from './nav';
import { CALM, EXPO, Avatar, Bones, Count, Delta, Segmented, Tag, num, plural } from './ui';

export function Kpi({ i, tone, label, cur, prev, money, href, more, children }: { i: number; tone: string; label: string; cur: number; prev: number; money?: boolean; href: string; more: string; children: ReactNode }) {
  return (
    <motion.article className={`v2-tile v2-${tone} relative grid gap-2.5 px-5 pb-4 pt-[18px] max-sm:p-3.5`} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} whileHover={{ y: -3 }} transition={{ duration: 0.5, ease: CALM, delay: 0 }}>
      <h3 className="v2-muted text-[13px] font-semibold">{label}</h3>
      <div className="flex items-end justify-between gap-3">
        <div className="grid min-w-0 gap-2">
          <p className="v2-num" title={money ? inr(cur) : undefined}><Count value={cur} format={money ? inrShort : num} delay={0.2 + i * 0.05} /></p>
          <p className="v2-faint flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px]"><Delta cur={cur} prev={prev} />{prev > 0 && <span>from {money ? inrShort(prev) : num(prev)}</span>}</p>
        </div>
        <div className="flex h-11 flex-none items-end max-sm:hidden" aria-hidden="true">{children}</div>
      </div>
      <Link href={href} className="v2-muted flex items-center justify-between border-t border-dashed pt-2.5 text-[12.5px] font-semibold before:absolute before:inset-0 before:rounded-[22px]" style={{ borderColor: 'var(--v-line-2)' }}>{more}<ArrowRight size={14} /></Link>
    </motion.article>
  );
}

export function Collection({ d }: { d: any }) {
  const total = (d.collected || 0) + (d.outstanding || 0);
  const lines: [string, number, string?][] = [['Collected after refunds', d.collected || 0], [`Outstanding, ${plural(d.outstandingBookings || 0, 'booking')}`, d.outstanding || 0, V2 + '/bookings?sort=due_desc']];
  if (d.partnersOweYou > 0) lines.push(['Partners owe you', d.partnersOweYou, '/admin/partners']);
  if (d.youOwePartners > 0) lines.push(['You owe partners', d.youOwePartners, '/admin/partners']);
  return (
    <div className="flex h-full flex-col">
      <header className="v2-card-head"><h3 className="v2-h">Payment collection</h3><span className="v2-faint text-[12.5px]">All time</span></header>
      <div className="my-auto py-2"><Gauge percent={total ? ((d.collected || 0) / total) * 100 : 0} label="of booked value collected" /></div>
      <dl className="v2-dl mt-5 border-t pt-4" style={{ borderColor: 'var(--v-line)' }}>
        {lines.map(([k, v, href]) => <div key={k}><dt>{href ? <Link href={href} className="v2-link !text-[13.5px]">{k}</Link> : k}</dt><dd>{inr(v)}</dd></div>)}
      </dl>
    </div>
  );
}

export type Reminders = { recent: (id: string) => boolean; remind: (key: string, ids: string[], label: string) => void; sending: string };

export function Needs({ inbox, errors, last, recent, remind, sending }: { inbox: InboxData; errors: number; last: Record<string, string> } & Reminders) {
  const { openReview } = useAdminLive();
  const [all, setAll] = useState(false);
  const rows: { key: string; icon: ReactNode; tone?: string; title: ReactNode; meta: ReactNode; href?: string; action: ReactNode }[] = [];
  inbox.approvals.forEach((a) => rows.push({
    key: 'a' + a.txnId, icon: <Receipt size={17} />, tone: 'warn', title: `${a.name} paid ${inr(a.amount)}${a.method ? ` by ${a.method.toUpperCase()}` : ''}`, meta: <>{a.trip} · {timeAgo(a.createdAt)}</>,
    action: <button type="button" className="v2-btn ink sm" onClick={() => openReview(a)}>Review</button>,
  }));
  inbox.cashPending.forEach((c) => rows.push({
    key: 'c' + c.bookingId, icon: <Banknote size={17} />, tone: 'warn', title: `${c.name} will pay ${inr(c.amount)} in person`, meta: <>{c.trip} · {fmtDay(c.departure)}</>,
    action: <Link className="v2-btn sm" href={toV2('/admin/bookings/' + c.bookingId)}>Record cash</Link>,
  }));
  inbox.dueSoon.forEach((x) => {
    const sent = recent(x.bookingId), key = 'd' + x.bookingId;
    rows.push({
      key, icon: <Clock size={17} />, tone: x.daysAway <= 2 ? 'bad' : 'warn', href: toV2('/admin/bookings/' + x.bookingId), title: `${x.name} owes ${inr(x.amount)}`,
      meta: <>{x.trip} · leaves {x.daysAway <= 1 ? daysLabel(x.daysAway).toLowerCase() : `in ${x.daysAway} days`}{last[x.bookingId] ? ` · reminded ${timeAgo(last[x.bookingId])}` : ''}{x.phone ? '' : ' · no phone number'}</>,
      action: <button type="button" className="v2-btn sm" disabled={!x.phone || sent || !!sending} onClick={() => remind(key, [x.bookingId], x.name)}>{sending === key ? <Loader2 size={14} className="v2-spin" /> : sent ? <Check size={14} /> : <Send size={14} />}{sent ? 'Sent' : 'Remind'}</button>,
    });
  });
  inbox.lowFill.forEach((l) => rows.push({
    key: 'l' + l.tripId + l.departure, icon: <TrendingDown size={17} />, title: `${l.trip} is ${l.pax} of ${l.capacity} full`, meta: <>Leaves {l.daysAway <= 1 ? daysLabel(l.daysAway).toLowerCase() : `in ${l.daysAway} days`}, {fmtDay(l.departure)}</>,
    action: <Link className="v2-btn sm" href={'/admin/trips/' + l.tripId}>View trip</Link>,
  }));
  if (errors) rows.push({ key: 'e', icon: <Bug size={17} />, tone: 'bad', title: `${plural(errors, 'website problem')} open`, meta: 'Things that broke on the site', action: <Link className="v2-btn sm" href="/admin/error-logs">View</Link> });
  const chase = inbox.dueSoon.filter((x) => x.phone && !recent(x.bookingId)).map((x) => x.bookingId);
  return (
    <>
      <header className="v2-card-head"><h3 className="v2-h">Needs you {rows.length > 0 && <span className="v2-tag" data-tone="warn">{rows.length}</span>}</h3>
        {chase.length > 1 && <button type="button" className="v2-btn sm" disabled={!!sending} onClick={() => remind('all', chase, plural(chase.length, 'traveller'))}>{sending === 'all' ? <Loader2 size={14} className="v2-spin" /> : <Send size={14} />}Remind all {chase.length}</button>}
      </header>
      {!rows.length && <div className="v2-empty"><CheckCircle2 size={24} style={{ color: 'var(--v-up)' }} /><b>All clear</b><span>No payments to check and no balances due this week.</span></div>}
      <ul className="v2-list">
        {(all ? rows : rows.slice(0, 6)).map((r) => (
          <li key={r.key} className="flex items-center gap-3 py-2.5">
            <span className="v2-ico max-sm:hidden" data-tone={r.tone}>{r.icon}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-semibold">{r.href ? <Link href={r.href} className="hover:underline">{r.title}</Link> : r.title}</p>
              <p className="v2-faint truncate text-[12.5px]">{r.meta}</p>
            </div>
            {r.action}
          </li>
        ))}
      </ul>
      {rows.length > 6 && <button type="button" className="v2-link mt-3" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less' : `Show ${rows.length - 6} more`}</button>}
    </>
  );
}

export function Departures({ items, recent, remind, sending }: { items: Departure[] } & Reminders) {
  const [all, setAll] = useState(false);
  return (
    <>
      <header className="v2-card-head"><h3 className="v2-h">Departures</h3><span className="v2-faint text-[12.5px]">Next 14 days</span></header>
      {!items.length && <div className="v2-empty"><CalendarDays size={24} /><b>No departures in the next two weeks</b><Link className="v2-link" href="/admin/trips/create">Create a trip</Link></div>}
      <ul className="v2-list">
        {(all ? items : items.slice(0, 5)).map((x) => {
          const full = x.capacity ? Math.min(100, Math.round((x.pax / x.capacity) * 100)) : 0;
          const due = x.dueBookingIds.filter((id) => !recent(id));
          return (
            <li key={x.key} className="flex items-center gap-3 py-2.5">
              <span className="v2-ico !h-11 !w-12 content-center text-center leading-tight" data-tone={x.daysAway <= 2 ? 'warn' : undefined}><b className="block text-[13px] font-bold">{x.daysAway <= 0 ? 'Today' : `${x.daysAway}d`}</b><small className="block text-[10.5px]">{fmtDay(x.date)}</small></span>
              <div className="min-w-0 flex-1">
                <Link href={'/admin/trips/' + x.tripId} className="block truncate text-[13.5px] font-semibold hover:underline" title={x.title}>{x.title}</Link>
                {x.capacity > 0 && <span className="v2-meter my-1.5"><i style={{ width: full + '%' }} /></span>}
                <p className="v2-faint truncate text-[12.5px]">{x.capacity ? `${x.pax} of ${x.capacity} seats` : `${x.pax} seated`} · {x.due > 0 ? <span style={{ color: 'var(--v-warn)' }}>{inrShort(x.due)} due</span> : 'nothing due'}</p>
              </div>
              <div className="flex">
                {x.bookings > 0 && <a className="v2-btn ghost icon sm" href={`/api/admin/dashboard/passengers?tripId=${x.tripId}&date=${x.date}`} download aria-label={`Passenger list for ${x.title}`} title="Passenger list (CSV)"><FileDown size={16} /></a>}
                {due.length > 0 && <button type="button" className="v2-btn ghost icon sm" disabled={!!sending} aria-label={`Remind ${plural(due.length, 'booking')} on ${x.title}`} title="Send WhatsApp balance reminders" onClick={() => remind(x.key, due, `${plural(due.length, 'booking')} on ${x.title}`)}>{sending === x.key ? <Loader2 size={15} className="v2-spin" /> : <Send size={15} />}</button>}
              </div>
            </li>
          );
        })}
      </ul>
      {items.length > 5 && <button type="button" className="v2-link mt-3" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less' : `Show ${items.length - 5} more`}</button>}
    </>
  );
}

export function TopTrips({ trips }: { trips: TopTrip[] }) {
  const max = Math.max(1, ...trips.map((t) => t.collected));
  return (
    <>
      <header className="v2-card-head"><h3 className="v2-h">Top trips</h3><Link className="v2-link" href="/admin/trips">All trips</Link></header>
      {!trips.length && <p className="v2-empty">No sales in this period.</p>}
      <ol className="grid gap-4">
        {trips.map((t) => (
          <li key={t.tripId}>
            <p className="flex justify-between gap-3 text-[13.5px] font-semibold"><Link href={'/admin/trips/' + t.tripId} className="truncate hover:underline" title={t.title}>{t.title}</Link><span title={inr(t.collected)}>{inrShort(t.collected)}</span></p>
            <span className="v2-meter my-1.5"><i style={{ width: (t.collected / max) * 100 + '%' }} /></span>
            <p className="v2-faint text-[12.5px]">{plural(t.bookings, 'booking')} · {plural(t.travellers, 'traveller')}</p>
          </li>
        ))}
      </ol>
    </>
  );
}

export function Funnel({ p }: { p: Pipeline }) {
  const done = p.confirmed + p.completed;
  const steps = [['Started', p.total], ['Seat secured or confirmed', p.seatLocked + done], ['Confirmed or completed', done]] as const;
  return (
    <>
      <header className="v2-card-head"><h3 className="v2-h">Booking funnel</h3></header>
      {!p.total ? <p className="v2-empty">No bookings started in this period.</p> : (
        <>
          <ol className="grid gap-2">
            {steps.map(([label, n], i) => {
              const share = Math.round((n / p.total) * 100);
              return (
                <li key={label} className="v2-well relative overflow-hidden rounded-[14px]">
                  <motion.span aria-hidden="true" className={`absolute inset-y-0 left-0 rounded-[14px] ${i === 2 ? '' : 'v2-hatch'}`} style={i === 2 ? { background: 'var(--v-up-soft)' } : undefined} initial={{ width: 0 }} animate={{ width: share + '%' }} transition={{ duration: 0.8, ease: CALM, delay: 0.2 + i * 0.1 }} />
                  <p className="relative flex justify-between gap-3 px-3.5 py-3 text-[13.5px]"><span>{label}</span><b className="font-semibold">{num(n)} · {share}%</b></p>
                </li>
              );
            })}
          </ol>
          <p className="v2-faint mt-3.5 text-[12.5px]">{num(p.pending)} pending, {num(p.cancelled)} cancelled or rejected{p.referred ? `, ${num(p.referred)} with partners` : ''}</p>
        </>
      )}
    </>
  );
}

export function Activity() {
  const { events, loaded, lastSeen, openReview } = useAdminLive();
  const [all, setAll] = useState(false);
  return (
    <>
      <header className="v2-card-head"><h3 className="v2-h">Live activity</h3></header>
      {!loaded ? <div className="grid gap-2">{[0, 1, 2, 3].map((i) => <div key={i} className="v2-sk h-11" />)}</div> : !events.length && <p className="v2-empty">Nothing recent.</p>}
      <ul className="v2-list">
        {events.slice(0, all ? 40 : 6).map((e) => {
          const Icon = (EVENT_STYLE[e.type] || EVENT_STYLE.booking).icon;
          return (
            <li key={e.id} className="flex items-center gap-3 py-2">
              <span className="v2-ico !h-8 !w-8 !rounded-[10px]" data-tone={e.type === 'payment_received' ? 'good' : e.type === 'payment_pending' ? 'warn' : /rejected|cancelled/.test(e.type) ? 'bad' : undefined}><Icon className="h-[15px] w-[15px]" /></span>
              <Link href={toV2(e.href)} className="min-w-0 flex-1 hover:underline"><span className="block truncate text-[13px] font-semibold">{e.title}</span><span className="v2-faint block truncate text-[12px]">{e.meta}</span></Link>
              {e.type === 'payment_pending' && e.approval ? <button type="button" className="v2-btn sm" onClick={() => openReview(e.approval)}>Review</button>
                : <span className={`text-[12px] ${Date.parse(e.at) > lastSeen ? 'font-bold' : 'v2-faint'}`}>{timeAgo(e.at).replace(' ago', '')}</span>}
            </li>
          );
        })}
      </ul>
      {events.length > 6 && <button type="button" className="v2-link mt-3" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less' : `Show all ${events.length}`}</button>}
    </>
  );
}

/* ── Today: always about today, whatever range is picked ── */
export function Today({ d }: { d: any }) {
  const next: Departure | undefined = (d.departures || []).find((x: Departure) => x.pax > 0) || d.departures?.[0];
  const money = (n: number) => (n ? inr(n) : 'nothing');
  const cells: { label: string; value: ReactNode; note: ReactNode; href: string }[] = [
    { label: 'Collected', value: inr(d.collectedToday || 0), note: `Yesterday ${money(d.collectedYesterday || 0)}`, href: '/admin/payments' },
    { label: 'New bookings', value: num(d.newBookingsToday || 0), note: `Yesterday ${num(d.newBookingsYesterday || 0)}`, href: V2 + '/bookings' },
    { label: 'New sign-ups', value: num(d.newUsersToday || 0), note: `${num(d.totalUsers || 0)} accounts in all`, href: V2 + '/users' },
    { label: 'Next departure', value: next ? (next.daysAway <= 1 ? daysLabel(next.daysAway) : `In ${next.daysAway} days`) : 'None soon', note: next ? next.title : 'Next 14 days are free', href: next ? '/admin/trips/' + next.tripId : '/admin/trips' },
    { label: 'Trips on sale', value: num(d.activeTrips || 0), note: plural(d.activeBookings || 0, 'active booking'), href: '/admin/trips' },
  ];
  return (
    <div className="v2-strip">
      {cells.map((c) => (
        <Link key={c.label} href={c.href} className="v2-strip-cell">
          <span className="v2-muted block text-[12.5px] font-semibold">{c.label}</span>
          <b className="mt-1 block truncate text-[21px] font-semibold leading-tight tracking-[-.02em]">{c.value}</b>
          <span className="v2-faint mt-0.5 block truncate text-[12.5px]">{c.note}</span>
        </Link>
      ))}
    </div>
  );
}

export function Shortcuts() {
  const find = () => window.dispatchEvent(new CustomEvent('admin:open-search'));
  const cls = 'v2-shortcut';
  return (
    <div className="grid h-full grid-cols-2 gap-2">
      <Link href={V2 + '/bookings?new=1'} className={cls}><CalendarPlus size={17} />Add booking</Link>
      <Link href="/admin/trips/create" className={cls}><MapPin size={17} />New trip</Link>
      <Link href={V2 + '/coupons?new=1'} className={cls}><TagIcon size={17} />New coupon</Link>
      <button type="button" className={cls} onClick={find}><Search size={17} />Find anything</button>
    </div>
  );
}

/* ── Trend, with the figure, chart style and comparison up to the admin ── */
const METRICS: { id: Metric; label: string }[] = [{ id: 'collected', label: 'Collections' }, { id: 'bookings', label: 'Bookings' }, { id: 'travellers', label: 'Travellers' }, { id: 'users', label: 'Sign-ups' }];
const CHART_KEY = 'gk_admin_v2_chart';
export function Trend({ d }: { d: any }) {
  const [opt, setOpt] = useState<{ metric: Metric; line: boolean; compare: boolean }>({ metric: 'collected', line: false, compare: true });
  useEffect(() => {
    try {
      const o = JSON.parse(localStorage.getItem(CHART_KEY) || '{}');
      setOpt((c) => ({ metric: METRICS.some((m) => m.id === o.metric) ? o.metric : c.metric, line: o.line === true, compare: o.compare !== false }));
    } catch { /* storage blocked or unreadable */ }
  }, []);
  const set = (v: Partial<typeof opt>) => { const n = { ...opt, ...v }; setOpt(n); try { localStorage.setItem(CHART_KEY, JSON.stringify(n)); } catch { /* ignore */ } };
  const series: Point[] = d.series || [];
  const money = opt.metric === 'collected';
  const previous: number[] = (money ? d.prevSeries : d.prevTrends?.[opt.metric]) || [];
  const values = series.map((s) => s[opt.metric] || 0);
  const total = values.reduce((a, b) => a + b, 0), before = previous.reduce((a, b) => a + b, 0);
  const best = values.indexOf(Math.max(...values, 0));
  const fmt = money ? inrShort : (n: number) => (Number.isInteger(n) ? num(n) : n.toFixed(1));
  const stats: [string, ReactNode][] = [
    ['Total', <span key="t" className="flex flex-wrap items-center gap-2">{fmt(total)}<Delta cur={total} prev={before} /></span>],
    ['A day, on average', fmt(d.dayCount ? total / d.dayCount : 0)],
    [d.bucketDays > 1 ? 'Best stretch' : 'Best day', total ? <>{fmt(values[best])} <small className="v2-faint text-[12px] font-medium">{fmtDay(series[best].day)}</small></> : 'None yet'],
  ];
  return (
    <>
      <header className="v2-card-head">
        <div className="v2-xscroll max-w-full"><Segmented label="Figure" items={METRICS} value={opt.metric} onChange={(metric) => set({ metric })} /></div>
        <div className="flex items-center gap-1.5">
          <button type="button" className="v2-chip" aria-pressed={opt.compare} onClick={() => set({ compare: !opt.compare })}>Compare</button>
          <button type="button" className={`v2-btn icon sm ${opt.line ? 'ghost' : 'ink'}`} aria-label="Bars" title="Bars" aria-pressed={!opt.line} onClick={() => set({ line: false })}><BarChart3 size={16} /></button>
          <button type="button" className={`v2-btn icon sm ${opt.line ? 'ink' : 'ghost'}`} aria-label="Line" title="Line" aria-pressed={opt.line} onClick={() => set({ line: true })}><LineChart size={16} /></button>
        </div>
      </header>
      <dl className="mb-1 flex flex-wrap gap-x-9 gap-y-2">
        {stats.map(([k, v]) => <div key={k}><dt className="v2-faint text-[12px]">{k}</dt><dd className="text-[17px] font-semibold tracking-[-.015em]">{v}</dd></div>)}
      </dl>
      {total || (opt.compare && before) ? <TrendChart key={opt.metric} series={series} previous={previous} metric={opt.metric} line={opt.line} compare={opt.compare} /> : <p className="v2-empty !py-24">Nothing to show for this period.</p>}
    </>
  );
}

/* ── Monthly goal: the target is the admin's own and stays in this browser ── */
const GOAL_KEY = 'gk_admin_v2_goal';
export function Goal({ collected }: { collected: number }) {
  const [goal, setGoal] = useState(0);
  const [draft, setDraft] = useState<string | null>(null);
  useEffect(() => { try { setGoal(Number(localStorage.getItem(GOAL_KEY)) || 0); } catch { /* storage blocked */ } }, []);
  const save = (e: FormEvent) => {
    e.preventDefault();
    const n = Math.max(0, Math.round(Number(draft) || 0));
    setGoal(n); setDraft(null);
    try { if (n) localStorage.setItem(GOAL_KEY, String(n)); else localStorage.removeItem(GOAL_KEY); } catch { /* ignore */ }
  };
  const now = new Date(Date.now() + 330 * 60000); // India time, read through the UTC getters
  const day = now.getUTCDate(), days = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
  const month = now.toLocaleDateString('en-IN', { month: 'long', timeZone: 'UTC' });
  const share = goal ? Math.min(100, (collected / goal) * 100) : 0, left = Math.max(0, goal - collected), daysLeft = days - day + 1;
  const ahead = collected >= (goal * day) / days;
  return (
    <div className="flex h-full flex-col">
      <header className="v2-card-head"><h3 className="v2-h">{month} goal</h3>{goal > 0 && draft === null && <button type="button" className="v2-btn ghost icon sm" aria-label="Change goal" title="Change goal" onClick={() => setDraft(String(goal))}><Pencil size={15} /></button>}</header>
      <p className="v2-num"><Count value={collected} format={inr} /></p>
      <p className="v2-muted mt-1 text-[13px]">{goal ? `of ${inr(goal)} collected this month` : 'collected this month'}</p>
      {draft !== null || !goal ? (
        <form onSubmit={save} className="mt-auto pt-5">
          <label className="v2-field"><span>Set a monthly target (₹)</span>
            <span className="flex gap-2"><input className="v2-input" type="number" inputMode="numeric" min={0} step={1000} placeholder="500000" value={draft ?? ''} onChange={(e) => setDraft(e.target.value)} /><button type="submit" className="v2-btn ink">Save</button></span>
          </label>
          <p className="v2-faint mt-2 text-[12px]">Saved in this browser only.</p>
        </form>
      ) : (
        <div className="mt-auto pt-5">
          <div className="relative">
            <span className="v2-meter !h-3"><motion.i initial={{ width: 0 }} animate={{ width: share + '%' }} transition={{ duration: 0.9, ease: EXPO, delay: 0.2 }} style={{ transition: 'none' }} /></span>
            <span aria-hidden="true" className="absolute -bottom-1 -top-1 w-[2px] rounded" style={{ left: `${(day / days) * 100}%`, background: 'var(--v-c4)' }} />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[13px]">
            <Tag tone={!left || ahead ? 'good' : 'warn'}>{!left ? 'Goal reached' : ahead ? 'On track' : 'Behind pace'}</Tag>
            <span className="v2-muted">{Math.round((collected / goal) * 100)}% done, day {day} of {days}</span>
          </div>
          {left > 0 && <p className="v2-faint mt-2 text-[12.5px]">{inr(left / daysLeft)} a day would reach it.</p>}
        </div>
      )}
    </div>
  );
}

export function MoneyDetails({ d }: { d: any }) {
  const rows: [string, number, string, string][] = [
    ['Average booking', d.avgBookingValue || 0, 'Bookings made in this period', V2 + '/bookings'],
    ['Unpaid pending bookings', d.pendingBalance || 0, 'Not confirmed yet, all time', V2 + '/bookings?quick=pending'],
    ['Refunds given', d.refunded || 0, 'Already taken off collections, all time', '/admin/payments'],
    ['Partner margin', d.partnerCommission || 0, 'What you keep on partner bookings, all time', V2 + '/bookings?quick=referrals'],
  ];
  return (
    <>
      <header className="v2-card-head"><h3 className="v2-h">Money details</h3><Link className="v2-link" href="/admin/payments">Payments</Link></header>
      <ul className="v2-list">
        {rows.map(([k, v, note, href]) => (
          <li key={k}><Link href={href} className="v2-line"><span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] font-semibold">{k}</span><span className="v2-faint block truncate text-[12.5px]">{note}</span></span><b className="text-[15px] font-semibold">{inr(v)}</b><ArrowRight size={14} className="v2-faint" /></Link></li>
        ))}
      </ul>
    </>
  );
}

type Recent = { id: string; name: string; trip: string; pax: number; status: string; total: number; paid: number; departure: string | null; createdAt: string; offline: boolean };
export function RecentBookings({ rows }: { rows: Recent[] }) {
  return (
    <>
      <header className="v2-card-head"><h3 className="v2-h">Latest bookings</h3><Link className="v2-link" href={V2 + '/bookings'}>All bookings</Link></header>
      {!rows.length && <p className="v2-empty">New bookings will show up here.</p>}
      <ul className="v2-list">
        {rows.map((b) => {
          const off = ['cancelled', 'rejected'].includes(b.status), share = b.total > 0 ? Math.min(100, (b.paid / b.total) * 100) : 0;
          return (
            <li key={b.id}><Link href={`${V2}/bookings?open=${b.id}`} className="v2-line">
              <Avatar name={b.name} size={36} />
              <span className="min-w-0 flex-1"><b className="block truncate text-[13.5px] font-semibold">{b.name}</b><span className="v2-faint block truncate text-[12.5px]">{b.trip}{b.departure ? `, ${fmtDay(b.departure)}` : ''} · {plural(b.pax, 'person', 'people')}</span></span>
              <span className="w-[104px] flex-none max-sm:hidden">{b.total > 0 && !off && <><span className="v2-meter"><i style={{ width: share + '%', background: share >= 100 ? 'var(--v-up)' : undefined }} /></span><span className="v2-faint mt-1 block text-[11.5px]">{share >= 100 ? 'Fully paid' : `${inrShort(b.paid)} of ${inrShort(b.total)}`}</span></>}</span>
              <span className="flex-none text-right sm:w-[118px]"><Tag tone={toneOf(b.status)}>{statusLabel(b.status, 'booking')}</Tag><span className="v2-faint mt-1 block text-[11.5px]">{timeAgo(b.createdAt)}</span></span>
            </Link></li>
          );
        })}
      </ul>
    </>
  );
}

/* ── Who books and how ── */
export function Sources({ s }: { s: { website: number; offline: number; partner: number } }) {
  const rows = [{ k: 'Website', n: s.website, c: 'var(--v-d1)' }, { k: 'Added by you', n: s.offline, c: 'var(--v-d2)' }, { k: 'Partners', n: s.partner, c: 'var(--v-d3)' }];
  const total = s.website + s.offline + s.partner;
  return (
    <>
      <header className="v2-card-head"><h3 className="v2-h">Where bookings come from</h3></header>
      {!total ? <p className="v2-empty">No bookings in this period.</p> : (
        <>
          <div className="flex h-10 gap-[3px]" aria-hidden="true">{rows.filter((r) => r.n).map((r) => <motion.span key={r.k} className="rounded-[11px]" style={{ background: r.c, minWidth: 8, boxShadow: 'inset 0 0 0 1px var(--v-line)' }} initial={{ flexGrow: 0.001 }} animate={{ flexGrow: r.n / total }} transition={{ duration: 0.8, ease: EXPO, delay: 0.2 }} />)}</div>
          <ul className="mt-3">
            {rows.map((r) => <li key={r.k} className="flex items-center gap-3 py-1.5 text-[13.5px]"><i className="h-2.5 w-2.5 flex-none rounded-[3px]" style={{ background: r.c }} /><span className="v2-muted flex-1">{r.k}</span><b className="font-semibold">{num(r.n)}</b><span className="v2-faint w-9 text-right text-[12.5px]">{Math.round((r.n / total) * 100)}%</span></li>)}
          </ul>
        </>
      )}
    </>
  );
}

const top = (v: number[]) => v.indexOf(Math.max(...v));
export function GroupSizes({ v }: { v: number[] }) {
  const names = ['Solo', 'Pairs', 'Threes', 'Fours', '5 or more'];
  const total = v.reduce((a, b) => a + b, 0);
  return (
    <>
      <header className="v2-card-head"><h3 className="v2-h">Group size</h3>{total > 0 && <span className="v2-muted text-[12.5px]">Mostly {names[top(v)].toLowerCase()}</span>}</header>
      {total ? <Columns label="Bookings by number of travellers" items={names.map((label, i) => ({ label, value: v[i] || 0 }))} /> : <p className="v2-empty">No bookings in this period.</p>}
    </>
  );
}
export function LeadTimes({ v }: { v: number[] }) {
  const names = ['0–3 days', '4–7 days', '8–14 days', '15–30 days', 'Over 30'];
  const total = v.reduce((a, b) => a + b, 0);
  const late = total ? Math.round((((v[0] || 0) + (v[1] || 0)) / total) * 100) : 0;
  return (
    <>
      <header className="v2-card-head"><h3 className="v2-h">How early people book</h3>{total > 0 && <span className="v2-muted text-[12.5px]">{late}% within a week of leaving</span>}</header>
      {total ? <Columns label="Bookings by days before departure" items={names.map((label, i) => ({ label, value: v[i] || 0 }))} /> : <p className="v2-empty">No dated bookings in this period.</p>}
    </>
  );
}

/* ── Customers and offers ── */
export function Customers({ d }: { d: any }) {
  const { total = 0, returning = 0 } = d.customers || {};
  const share = total ? (returning / total) * 100 : 0;
  const verified = d.totalUsers ? Math.round((d.verifiedUsers / d.totalUsers) * 100) : 0;
  return (
    <>
      <header className="v2-card-head"><h3 className="v2-h">Customers</h3><Link className="v2-link" href={V2 + '/users'}>All users</Link></header>
      <div className="flex flex-wrap items-center gap-x-7 gap-y-5">
        <div className="relative h-[132px] w-[132px] flex-none">
          <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" role="img" aria-label={`${Math.round(share)}% returning customers`}>
            <circle cx="60" cy="60" r="50" fill="none" stroke="var(--v-well)" strokeWidth={13} />
            {share > 0 && <motion.circle cx="60" cy="60" r="50" fill="none" stroke="var(--v-c1)" strokeWidth={13} strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: share / 100 }} transition={{ duration: 1, ease: EXPO, delay: 0.2 }} />}
          </svg>
          <div className="absolute inset-0 grid place-content-center text-center"><b className="text-[24px] font-semibold leading-tight tracking-[-.03em]">{Math.round(share)}%</b><small className="v2-faint text-[11.5px]">came back</small></div>
        </div>
        <dl className="v2-dl min-w-[190px] flex-1">
          <div><dt>Booked in this period</dt><dd>{plural(total, 'customer')}</dd></div>
          <div><dt>First booking</dt><dd>{num(total - returning)}</dd></div>
          <div><dt>Had booked before</dt><dd>{num(returning)}</dd></div>
          <div className="border-t pt-2" style={{ borderColor: 'var(--v-line)' }}><dt>All accounts</dt><dd>{num(d.totalUsers || 0)}</dd></div>
          <div><dt>Email verified</dt><dd>{verified}%</dd></div>
        </dl>
      </div>
    </>
  );
}

export function Coupons({ version }: { version: string }) {
  const [c, setC] = useState<any>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    fetch('/api/admin/coupons?summary=1', { cache: 'no-store', signal: ctrl.signal })
      .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then((j) => { setC(j); setFailed(false); })
      .catch(() => { if (!ctrl.signal.aborted) setFailed(true); });
    return () => ctrl.abort();
  }, [version]);
  const months = Array.from({ length: 6 }, (_, i) => {
    const m = new Date((c?.today || '2000-01-01').slice(0, 7) + '-01T00:00:00Z');
    m.setUTCMonth(m.getUTCMonth() - 5 + i);
    const row = (c?.trend || []).find((t: any) => String(t.month).slice(0, 7) === m.toISOString().slice(0, 7));
    return { label: m.toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' }), value: Number(row?.uses) || 0 };
  });
  const links: [string, number, string][] = c ? [['Working now', c.counts?.active || 0, 'active'], ['Ending soon', c.counts?.expiring || 0, 'expiring'], ['Need review', c.counts?.review || 0, 'review']] : [];
  return (
    <>
      <header className="v2-card-head"><h3 className="v2-h">Coupons</h3><Link className="v2-link" href={V2 + '/coupons'}>Coupon Studio</Link></header>
      {failed && !c ? <p className="v2-empty">Coupon figures could not be loaded.</p> : !c ? <Bones rows={3} h={44} /> : (
        <div className="flex flex-wrap gap-x-7 gap-y-5">
          <div className="min-w-[180px] flex-1">
            <p className="v2-num">{inr(Number(c.discounts) || 0)}</p>
            <p className="v2-muted mt-1 text-[13px]">discount given over {plural(Number(c.redemptions) || 0, 'use')}, all time</p>
            <ul className="mt-3">{links.map(([k, n, s]) => <li key={k}><Link href={`${V2}/coupons?status=${s}`} className="v2-line !py-1.5 text-[13.5px]"><span className="v2-muted flex-1">{k}</span><b className="font-semibold">{num(n)}</b><ArrowRight size={14} className="v2-faint" /></Link></li>)}</ul>
          </div>
          <div className="min-w-[210px] flex-1"><p className="v2-faint mb-1 text-[12px]">Uses each month</p><Columns label="Coupon uses by month" items={months} /></div>
        </div>
      )}
    </>
  );
}
