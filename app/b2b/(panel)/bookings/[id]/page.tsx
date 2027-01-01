import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, Download } from 'lucide-react';
import { Status, people } from '@/components/b2b/BookingRows';
import SafeImage from '@/components/SafeImage';
import CancelBooking from '@/components/b2b/CancelBooking';
import CustomerPayment from '@/components/b2b/CustomerPayment';
import PayUs from '@/components/b2b/PayUs';
import s from '@/components/b2b/b2b.module.css';
import { getSeller } from '@/lib/b2b/auth';
import { getBooking } from '@/lib/b2b/bookings';
import { day, rupees } from '@/lib/b2b/money';
import { IMG } from '@/lib/image';
import { getPayTo } from '@/lib/b2b/pay';
import { getSettings } from '@/lib/b2b/settings';
import { nextPayment } from '@/lib/b2b/terms';
import { formatDeparture, toDateString } from '@/lib/recurrence';
import { todayInIndia } from '@/lib/trip-dates';

export const metadata: Metadata = { title: 'Booking' };

const Fact = ({ label, children }: { label: string; children: React.ReactNode }) => (children ? <div><dt>{label}</dt><dd>{children}</dd></div> : null);

export default async function BookingPage({ params }: { params: { id: string } }) {
  const seller = await getSeller();
  if (!seller) redirect('/b2b/login');
  const b = await getBooking(seller.id, params.id);
  const back = <Link href="/b2b/bookings" className={s.back}><ArrowLeft aria-hidden />All bookings</Link>;
  if (!b) {
    return <div className={s.wrap}><div className={s.head}>{back}<h1>Booking not found</h1><p>The link is wrong, or this booking isn’t yours.</p></div></div>;
  }
  const next = nextPayment(b, toDateString(todayInIndia()));
  const [to, settings] = next ? await Promise.all([getPayTo(), getSettings()]) : [null, null];
  const hasTicket = b.status !== 'waiting';
  return (
    <div className={s.wrap}>
      <div className={s.head}>
        {back}
        <h1>{people(b)}</h1>
        <p><Status status={b.status} /></p>
      </div>

      <section className={s.ticket} data-off={b.status === 'cancelled' || undefined} aria-label="Ticket">
        {b.image && <div className={`${s.photo} ${b.status === 'cancelled' ? s.off : ''}`}><SafeImage src={IMG.cardLarge(b.image)} alt="" /></div>}
        <div className={s.route}>
          <h2><Link href={`/b2b/trips/${b.trip.id}`}>{b.trip.title}</Link></h2>
          <dl>
            <Fact label="Leaves">{b.departure_date && formatDeparture(b.departure_date)}</Fact>
            <Fact label="Pickup">{b.pickup_point}</Fact>
            <Fact label="Travellers">{b.travellers.length}</Fact>
          </dl>
        </div>
        <div className={s.stub}>
          Booking number<code>{b.ref}</code>
          {hasTicket ? (
            <>
              <p>{b.status === 'cancelled' ? 'The ticket now says cancelled, also when it is scanned.' : 'The ticket shows what your customer paid you, never what you pay us.'}</p>
              <a href={`/api/b2b/bookings/${b.id}/ticket`} className="btn btn-secondary"><Download aria-hidden />Download ticket</a>
            </>
          ) : (
            <>
              <p>The seats are held{b.due > 0 && !b.pay_by ? '. We confirm after your payment' : ' while we check it'}. {seller.send_tickets ? 'Then we send the ticket to the lead traveller.' : 'Then you can download the ticket here.'}</p>
              <CancelBooking id={b.id} name={people(b)} />
            </>
          )}
        </div>
      </section>

      <div className={s.split}>
        <div>
          <div className={s.card}>
            <h2>Travellers</h2>
            <ul className={s.dates}>
              {b.travellers.map((t, i) => (
                <li key={i}>
                  <div>{t.name}<small>{[t.age || '', t.gender, i === 0 && 'lead traveller'].filter(Boolean).join(', ')}</small></div>
                  <span>{t.phone}{i === 0 && b.email && <><br />{b.email}</>}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className={s.card}>
            <h2>Customer payment</h2>
            <CustomerPayment id={b.id} price={b.customer_price} paid={b.customer_paid} hasTicket={hasTicket} />
          </div>
          <div className={s.card}>
            <h2>Details</h2>
            <dl className={s.facts}>
              <Fact label="Your booking number">{b.reference}</Fact>
              <Fact label="Booked on">{day(b.created_at)}</Fact>
              <Fact label="Reason">{b.cancel_reason}</Fact>
            </dl>
          </div>
        </div>
        <aside className={s.side}>
          <div className={s.card}>
            <h2>You pay us</h2>
            <dl className={s.facts}>
              <Fact label={`Total for ${b.travellers.length}`}><span className={s.big}>{rupees(b.total)}</span></Fact>
              {b.payments.map((p) => <Fact key={p.id} label={`Paid on ${day(p.date)}`}>{rupees(p.amount)}{p.refunded > 0 && <small className="block font-normal">{rupees(p.refunded)} given back</small>}</Fact>)}
              {b.seat_lock > 0 && <Fact label="Seat lock, never returned">{rupees(b.seat_lock)}</Fact>}
              {b.status !== 'cancelled' && !next && <Fact label="Still to pay">{b.due > 0 ? <span className={s.owed}>{rupees(b.due)}</span> : 'Nothing'}</Fact>}
            </dl>
            {next && <PayUs next={next} due={b.due} payBy={b.pay_by} bookingRef={b.ref} company={seller.company} waiting={b.status === 'waiting'} to={to} note={settings!.pay_note} />}
          </div>
        </aside>
      </div>
    </div>
  );
}
