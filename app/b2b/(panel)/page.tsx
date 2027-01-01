import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { BookingRows } from '@/components/b2b/BookingRows';
import Peaks from '@/components/b2b/Peaks';
import TripCard from '@/components/b2b/TripCard';
import s from '@/components/b2b/b2b.module.css';
import { getSeller } from '@/lib/b2b/auth';
import { balanceOf, listBookings, type B2BBookingRow } from '@/lib/b2b/bookings';
import { day, rupees } from '@/lib/b2b/money';
import { nextPayment } from '@/lib/b2b/terms';
import { listB2BTrips } from '@/lib/b2b/trips';
import { hasWordmark } from '@/lib/b2b/wordmark';
import { formatDeparture, toDateString } from '@/lib/recurrence';
import { todayInIndia } from '@/lib/trip-dates';

export const metadata: Metadata = { title: 'Dashboard' };

const travellers = (n: number) => `${n} ${n === 1 ? 'traveller' : 'travellers'}`;
const METHODS: Record<string, string> = { upi: 'UPI', cash: 'Cash', bank: 'Bank transfer', card: 'Card', online: 'Online' };

/** Confirmed people per trip and date, soonest first. */
function nextDepartures(bookings: B2BBookingRow[]) {
  const today = toDateString(todayInIndia());
  const groups = new Map<string, { title: string; date: string; count: number }>();
  for (const b of bookings) {
    if (b.status !== 'confirmed' || !b.departure_date || b.departure_date < today) continue;
    const key = `${b.departure_date} ${b.trip.id}`;
    const group = groups.get(key) ?? { title: b.trip.title, date: b.departure_date, count: 0 };
    group.count += b.travellers.length;
    groups.set(key, group);
  }
  return Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([key, group]) => ({ key, ...group }));
}

