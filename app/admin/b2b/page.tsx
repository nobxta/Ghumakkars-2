'use client';

import Link from 'next/link';
import { ArrowRight, Check, Plus } from 'lucide-react';
import SafeImage from '@/components/SafeImage';
import CopyButton from '@/components/b2b/CopyButton';
import Peaks from '@/components/b2b/Peaks';
import { Decide, Mark, Status, many, people } from '@/components/admin/b2b/parts';
import { Head, useDesk } from '@/components/admin/b2b/Shell';
import s from '@/components/admin/b2b/desk.module.css';
import { rupees } from '@/lib/b2b/money';
import { nextPayment } from '@/lib/b2b/terms';
import { IMG } from '@/lib/image';
import { formatDeparture, toDateString } from '@/lib/recurrence';
import { todayInIndia } from '@/lib/trip-dates';

const monthOf = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit' });

export default function B2BDashboard() {
  const { data, makeLink } = useDesk();
  const live = data.bookings.filter((b) => b.status !== 'cancelled');
  const waiting = data.bookings.filter((b) => b.status === 'waiting');
  const add = (list: typeof live, key: 'total' | 'paid' | 'due') => list.reduce((sum, b) => sum + b[key], 0);
  const sold = add(live, 'total'), paid = add(live, 'paid'), due = add(live, 'due');
  const month = live.filter((b) => monthOf(b.created_at) === monthOf(new Date().toISOString()));
  const onSale = data.trips.filter((t) => t.is_on);

  // Travellers of all sellers on one departure go together.
  const today = toDateString(todayInIndia());
  const leaving = new Map<string, { trip: string; date: string; seats: number; companies: Set<string> }>();
  live.filter((b) => b.departure_date && b.departure_date >= today).forEach((b) => {
    const key = `${b.departure_date} ${b.trip.id}`;
    const row = leaving.get(key) || { trip: b.trip.title, date: b.departure_date!, seats: 0, companies: new Set<string>() };
    row.seats += b.travellers.length;
    row.companies.add(b.company);
    leaving.set(key, row);
  });
  const late = live.filter((b) => nextPayment(b, today)?.late);
  const next = Array.from(leaving.entries()).sort(([a], [b]) => a.localeCompare(b)).slice(0, 5);
  // The ones waiting come first, the newest others fill up the card.
  const latest = [...waiting.slice(-3).reverse(), ...live.filter((b) => b.status !== 'waiting')].slice(0, 3);
  const best = [...data.sellers].sort((a, b) => b.due - a.due || b.sold - a.sold).slice(0, 5);

  const steps = [
    { done: onSale.length > 0, title: 'Put trips on sale', text: onSale.length ? `${many(onSale.length, 'trip is', 'trips are')} on sale for sellers.` : 'Set what a seller pays for one traveller.', action: <Link href="/admin/b2b/trips">{onSale.length ? 'See trips' : 'Set prices'}</Link> },
    { done: data.sellers.length > 0, title: 'Invite a seller', text: data.sellers.length ? `${many(data.sellers.length, 'seller has', 'sellers have')} joined.` : 'Send an agent your invite link.', action: data.sellers.length ? <Link href="/admin/b2b/sellers">See sellers</Link> : <button type="button" onClick={() => makeLink({ kind: 'invite' })}>Make a link</button> },
    { done: false, title: 'Get the first booking', text: 'They log in, choose a date and add the travellers. It shows here.', action: <CopyButton text={`${typeof window === 'undefined' ? '' : window.location.origin}/b2b/login`} label="Copy login link" className={s.plain} /> },
  ];

  return (
    <>
      <Head title="Dashboard">
        <button type="button" onClick={() => makeLink({ kind: 'invite' })} className="btn btn-primary"><Plus aria-hidden />Invite a seller</button>
      </Head>
      {late.length > 0 && <p className={s.notice}>{rupees(add(late, 'due'))} from sellers is late. <Link href="/admin/b2b/bookings?show=late">See {many(late.length, 'booking')}</Link></p>}
      {!data.pay_to && data.sellers.length > 0 && <p className={s.notice}>Sellers can’t see where to pay you. <Link href="/admin/settings?tab=payment">Add your UPI</Link></p>}
      {!data.settings.bookings_open && <p className={s.notice}>New seller bookings are paused. <Link href="/admin/b2b/settings">Open settings</Link></p>}

      <div className={s.overview}>
        <section className={s.money}>
          <p>Sellers owe you</p>
          <strong>{rupees(due)}</strong>
          <div className={s.ground}>
            <Peaks />
            <div className={s.share} role="img" aria-label={sold ? `${Math.round((paid / sold) * 100)}% of sales received` : 'Nothing sold yet'}><i style={{ width: `${sold ? Math.min(100, (paid / sold) * 100) : 0}%` }} /></div>
            <dl>
              <div><dt>Sold so far</dt><dd>{rupees(sold)}</dd></div>
              <div><dt>Received</dt><dd>{rupees(paid)}</dd></div>
              <div><dt>Sold this month</dt><dd>{rupees(add(month, 'total'))}</dd></div>
            </dl>
          </div>
        </section>

        {latest.length ? (
          <section className={s.card}>
            <div className={s.title}><h2>{waiting.length ? 'Waiting for you' : 'Latest bookings'}</h2><Link href={`/admin/b2b/bookings${waiting.length > 3 ? '?show=waiting' : ''}`}>{waiting.length > 3 ? `All ${waiting.length}` : 'All bookings'}<ArrowRight aria-hidden /></Link></div>
            <ul className={s.lines}>
              {latest.map((b) => (
                <li key={b.id}>
                  <div><Link href={`/admin/b2b/bookings/${b.id}`}>{people(b)}</Link><small>{b.trip.title}{b.departure_date && `, ${formatDeparture(b.departure_date)}`}</small><small>{b.company}, {rupees(b.total)}</small></div>
                  {b.status === 'waiting' ? <Decide b={b} only="confirm" /> : <Status status={b.status} />}
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <section className={s.card}>
            <h2>Start selling through agents</h2>
            <ol className={s.steps}>
              {steps.map((step, i) => (
                <li key={step.title} data-done={step.done || undefined}>
                  <i aria-hidden>{step.done ? <Check /> : i + 1}</i>
                  <div><b>{step.title}{step.done && <span className="sr-only"> (done)</span>}</b><p>{step.text}</p>{step.action}</div>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>

      {!latest.length ? (
        <section className={s.card}>
          <div className={s.title}><h2>On sale for sellers</h2><Link href="/admin/b2b/trips">All trips<ArrowRight aria-hidden /></Link></div>
          {onSale.length ? (
            <ul className={s.offers}>
              {onSale.slice(0, 6).map((t) => (
                <li key={t.id}>
                  <span className={s.photo}>{t.image && <SafeImage src={IMG.cardLarge(t.image)} alt="" hideParent={false} />}</span>
                  <div><p>{t.title}</p><b>{rupees(t.b2b_price!)}</b><small>{rupees(t.public_price)} on your site</small></div>
                </li>
              ))}
            </ul>
          ) : <p>Nothing yet. Give a trip a B2B price and switch it on.</p>}
        </section>
      ) : (
        <div className={s.overview}>
          <section className={s.card}>
            <h2>Leaving next</h2>
            {next.length ? (
              <ul className={s.leaves}>
                {next.map(([key, row]) => (
                  <li key={key}>
                    <time dateTime={row.date}>{new Date(`${row.date}T00:00`).toLocaleDateString('en-IN', { month: 'short' })}<b>{Number(row.date.slice(8))}</b></time>
                    <div><p>{row.trip}</p><small>{Array.from(row.companies).join(', ')}</small></div>
                    <span>{many(row.seats, 'traveller')}</span>
                  </li>
                ))}
              </ul>
            ) : <p>No seller has travellers on a coming trip.</p>}
          </section>
          <section className={s.card}>
            <div className={s.title}><h2>Sellers</h2><Link href="/admin/b2b/sellers">All sellers<ArrowRight aria-hidden /></Link></div>
            <ul className={s.lines}>
              {best.map((x) => (
                <li key={x.id}>
                  <Mark seller={x} />
                  <div><Link href={`/admin/b2b/sellers/${x.id}`}>{x.company}</Link><small>{many(x.bookings, 'booking')}</small></div>
                  <span className={s.sum}><b>{rupees(x.sold)}</b><small className={x.due > 0 ? s.owed : undefined}>{x.due > 0 ? `${rupees(x.due)} to collect` : x.sold ? 'Paid' : 'No sales yet'}</small></span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </>
  );
}
