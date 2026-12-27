'use client';

import { type CSSProperties, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, CalendarRange, Check, ChevronDown, Download, RefreshCw, SlidersHorizontal } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { fmtDay, timeAgo } from '@/components/admin/dashboard/utils';
import type { InboxData } from '@/components/admin/dashboard/ActionInbox';
import { useAdminLive } from '@/components/admin/live/AdminLiveProvider';
import { Heatmap, MiniBars, PaymentDonut, type Point, Spark } from '@/components/admin-v2/charts';
import { Activity, Collection, Coupons, Customers, Departures, Funnel, Goal, GroupSizes, Kpi, LeadTimes, MoneyDetails, Needs, RecentBookings, Shortcuts, Sources, Today, TopTrips, Trend } from '@/components/admin-v2/DashboardCards';
import { V2 } from '@/components/admin-v2/nav';
import { CALM, Field, Land, LoadError, PageHead, Segmented, Sheet, plural, usePopover } from '@/components/admin-v2/ui';
import Loading from './loading';

/* ── Date ranges, on the India calendar ── */
const DAY = 86_400_000;
const istDay = (ms: number) => new Date(ms + 330 * 60000).toISOString().slice(0, 10);
const RANGES = { '1d': 'Today', '1w': '7 days', '1m': '30 days', '3m': '90 days', yesterday: 'Yesterday', month: 'This month', lastMonth: 'Last month', year: 'This year', custom: 'Custom dates' };
type Range = keyof typeof RANGES;
const QUICK: Range[] = ['1d', '1w', '1m', '3m'];
const MORE: Range[] = ['yesterday', 'month', 'lastMonth', 'year', 'custom'];
const LENGTH: Partial<Record<Range, number>> = { '1d': 1, '1w': 7, '1m': 30, '3m': 90 };
const RANGE_KEY = 'gk_admin_v2_range';
function datesOf(range: Range, custom: { from: string; to: string }): { from: string; to: string } {
  const today = istDay(Date.now()), back = (n: number) => istDay(Date.now() - n * DAY);
  if (range === 'custom') return custom;
  if (range === 'yesterday') return { from: back(1), to: back(1) };
  if (range === 'month') return { from: today.slice(0, 8) + '01', to: today };
  if (range === 'lastMonth') {
    const last = new Date(Date.parse(today.slice(0, 8) + '01T00:00:00Z') - DAY).toISOString().slice(0, 10);
    return { from: last.slice(0, 8) + '01', to: last };
  }
  if (range === 'year') return { from: today.slice(0, 5) + '01-01', to: today };
  return { from: back((LENGTH[range] || 30) - 1), to: today };
}

/* ── Cards and sections. `w` is the width out of 12; a row whose neighbours are hidden stretches to fill. ── */
const CARDS = {
  today: { label: 'Today at a glance', w: 8 }, shortcuts: { label: 'Shortcuts', w: 4 },
  kpis: { label: 'Key figures', w: 12 }, collection: { label: 'Payment collection', w: 4 }, trend: { label: 'Trend chart', w: 8 }, goal: { label: 'Monthly goal', w: 4 }, money: { label: 'Money details', w: 8 },
  needs: { label: 'Needs you', w: 7 }, departures: { label: 'Departures', w: 5 }, recent: { label: 'Latest bookings', w: 8 }, activity: { label: 'Live activity', w: 4 },
  heat: { label: 'When people book', w: 7 }, payments: { label: 'Payment methods', w: 5 }, trips: { label: 'Top trips', w: 4 }, funnel: { label: 'Booking funnel', w: 4 }, sources: { label: 'Where bookings come from', w: 4 }, group: { label: 'Group size', w: 6 }, lead: { label: 'How early people book', w: 6 },
  customers: { label: 'Customers', w: 6 }, coupons: { label: 'Coupons', w: 6 },
};
type CardId = keyof typeof CARDS;
const SECTIONS: Record<string, { title: string; cards: CardId[] }> = {
  today: { title: 'Today', cards: ['today', 'shortcuts'] },
  money: { title: 'Performance', cards: ['kpis', 'collection', 'trend', 'goal', 'money'] },
  work: { title: 'Work and activity', cards: ['needs', 'departures', 'recent', 'activity'] },
  insight: { title: 'How people book', cards: ['heat', 'payments', 'trips', 'funnel', 'sources', 'group', 'lead'] },
  growth: { title: 'Customers and offers', cards: ['customers', 'coupons'] },
};
const LAYOUT_KEY = 'gk_admin_v2_dashboard';
interface Layout { order: string[]; hidden: CardId[]; compact: boolean }
const DEFAULT: Layout = { order: Object.keys(SECTIONS), hidden: [], compact: false };

