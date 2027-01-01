'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Download, MessageCircle } from 'lucide-react';
import SafeImage from '@/components/SafeImage';
import LogList from '@/components/admin/b2b/LogList';
import { Decide, Mark, Status, people, useAct } from '@/components/admin/b2b/parts';
import { Head, useDesk } from '@/components/admin/b2b/Shell';
import { send, type AdminB2BBooking } from '@/components/admin/b2b/types';
import s from '@/components/admin/b2b/desk.module.css';
import { day, rupees } from '@/lib/b2b/money';
import { nextPayment } from '@/lib/b2b/terms';
import { IMG } from '@/lib/image';
import { formatDeparture, toDateString } from '@/lib/recurrence';
import { todayInIndia } from '@/lib/trip-dates';

const BACK = { href: '/admin/b2b/bookings', label: 'All bookings' };
const METHOD: Record<string, string> = { upi: 'UPI', bank: 'Bank transfer', cash: 'Cash', card: 'Card' };
const Fact = ({ label, children }: { label: string; children: React.ReactNode }) => (children ? <div><dt>{label}</dt><dd>{children}</dd></div> : null);

export default function B2BBooking({ params }: { params: { id: string } }) {
  const { data } = useDesk();
  const b = data.bookings.find((x) => x.id === params.id);
  if (!b) return <><Head title="Booking not found" back={BACK} /><p>This link is wrong, or the booking was not made by a seller.</p></>;
  const seller = data.sellers.find((x) => x.id === b.account_id);
  return (
    <>
      <Head title={people(b)} back={BACK}><Decide b={b} /></Head>

      <section className={s.ticket} data-off={b.status === 'cancelled' || undefined}>
        {b.image && <div className={s.photo}><SafeImage src={IMG.cardLarge(b.image)} alt="" /></div>}
        <div className={s.route}>
          <h2>{b.trip.title}</h2>
          <dl>
            <Fact label="Leaves">{b.departure_date && formatDeparture(b.departure_date)}</Fact>
            <Fact label="Pickup">{b.pickup_point}</Fact>
            <Fact label="Travellers">{b.travellers.length}</Fact>
          </dl>
        </div>
        <div className={s.stub}>
          <Status status={b.status} />
          <code>{b.ref}</code>
          {b.reference && <p>Their number: {b.reference}</p>}
          {b.status !== 'waiting' && <a href={`/api/bookings/${b.id}/ticket`} className="btn btn-secondary"><Download aria-hidden />Download ticket</a>}
        </div>
      </section>

      <div className={s.split}>
        <div>
          <section className={s.card}>
            <h2>Travellers</h2>
            <ul className={s.lines}>
              {b.travellers.map((t, i) => (
                <li key={i}>
                  <div><b>{t.name}</b><small>{[t.age || '', t.gender && t.gender[0].toUpperCase() + t.gender.slice(1), i === 0 && 'lead traveller'].filter(Boolean).join(', ')}</small></div>
                  <span className={s.sum}>{t.phone}{i === 0 && b.email && <small>{b.email}</small>}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className={s.card}>
            <h2>What happened</h2>
            <LogList query={`booking=${b.id}`} watch={`${b.status} ${b.paid} ${b.customer_paid}`} short />
          </section>
        </div>
        <aside>
          <Payments key={b.due} b={b} />
          {seller && (
            <section className={s.card}>
              <h2>Seller</h2>
              <div className={s.person}><Mark seller={seller} /><div><Link href={`/admin/b2b/sellers/${seller.id}`}>{seller.company}</Link><small>{seller.first_name} {seller.last_name}</small></div></div>
              <a href={`https://wa.me/91${seller.phone}`} target="_blank" rel="noopener noreferrer" className="btn btn-secondary mt-4 w-full"><MessageCircle aria-hidden />WhatsApp {seller.first_name}</a>
              {b.customer_price !== null && (
                <dl className={s.facts}>
                  <Fact label="Their customer pays them">{rupees(b.customer_price)}</Fact>
                  <Fact label="Paid to them so far">{rupees(b.customer_paid || 0)}</Fact>
                </dl>
              )}
            </section>
          )}
          <Link href={`/admin/bookings/${b.id}`} className={s.link}>Refunds and notes are in the main admin</Link>
        </aside>
      </div>
    </>
  );
}

function Payments({ b }: { b: AdminB2BBooking }) {
  const { busy, error, act } = useAct();
  const [open, setOpen] = useState(false);
  const late = nextPayment(b, toDateString(todayInIndia()))?.late;
  const pay = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    act(() => send('POST', `/api/admin/bookings/${b.id}/manage`, { action: 'record_payment', amount: form.get('amount'), method: form.get('method'), reference: form.get('reference') }));
  };
  return (
    <section className={s.card}>
      <h2>The seller pays you</h2>
      <dl className={s.facts}>
        <Fact label={`Total for ${b.travellers.length}`}><span className={s.big}>{rupees(b.total)}</span></Fact>
        {b.payments.map((p) => <Fact key={p.id} label={`${METHOD[p.method] || 'Payment'}, ${day(p.date)}`}>{rupees(p.amount)}{p.refunded > 0 && <small>{rupees(p.refunded)} given back</small>}</Fact>)}
        {b.seat_lock > 0 && <Fact label="Seat lock, never returned">{rupees(b.seat_lock)}</Fact>}
        {b.due > 0 && <Fact label="They pay">{b.pay_by ? <span className={late ? s.owed : undefined}>By {formatDeparture(b.pay_by)}{late && ', late'}</span> : 'Before you confirm'}</Fact>}
        {b.status !== 'cancelled' && <Fact label="Still to collect">{b.due > 0 ? <span className={s.owed}>{rupees(b.due)}</span> : 'Nothing'}</Fact>}
      </dl>
      {b.due > 0 && !open && <button type="button" onClick={() => setOpen(true)} className="btn btn-primary mt-4 w-full">Add a payment</button>}
      {b.due > 0 && open && (
        <form onSubmit={pay} className={s.pay}>
          <div><label className="field-label" htmlFor="pay-amount">Amount (₹)</label><input id="pay-amount" name="amount" className="field" type="number" inputMode="decimal" min={1} max={b.due} step="any" required defaultValue={b.due} autoFocus /></div>
          <div><label className="field-label" htmlFor="pay-method">Paid by</label><select id="pay-method" name="method" className="field" defaultValue="upi"><option value="upi">UPI</option><option value="bank">Bank transfer</option><option value="cash">Cash</option></select></div>
          <div className={s.whole}><label className="field-label" htmlFor="pay-ref">Reference (optional)</label><input id="pay-ref" name="reference" className="field" maxLength={120} /></div>
          {error && <p role="alert" className={`${s.problem} ${s.whole}`}>{error}</p>}
          <button type="button" onClick={() => setOpen(false)} disabled={busy} className="btn btn-secondary">Not now</button>
          <button type="submit" disabled={busy} className="btn btn-primary">{busy ? 'Saving…' : 'Save payment'}</button>
        </form>
      )}
    </section>
  );
}
