'use client';

import { useMemo, useState } from 'react';
import { many } from '@/components/admin/b2b/parts';
import { Head, useDesk } from '@/components/admin/b2b/Shell';
import type { AdminB2BBooking } from '@/components/admin/b2b/types';
import s from '@/components/admin/b2b/desk.module.css';
import { rupees } from '@/lib/b2b/money';

const DAY = 864e5;
const PERIODS = [
  { key: '30', label: '30 days', days: 30, before: 'the 30 days before' },
  { key: '90', label: '90 days', days: 91, before: 'the 90 days before' },
  { key: '365', label: '12 months', days: 365, before: 'the year before' },
  { key: 'all', label: 'All time', days: 0, before: '' },
] as const;

/** A day in India as a number, so days can be counted. */
const dayNo = (iso: string | Date) => Math.floor((new Date(iso).getTime() + 5.5 * 36e5) / DAY);
const dayText = (no: number, form: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) => new Date(no * DAY).toLocaleDateString('en-IN', { timeZone: 'UTC', ...form });
/** ₹0, ₹50K, ₹1.5L */
const compact = (n: number) => (n >= 1e5 ? `₹${+(n / 1e5).toFixed(2)}L` : n >= 1e3 ? `₹${+(n / 1e3).toFixed(1)}K` : `₹${n}`);

interface Slot { label: string; short: string; from: number; to: number; sales: number; bookings: number; seats: number }

/** Days for 30 days, weeks for 90, months for more. */
function slots(live: AdminB2BBooking[], days: number): Slot[] {
  const today = dayNo(new Date());
  const out: Slot[] = [];
  const add = (label: string, short: string, from: number, to: number) => out.push({ label, short, from, to, sales: 0, bookings: 0, seats: 0 });
  if (days === 30) for (let d = today - 29; d <= today; d++) add(dayText(d), dayText(d), d, d);
  else if (days === 91) for (let d = today - 90; d <= today; d += 7) add(`${dayText(d)} to ${dayText(d + 6)}`, dayText(d), d, d + 6);
  else {
    const now = new Date(today * DAY);
    const first = live.length ? new Date(Math.min(...live.map((b) => dayNo(b.created_at))) * DAY) : now;
    const age = (now.getUTCFullYear() - first.getUTCFullYear()) * 12 + now.getUTCMonth() - first.getUTCMonth();
    for (let back = days ? 11 : Math.max(5, age); back >= 0; back--) {
      const from = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1) / DAY;
      const to = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back + 1, 1) / DAY - 1;
      add(dayText(from, { month: 'long', year: 'numeric' }), dayText(from, { month: 'short' }), from, to);
    }
  }
  live.forEach((b) => {
    const slot = out.find((x) => dayNo(b.created_at) >= x.from && dayNo(b.created_at) <= x.to);
    if (slot) { slot.sales += b.total; slot.bookings += 1; slot.seats += b.travellers.length; }
  });
  return out;
}

const totals = (list: AdminB2BBooking[]) => ({ sales: list.reduce((n, b) => n + b.total, 0), bookings: list.length, seats: list.reduce((n, b) => n + b.travellers.length, 0) });

export default function B2BAnalytics() {
  const { data } = useDesk();
  const [key, setKey] = useState<typeof PERIODS[number]['key']>('30');
  const period = PERIODS.find((p) => p.key === key)!;
  const view = useMemo(() => {
    const today = dayNo(new Date());
    // Twelve months are whole calendar months, like the columns.
    const now = new Date(today * DAY);
    const start = period.key === '365' ? Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1) / DAY : today - period.days + 1;
    const within = (from: number, to: number) => data.bookings.filter((b) => !period.days || (dayNo(b.created_at) >= from && dayNo(b.created_at) <= to));
    const all = within(start, today);
    const live = all.filter((b) => b.status !== 'cancelled');
    const before = period.days ? within(start - (today - start + 1), start - 1).filter((b) => b.status !== 'cancelled') : [];
    const group = (name: (b: AdminB2BBooking) => string) => {
      const map = new Map<string, AdminB2BBooking[]>();
      live.forEach((b) => map.set(name(b), [...(map.get(name(b)) || []), b]));
      return Array.from(map, ([label, list]) => ({ label, ...totals(list) })).sort((a, b) => b.sales - a.sales);
    };
    const priced = live.filter((b) => b.customer_price !== null);
    return {
      slots: slots(live, period.days), now: totals(live), was: totals(before), hadBefore: before.length > 0,
      cancelled: all.length - live.length, sellers: group((b) => b.company), trips: group((b) => b.trip.title),
      earned: priced.reduce((n, b) => n + b.customer_price! - b.total, 0), priced: priced.length,
    };
  }, [data.bookings, period]);

  const change = (now: number, was: number, write: (n: number) => string) => {
    if (!view.hadBefore) return null;
    return <small>{now === was ? `Same as ${period.before}` : `${write(Math.abs(now - was))} ${now > was ? 'more' : 'less'} than ${period.before}`}</small>;
  };
  const plain = (n: number) => n.toLocaleString('en-IN');

  return (
    <>
      <Head title="Analytics">
        <div className={s.choice} role="group" aria-label="Time">
          {PERIODS.map((p) => <button key={p.key} type="button" aria-pressed={key === p.key} onClick={() => setKey(p.key)}>{p.label}</button>)}
        </div>
      </Head>
      <dl className={s.figures}>
        <div><dt>Sales to sellers</dt><dd>{rupees(view.now.sales)}</dd>{change(view.now.sales, view.was.sales, rupees)}</div>
        <div><dt>Bookings</dt><dd>{plain(view.now.bookings)}</dd>{view.cancelled > 0 ? <small>{view.cancelled} more cancelled, not counted</small> : change(view.now.bookings, view.was.bookings, plain)}</div>
        <div><dt>Travellers</dt><dd>{plain(view.now.seats)}</dd>{change(view.now.seats, view.was.seats, plain)}</div>
        <div><dt>Sellers’ own profit</dt><dd>{view.priced ? rupees(view.earned) : 'Not known'}</dd><small>{view.priced ? `From ${many(view.priced, 'booking')} with a customer price` : 'No booking with a customer price'}</small></div>
      </dl>

      <section className={s.card}>
        <h2>Sales by {period.key === '30' ? 'day' : period.key === '90' ? 'week' : 'month'} booked</h2>
        <Columns slots={view.slots} />
      </section>
      <div className={s.halves}>
        <section className={s.card}><h2>Sellers</h2><Bars rows={view.sellers} /></section>
        <section className={s.card}><h2>Trips</h2><Bars rows={view.trips} /></section>
      </div>
    </>
  );
}

