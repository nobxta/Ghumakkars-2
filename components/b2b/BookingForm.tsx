'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { BookableTrip } from '@/lib/b2b/trips';
import SafeImage from '@/components/SafeImage';
import { rupees } from '@/lib/b2b/money';
import { MAX_TRAVELLERS } from '@/lib/b2b/validate';
import { IMG } from '@/lib/image';
import { formatDeparture } from '@/lib/recurrence';
import { PaymentFields } from './CustomerPayment';
import { useSave } from './useSave';
import s from './b2b.module.css';

interface Person { key: number; name: string; age: string; gender: string; phone: string }
const person = (key: number): Person => ({ key, name: '', age: '', gender: '', phone: '' });

export default function BookingForm({ trips, startTrip, sendTickets, paying }: { trips: BookableTrip[]; startTrip: string; sendTickets: boolean; /** When they pay us. */ paying: string }) {
  const router = useRouter();
  const { busy, error, save } = useSave();
  const nextKey = useRef(1);
  const [tripId, setTripId] = useState(startTrip);
  const [date, setDate] = useState('');
  const [pickup, setPickup] = useState('');
  const [group, setGroup] = useState<Person[]>([person(0)]);
  const [email, setEmail] = useState('');
  const [reference, setReference] = useState('');
  const [price, setPrice] = useState('');
  const [paid, setPaid] = useState('');
  const [leaving, setLeaving] = useState(false);

  const trip = trips.find((t) => t.id === tripId);
  const departure = trip?.departures.find((d) => d.date === date);
  const seats = departure?.seats_left ?? null;
  const each = departure?.b2b_price ?? trip?.b2b_price ?? 0;
  const tooMany = seats !== null && group.length > seats;
  const change = (key: number, part: Partial<Person>) => setGroup((all) => all.map((p) => (p.key === key ? { ...p, ...part } : p)));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const made = await save('book', 'POST', '/api/b2b/bookings', {
      trip_id: tripId, departure_date: date, pickup_point: pickup, email, reference,
      customer_price: price, customer_paid: paid,
      travellers: group.map(({ key, ...p }) => p),
    });
    if (!made) return;
    setLeaving(true); // keeps the button off until the next page is there
    router.push(`/b2b/bookings/${made.id}`);
    router.refresh();
  };

  return (
    <form onSubmit={submit} className={s.split}>
      <div>
        <div className={s.card}>
          <h2>Trip</h2>
          <div className={s.fields}>
            <div className={s.full}>
              <label className="field-label" htmlFor="trip">Which trip?</label>
              <select id="trip" className="field" required value={tripId} onChange={(e) => { setTripId(e.target.value); setDate(''); setPickup(''); }}>
                <option value="">Choose a trip</option>
                {trips.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="date">Departure</label>
              <select id="date" className="field" required value={date} disabled={!trip} onChange={(e) => setDate(e.target.value)}>
                <option value="">Choose a date</option>
                {trip?.departures.map((d) => (
                  <option key={d.date} value={d.date} disabled={d.status === 'full'}>
                    {formatDeparture(d.date)}{d.status === 'full' ? ' (full)' : d.seats_left !== null ? ` (${d.seats_left} left)` : ''}
                  </option>
                ))}
              </select>
            </div>
            {!!trip?.pickup_points.length && (
              <div>
                <label className="field-label" htmlFor="pickup">Pickup point</label>
                <select id="pickup" className="field" required value={pickup} onChange={(e) => setPickup(e.target.value)}>
                  <option value="">Choose a pickup</option>
                  {trip.pickup_points.map((p) => <option key={p}>{p}</option>)}
                </select>
              </div>
            )}
            <div>
              <label className="field-label" htmlFor="reference">Your booking number (optional)</label>
              <input id="reference" className="field" maxLength={80} autoComplete="off" value={reference} onChange={(e) => setReference(e.target.value)} />
              <p className="field-hint">To find this sale in your own records.</p>
            </div>
          </div>
        </div>

        <div className={s.card}>
          <h2>Travellers</h2>
          {group.map((p, i) => (
            <fieldset key={p.key} className={s.person}>
              <legend>{i === 0 ? 'Lead traveller' : `Traveller ${i + 1}`}</legend>
              {i > 0 && (
                <button type="button" onClick={() => setGroup((all) => all.filter((x) => x.key !== p.key))} className="btn btn-ghost btn-icon btn-sm" aria-label={`Remove traveller ${i + 1}`}><X /></button>
              )}
              <div className={`${s.fields} ${s.one}`}>
                <div className={s.full}>
                  <label className="field-label" htmlFor={`name-${p.key}`}>Full name</label>
                  <input id={`name-${p.key}`} className="field" required maxLength={120} autoComplete="off" value={p.name} onChange={(e) => change(p.key, { name: e.target.value })} />
                </div>
                <div>
                  <label className="field-label" htmlFor={`age-${p.key}`}>Age</label>
                  <input id={`age-${p.key}`} className="field" required type="number" inputMode="numeric" min={1} max={110} value={p.age} onChange={(e) => change(p.key, { age: e.target.value })} />
                </div>
                <div>
                  <label className="field-label" htmlFor={`gender-${p.key}`}>Gender</label>
                  <select id={`gender-${p.key}`} className="field" required value={p.gender} onChange={(e) => change(p.key, { gender: e.target.value })}>
                    <option value="">Choose</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option>
                  </select>
                </div>
                <div className={s.full}>
                  <label className="field-label" htmlFor={`phone-${p.key}`}>{i === 0 ? 'Mobile number' : 'Mobile number (optional)'}</label>
                  <input id={`phone-${p.key}`} className="field" required={i === 0} type="tel" inputMode="tel" autoComplete="off" maxLength={20} value={p.phone} onChange={(e) => change(p.key, { phone: e.target.value })} />
                </div>
                {i === 0 && (
                  <div className={`${s.full} ${s.line}`}>
                    <label className="field-label" htmlFor="email">{sendTickets ? 'Email' : 'Email (optional)'}</label>
                    <input id="email" className="field" required={sendTickets} type="email" autoComplete="off" maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)} />
                  </div>
                )}
              </div>
            </fieldset>
          ))}
          {group.length < MAX_TRAVELLERS && (
            <button type="button" onClick={() => setGroup((all) => [...all, person(nextKey.current++)])} className="btn btn-secondary mt-4"><Plus />Add a traveller</button>
          )}
        </div>

        <div className={s.card}>
          <h2>Customer payment</h2>
          <PaymentFields price={price} paid={paid} onPrice={setPrice} onPaid={setPaid} />
        </div>
      </div>

      <aside className={`${s.side} ${s.last}`}>
        <div className={`${s.card} ${s.receipt}`}>
          {trip?.image && <div className={s.photo}><SafeImage key={trip.id} src={IMG.cardThumb(trip.image)} alt="" /></div>}
          <div>
            <h2>{trip ? trip.title : 'Your booking'}</h2>
            <p>{trip ? [date && formatDeparture(date), pickup && `from ${pickup}`].filter(Boolean).join(', ') || 'Choose a date' : 'Choose a trip to see what you pay us.'}</p>
            {trip && (
              <dl className={s.facts}>
                <div><dt>You pay us<small className="block text-[13px]">{rupees(each)} × {group.length}</small></dt><dd className={s.big}>{rupees(each * group.length)}</dd></div>
              </dl>
            )}
            <p className={s.note}>
              {paying} {sendTickets
                ? 'Once it is confirmed, we send the ticket to the lead traveller on WhatsApp and email.'
                : 'Once it is confirmed, you download the ticket and send it yourself.'}
            </p>
            {tooMany && <p role="alert" className={s.problem}>Only {seats} {seats === 1 ? 'seat is' : 'seats are'} left on this date.</p>}
            {error && <p role="alert" className={s.problem}>{error}</p>}
            <button type="submit" disabled={!!busy || leaving || tooMany} className="btn btn-primary btn-lg w-full mt-4">{busy || leaving ? 'Booking…' : 'Send booking'}</button>
          </div>
        </div>
      </aside>
    </form>
  );
}