/** Packs cards into rows of 12 and widens short rows. `m` is the same for a two-column screen. */
function pack(ids: CardId[]): { id: CardId; w: number; m: number }[] {
  const out = ids.map((id) => ({ id, w: CARDS[id].w, m: CARDS[id].w <= 6 ? 6 : 12 }));
  const fill = (row: typeof out) => { for (let left = 12 - row.reduce((s, c) => s + c.w, 0); left > 0; left--) row.reduce((a, b) => (b.w < a.w ? b : a)).w++; };
  let row: typeof out = [];
  for (const c of out) {
    if (row.reduce((s, x) => s + x.w, 0) + c.w > 12) { fill(row); row = []; }
    row.push(c);
  }
  if (row.length) fill(row);
  // Two columns: halves pair up wherever they are (dense grid), so only an odd one out takes a whole row.
  const halves = out.filter((c) => c.m === 6);
  if (halves.length % 2) halves[halves.length - 1].m = 12;
  return out;
}

function useLayout() {
  const [layout, setLayout] = useState<Layout>(DEFAULT);
  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(LAYOUT_KEY) || '{}');
      const known = (Array.isArray(s.order) ? s.order : []).filter((id: string) => SECTIONS[id]);
      setLayout({ order: Array.from(new Set([...known, ...DEFAULT.order])) as string[], hidden: (Array.isArray(s.hidden) ? s.hidden : []).filter((id: string) => id in CARDS), compact: s.compact === true });
    } catch { /* storage blocked or unreadable */ }
  }, []);
  const save = (v: Partial<Layout>) => { const n = { ...layout, ...v }; setLayout(n); try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(n)); } catch { /* ignore */ } };
  return { layout, save };
}

/** Loads the figures for a range, keeps them fresh, and never lets an old answer replace a newer one. */
function useDashboard(from: string, to: string) {
  const { dataVersion } = useAdminLive();
  const [data, setData] = useState<any>(null);
  const [state, setState] = useState<'busy' | 'idle' | 'done'>('busy');
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  const load = useCallback(async (quiet = false, manual = false) => {
    if (quiet && request.current) return;
    request.current?.abort();
    request.current = null;
    if (!from || !to || from > to) { setState('idle'); return; }
    const ctrl = (request.current = new AbortController());
    const timer = setTimeout(() => ctrl.abort('timeout'), 30_000);
    if (!quiet) { setState('busy'); setError(''); }
    try {
      const q = new URLSearchParams({ from: new Date(from + 'T00:00:00+05:30').toISOString(), to: new Date(to + 'T23:59:59.999+05:30').toISOString() });
      const res = await fetch('/api/admin/dashboard?' + q, { cache: 'no-store', signal: ctrl.signal });
      if (!res.ok) throw new Error();
      const json = await res.json();
      if (ctrl.signal.aborted) return;
      setData(json);
      setError('');
      setState(manual ? 'done' : 'idle');
    } catch {
      if (ctrl.signal.aborted && ctrl.signal.reason !== 'timeout') return;
      setError('Could not update the dashboard figures.');
      setState('idle');
    } finally {
      clearTimeout(timer);
      if (request.current === ctrl) request.current = null;
    }
  }, [from, to]);
  useEffect(() => { load(); return () => request.current?.abort(); }, [load]);
  const seen = useRef(dataVersion);
  useEffect(() => { if (seen.current !== dataVersion) { seen.current = dataVersion; load(true); } }, [dataVersion, load]);
  useEffect(() => {
    const quiet = () => { if (document.visibilityState === 'visible') load(true); };
    const t = setInterval(quiet, 60_000);
    document.addEventListener('visibilitychange', quiet);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', quiet); };
  }, [load]);
  useEffect(() => { if (state !== 'done') return; const t = setTimeout(() => setState('idle'), 1800); return () => clearTimeout(t); }, [state]);
  return { data, state, error, load };
}