/** Round steps for the axis: 0, 5K, 10K, 15K. */
function axis(max: number): number[] {
  const rough = Math.max(max, 1000) / 3;
  const unit = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * unit).find((m) => m >= rough)!;
  const count = Math.max(1, Math.ceil(max / step));
  return Array.from({ length: max ? count + 1 : 4 }, (_, i) => i * step);
}

function Columns({ slots: list }: { slots: Slot[] }) {
  const [at, setAt] = useState<number | null>(null);
  const max = Math.max(...list.map((x) => x.sales));
  const lines = axis(max);
  const top = lines[lines.length - 1];
  const best = max ? list.findIndex((x) => x.sales === max) : -1;
  const every = Math.ceil(list.length / 8);
  const tip = at === null ? null : list[at];
  return (
    <>
      <div className={s.chart}>
        <div className={s.scale} aria-hidden>{lines.map((n) => <span key={n} style={{ bottom: `${(n / top) * 100}%` }}>{compact(n)}</span>)}</div>
        <div className={s.plot} onPointerLeave={() => setAt(null)}>
          {lines.map((n) => <hr key={n} style={{ bottom: `${(n / top) * 100}%` }} />)}
          {!max && <p>No bookings in this time.</p>}
          {list.map((x, i) => (
            <button key={x.from} type="button" className="no-min-touch" onPointerEnter={() => setAt(i)} onClick={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)} tabIndex={x.sales ? 0 : -1}
              aria-label={`${x.label}: ${rupees(x.sales)}, ${many(x.bookings, 'booking')}`}>
              <i style={{ height: `${(x.sales / top) * 100}%` }} data-on={at === i || undefined}>{i === best && at === null && <b>{compact(x.sales)}</b>}</i>
              {i % every === (list.length - 1) % every && <span aria-hidden data-extra={(list.length - 1 - i) % (every * 2) !== 0 || undefined}>{x.short}</span>}
            </button>
          ))}
          {tip && at !== null && (
            <div className={s.tip} role="status" style={{ left: `clamp(80px, ${((at + 0.5) / list.length) * 100}%, calc(100% - 80px))` }}>
              <b>{rupees(tip.sales)}</b>{many(tip.bookings, 'booking')}, {many(tip.seats, 'traveller')}<small>{tip.label}</small>
            </div>
          )}
        </div>
      </div>
      {max > 0 && (
        <details className={s.numbers}>
          <summary>Show the numbers</summary>
          <table>
            <thead><tr><th scope="col">Booked</th><th scope="col">Sales</th><th scope="col">Bookings</th><th scope="col">Travellers</th></tr></thead>
            <tbody>{list.filter((x) => x.bookings).reverse().map((x) => <tr key={x.from}><th scope="row">{x.label}</th><td>{rupees(x.sales)}</td><td>{x.bookings}</td><td>{x.seats}</td></tr>)}</tbody>
          </table>
        </details>
      )}
    </>
  );
}

const TOP = 7;
function Bars({ rows }: { rows: { label: string; sales: number; bookings: number; seats: number }[] }) {
  if (!rows.length) return <p>No bookings in this time.</p>;
  // "1 other" would take the same room as its name.
  const rest = rows.length > TOP + 1 ? rows.slice(TOP) : [];
  const list = rest.length ? [...rows.slice(0, TOP), rest.reduce((sum, r) => ({ label: `${rest.length} others`, sales: sum.sales + r.sales, bookings: sum.bookings + r.bookings, seats: sum.seats + r.seats }), { label: '', sales: 0, bookings: 0, seats: 0 })] : rows;
  const max = Math.max(...list.map((r) => r.sales));
  return (
    <ul className={s.bars}>
      {list.map((r) => (
        <li key={r.label}><span>{r.label}</span><b>{rupees(r.sales)}</b><i><i style={{ width: `${(r.sales / max) * 100}%` }} /></i><small>{many(r.bookings, 'booking')}, {many(r.seats, 'traveller')}</small></li>
      ))}
    </ul>
  );
}