export default async function DashboardPage() {
  const seller = await getSeller();
  if (!seller) redirect('/b2b/login');
  const [bookings, marked] = await Promise.all([listBookings(seller.id), hasWordmark(seller.id)]);
  const { due, paid } = balanceOf(bookings);
  // What has to be paid first: late ones, then today, then by date.
  const today = toDateString(todayInIndia());
  const open = bookings.flatMap((b) => { const next = nextPayment(b, today); return next ? [{ b, next }] : []; })
    .sort((x, y) => Number(y.next.late) - Number(x.next.late) || (x.next.by || '').localeCompare(y.next.by || '') || (x.b.departure_date || '').localeCompare(y.b.departure_date || ''));
  const first = open[0];
  const waiting = bookings.filter((b) => b.status === 'waiting').length;
  const coming = nextDepartures(bookings);
  const payments = bookings.flatMap((b) => b.payments.map((p) => ({ ...p, booking: b }))).sort((a, b) => b.date.localeCompare(a.date));

  const agree = !seller.rules_accepted_at && (
    <section className={`${s.card} ${s.todo}`}>
      <div><h2>Read the seller rules</h2><p>When you pay us, and what happens when someone cancels.</p></div>
      <Link href="/b2b/rules" className="btn btn-primary">Read and agree</Link>
    </section>
  );
  const addMark = !marked && (
    <section className={`${s.card} ${s.todo}`}>
      <div><h2>Add your wordmark</h2><p>It stands next to ours on every ticket your customers get.</p></div>
      <Link href="/b2b/settings#wordmark" className="btn btn-secondary">Add it</Link>
    </section>
  );
  const money = (
    <section className={s.money} aria-label="What you owe us">
      <p>To pay Ghumakkars</p>
      <strong>{rupees(due)}</strong>
      <small>{first ? <><Link href={`/b2b/bookings/${first.b.id}#pay`}>{first.next.late ? 'Late' : first.next.by ? 'Next' : 'Pay now'}: {rupees(first.next.amount)} for {first.b.travellers[0].name}{first.next.by && `, by ${formatDeparture(first.next.by)}`}</Link>{open.length > 1 && <Link href="/b2b/bookings?show=unpaid">See all {open.length} to pay</Link>}</> : bookings.length ? 'You have paid for everything.' : 'What you owe us for your bookings shows here.'}</small>
      <div className={s.ground}>
        <Peaks />
        {due + paid > 0 && <div className={s.share} role="img" aria-label={`Paid ${rupees(paid)} of ${rupees(due + paid)}`}><i style={{ width: `${(paid / (due + paid)) * 100}%` }} /></div>}
        <dl>
          <div><dt>Paid so far</dt><dd>{rupees(paid)}</dd></div>
          <div><dt>Bookings</dt><dd>{bookings.filter((b) => b.status !== 'cancelled').length}</dd></div>
          <div><dt>Waiting for us</dt><dd>{waiting}</dd></div>
        </dl>
      </div>
    </section>
  );

  if (!bookings.length) {
    const trips = (await listB2BTrips()).filter((t) => t.status === 'open').slice(0, 3);
    return (
      <div className={s.wrap}>
        <div className={s.head}><h1>Dashboard</h1></div>
        {agree}{addMark}
        <div className={s.overview}>
          {money}
          <section className={s.card}>
            <h2>Your first booking</h2>
            <ol className={s.steps}>
              <li><b>Sell a trip</b><p>At your own price, with your own payment. <Link href="/b2b/trips">See trips</Link></p></li>
              <li><b>Send us the booking</b><p>With the New booking button, or from your website. <Link href="/b2b/docs">API guide</Link></p></li>
              <li><b>Pay us</b><p>The booking shows a UPI code with the amount. <Link href="/b2b/rules">When to pay</Link></p></li>
              <li><b>We confirm it</b><p>{seller.send_tickets ? 'Your customer gets the ticket on WhatsApp and email.' : 'You download the ticket and send it.'}</p></li>
            </ol>
          </section>
        </div>
        {trips.length > 0 && (
          <section className="mt-9">
            <div className={`${s.title} ${s.section} mb-4`} style={{ display: 'flex' }}><h2>Trips to start with</h2><Link href="/b2b/trips">All trips<ArrowRight aria-hidden /></Link></div>
            <div className={s.grid}>{trips.map((t) => <TripCard key={t.id} trip={t} />)}</div>
          </section>
        )}
      </div>
    );
  }

  return (
    <div className={s.wrap}>
      <div className={s.head}><h1>Dashboard</h1></div>
      {agree}{addMark}
      <div className={s.overview}>
        {money}
        <section className={s.card}>
          <h2>Next departures</h2>
          {coming.length === 0 ? <p>No confirmed travellers are leaving soon.</p> : (
            <ul className={s.leaves}>
              {coming.slice(0, 4).map((d) => (
                <li key={d.key}>
                  <time dateTime={d.date}>{new Date(`${d.date}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' })}<b>{Number(d.date.slice(8))}</b></time>
                  <div><p>{d.title}</p><small>{travellers(d.count)}</small></div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className={s.overview}>
        <section className={s.card}>
          <div className={s.title}><h2>Latest bookings</h2><Link href="/b2b/bookings">All bookings<ArrowRight aria-hidden /></Link></div>
          <BookingRows bookings={bookings.slice(0, 6)} />
        </section>
        <section className={s.card}>
          <h2>Payments to Ghumakkars</h2>
          {payments.length === 0 ? <p>No payment yet. Each one shows here after we receive it.</p> : (
            <ul className={s.dates}>
              {payments.slice(0, 7).map((p) => (
                <li key={p.id}>
                  <div><Link href={`/b2b/bookings/${p.booking.id}`}>{p.booking.travellers[0].name}</Link><small>{day(p.date)}{METHODS[p.method] && ` · ${METHODS[p.method]}`}{p.refunded > 0 && ` · ${rupees(p.refunded)} given back`}</small></div>
                  <b>{rupees(p.amount)}</b>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