export default function DashboardV2() {
  const [range, setRange] = useState<Range>('1m');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const [arranging, setArranging] = useState(false);
  const { layout, save } = useLayout();
  const more = usePopover('v2-range');
  useEffect(() => {
    try { const s = localStorage.getItem(RANGE_KEY); if (s && s in RANGES && s !== 'custom') setRange(s as Range); } catch { /* storage blocked */ }
  }, []);
  const pick = (r: Range) => { setRange(r); more.setOpen(false); try { if (r !== 'custom') localStorage.setItem(RANGE_KEY, r); } catch { /* ignore */ } };
  const today = istDay(Date.now());
  const { from, to } = datesOf(range, custom);
  const { data: d, state, error, load } = useDashboard(from, to);
  const { toast } = useAdminLive();

  /* WhatsApp balance reminders. A booking cannot be reminded twice within 10 minutes. */
  const [justSent, setJustSent] = useState<Record<string, string>>({});
  const [sending, setSending] = useState('');
  const last: Record<string, string> = { ...d?.lastReminder, ...justSent };
  const recent = (id: string) => !!last[id] && Date.now() - Date.parse(last[id]) < 600_000;
  const remind = async (key: string, bookingIds: string[], label: string) => {
    const ids = Array.from(new Set(bookingIds)).filter((id) => !recent(id));
    if (sending || !ids.length) return;
    if (ids.length > 100) { toast('Send up to 100 reminders at once.', 'error'); return; }
    if (!window.confirm(`Send WhatsApp balance reminders for ${plural(ids.length, 'booking')}?\n${label}`)) return;
    setSending(key);
    try {
      const res = await fetch('/api/admin/dashboard/remind', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bookingIds: ids }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not send reminders');
      const results: { bookingId: string; ok: boolean; reason?: string }[] = json.results || [];
      const ok = results.filter((r) => r.ok).map((r) => r.bookingId);
      const why = results.find((r) => !r.ok)?.reason;
      if (!ok.length) throw new Error(why || 'Nothing was sent');
      setJustSent((s) => ({ ...s, ...Object.fromEntries(ok.map((id) => [id, new Date().toISOString()])) }));
      if (ok.length < ids.length) toast(`Sent ${ok.length}, ${ids.length - ok.length} failed (${why || 'error'})`, 'error');
      else toast('WhatsApp reminder sent to ' + label);
    } catch (e: any) { toast(e.message || 'Could not send reminders', 'error'); } finally { setSending(''); }
  };

  const hour = new Date(Date.now() + 330 * 60000).getUTCHours();
  const hello = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const inbox: InboxData = d?.inbox || { approvals: [], cashPending: [], dueSoon: [], lowFill: [] };
  const needs = inbox.approvals.length + inbox.cashPending.length + inbox.dueSoon.length + inbox.lowFill.length + (d?.unresolvedErrors ? 1 : 0);
  const p = d?.period || {}, before = d?.prev || {}, series: Point[] = d?.series || [];
  const bookingsHref = d ? `${V2}/bookings?createdFrom=${istDay(Date.parse(p.from))}&createdTo=${istDay(Date.parse(p.to))}` : V2 + '/bookings';

  const exportCsv = () => {
    const rows = [['From', 'To', 'Collected (INR)', 'Bookings', 'Travellers', 'New sign-ups'], ...series.map((s) => [s.day, s.end, s.collected, s.bookings, s.travellers, s.users])];
    const url = URL.createObjectURL(new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url; a.download = `ghumakkars-dashboard-${series[0].day}-to-${series[series.length - 1].end}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };


  const view: Record<CardId, () => ReactNode> = {
    today: () => <Today d={d} />, shortcuts: () => <Shortcuts />,
    kpis: () => (
      <div className="v2-kpis">
        <Kpi i={0} tone="sky" label="Collected" cur={p.collected || 0} prev={before.collected || 0} money href="/admin/payments" more="See payments"><Spark values={series.map((s) => s.collected)} /></Kpi>
        <Kpi i={1} tone="mint" label="Bookings" cur={p.bookings || 0} prev={before.bookings || 0} href={bookingsHref} more="See bookings"><MiniBars values={series.map((s) => s.bookings)} /></Kpi>
        <Kpi i={2} tone="lemon" label="Travellers" cur={p.travellers || 0} prev={before.travellers || 0} href={bookingsHref + '&seated=1'} more="See seated bookings"><MiniBars thin values={series.map((s) => s.travellers)} /></Kpi>
        <Kpi i={3} tone="coral" label="New sign-ups" cur={p.newUsers || 0} prev={before.newUsers || 0} href={V2 + '/users'} more="See users"><Spark values={series.map((s) => s.users)} /></Kpi>
      </div>
    ),
    collection: () => <Collection d={d} />, trend: () => <Trend d={d} />, goal: () => <Goal collected={d.collectedThisMonth || 0} />, money: () => <MoneyDetails d={d} />,
    needs: () => <Needs {...{ inbox, last, recent, remind, sending }} errors={d.unresolvedErrors || 0} />, departures: () => <Departures items={d.departures || []} {...{ recent, remind, sending }} />,
    recent: () => <RecentBookings rows={d.recentBookings || []} />, activity: () => <Activity />,
    heat: () => <Heatmap heat={d.bookingHeat || []} />, payments: () => <PaymentDonut mix={d.paymentMix || []} />, trips: () => <TopTrips trips={d.topTrips || []} />, funnel: () => <Funnel p={d.pipeline} />,
    sources: () => <Sources s={d.sources || { website: 0, offline: 0, partner: 0 }} />, group: () => <GroupSizes v={d.groupSizes || []} />, lead: () => <LeadTimes v={d.leadTimes || []} />,
    customers: () => <Customers d={d} />, coupons: () => <Coupons version={today} />,
  };
  const sections = layout.order.map((id) => ({ id, cards: SECTIONS[id].cards.filter((c) => !layout.hidden.includes(c)) })).filter((x) => x.cards.length);


  return (
    <>
      <PageHead title={d ? hello + (d.adminName ? `, ${d.adminName}` : '') : 'Dashboard'} sub={
        <>
          {d && (needs ? <a href="#needs" className="v2-tag" data-tone="warn">{plural(needs, 'thing')} need{needs === 1 ? 's' : ''} you</a> : <span className="v2-tag" data-tone="good">Nothing waiting on you</span>)}
          <span role="status">{state === 'busy' ? 'Updating figures…' : state === 'done' ? 'Figures updated' : d ? 'Updated ' + timeAgo(d.generatedAt) : ''}</span>
        </>
      }>
        <div className="v2-xscroll max-sm:w-full"><Segmented label="Date range" items={QUICK.map((id) => ({ id, label: RANGES[id] }))} value={range} onChange={pick} /></div>
        <div ref={more.root} className="relative">
          <button type="button" className={`v2-btn ${MORE.includes(range) ? 'ink' : ''}`} aria-haspopup="menu" aria-expanded={more.open} onClick={() => more.setOpen(!more.open)}><CalendarRange size={16} />{MORE.includes(range) ? RANGES[range] : 'More dates'}<ChevronDown size={14} /></button>
          <AnimatePresence>
            {more.open && (
              <motion.div role="menu" className="v2-pop left-0 top-[calc(100%+8px)] w-52 sm:left-auto sm:right-0" initial={{ opacity: 0, y: -6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, transition: { duration: 0.12 } }} transition={{ duration: 0.25, ease: CALM }}>
                {MORE.map((r) => <button key={r} type="button" role="menuitemradio" aria-checked={r === range} className="v2-item" onClick={() => pick(r)}>{RANGES[r]}{r === range && <Check size={15} className="ml-auto" />}</button>)}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <button type="button" className="v2-btn icon" aria-label="Refresh" title="Refresh" disabled={state === 'busy'} onClick={() => load(false, true)}>{state === 'done' ? <Check size={17} /> : <RefreshCw size={16} className={state === 'busy' ? 'v2-spin' : ''} />}</button>
        <button type="button" className="v2-btn icon" aria-label="Download figures (CSV)" title="Download figures (CSV)" disabled={!series.length} onClick={exportCsv}><Download size={16} /></button>
        <button type="button" className="v2-btn icon" aria-label="Customise dashboard" title="Customise dashboard" onClick={() => setArranging(true)}><SlidersHorizontal size={16} /></button>
      </PageHead>

      {range === 'custom' && (
        <div className="v2-pane mb-4 flex flex-wrap gap-3 p-4">
          <Field label="From"><input type="date" className="v2-input" value={custom.from} max={custom.to || today} onChange={(e) => setCustom({ ...custom, from: e.target.value })} /></Field>
          <Field label="To"><input type="date" className="v2-input" value={custom.to} min={custom.from} max={today} onChange={(e) => setCustom({ ...custom, to: e.target.value })} /></Field>
          {!(custom.from && custom.to && custom.from <= custom.to) && <p className="v2-muted self-end pb-2.5 text-[13px]">Pick both dates{d ? '. Figures below are for the previous range.' : '.'}</p>}
        </div>
      )}
      {error && <LoadError message={error + (d ? ' Showing the last ones loaded.' : '')} retry={() => load()} />}
      {d?.limited && <p role="alert" className="v2-note mb-4">Some data reached a reporting limit, so totals may be incomplete.</p>}

      {!d ? !error && <Loading /> : (
        <div className="v2-cq" data-compact={layout.compact || undefined} aria-busy={state === 'busy'} style={{ opacity: state === 'busy' ? 0.6 : 1, transition: 'opacity .25s' }}>
          {sections.map(({ id, cards }, si) => (
            <section key={id} className="v2-section" aria-labelledby={'v2-s-' + id}>
              <h2 id={'v2-s-' + id} className="v2-section-title">{SECTIONS[id].title}{['money', 'insight'].includes(id) && <span>{fmtDay(istDay(Date.parse(p.from)))}{istDay(Date.parse(p.from)) === istDay(Date.parse(p.to)) ? '' : ` to ${fmtDay(istDay(Date.parse(p.to)))}`}</span>}</h2>
              <div className="v2-cards">
                {pack(cards).map(({ id: c, w, m }, i) => (
                  <Land key={c} id={c === 'needs' ? 'needs' : undefined} i={Math.min(si * 2 + i, 8)} label={CARDS[c].label} className={BARE.includes(c) ? '' : `${c === 'collection' ? 'v2-ocean' : 'v2-pane'} v2-pad v2-card scroll-mt-24`} style={{ '--w': w, '--m': m } as CSSProperties}>{view[c]()}</Land>
                ))}
              </div>
            </section>
          ))}
          {!sections.length && <div className="v2-pane v2-empty"><b>Every card is hidden</b><button type="button" className="v2-link" onClick={() => save(DEFAULT)}>Show them all again</button></div>}
          <p className="v2-faint mx-auto mt-6 max-w-3xl text-center text-[12px]">Changes compare with the same number of days just before. Dates use India time. Collections leave out partner bookings and subtract refunds on the original payment date.</p>
        </div>
      )}

      <Sheet open={arranging} title="Customise dashboard" sub="Saved in this browser" onClose={() => setArranging(false)} footer={<><button type="button" className="v2-btn" onClick={() => save(DEFAULT)}>Reset</button><button type="button" className="v2-btn ink" onClick={() => setArranging(false)}>Done</button></>}>
        <Toggle label="Compact spacing" on={layout.compact} set={(compact) => save({ compact })} />
        {layout.order.map((id, i) => {
          const move = (by: number) => { const o = [...layout.order]; [o[i], o[i + by]] = [o[i + by], o[i]]; save({ order: o }); };
          return (
            <section key={id} className="rounded-[18px] p-4" style={{ boxShadow: 'inset 0 0 0 1px var(--v-line-2)' }}>
              <div className="mb-1 flex items-center gap-1"><h3 className="v2-h flex-1">{SECTIONS[id].title}</h3>
                <button type="button" className="v2-btn ghost icon sm" disabled={!i} aria-label={`Move ${SECTIONS[id].title} up`} title="Move up" onClick={() => move(-1)}><ArrowUp size={16} /></button>
                <button type="button" className="v2-btn ghost icon sm" disabled={i === layout.order.length - 1} aria-label={`Move ${SECTIONS[id].title} down`} title="Move down" onClick={() => move(1)}><ArrowDown size={16} /></button>
              </div>
              {SECTIONS[id].cards.map((c) => <Toggle key={c} label={CARDS[c].label} on={!layout.hidden.includes(c)} set={(on) => save({ hidden: on ? layout.hidden.filter((x) => x !== c) : [...layout.hidden, c] })} />)}
            </section>
          );
        })}
      </Sheet>
    </>
  );
}

// These cards draw their own surfaces.
const BARE: CardId[] = ['kpis', 'shortcuts'];

function Toggle({ label, on, set }: { label: string; on: boolean; set: (on: boolean) => void }) {
  return <button type="button" role="switch" aria-checked={on} className="flex w-full items-center justify-between gap-3 py-2 text-left text-[13.5px] font-semibold" onClick={() => set(!on)}>{label}<span aria-hidden="true" className="v2-switch" data-on={on}><i /></span></button>;
}
