'use client';

import { useRef, useState } from 'react';
import SafeImage from '@/components/SafeImage';
import { many, useAct } from '@/components/admin/b2b/parts';
import { Head, useDesk } from '@/components/admin/b2b/Shell';
import { send, type B2BTripPrice } from '@/components/admin/b2b/types';
import s from '@/components/admin/b2b/desk.module.css';
import { rupees } from '@/lib/b2b/money';
import { IMG } from '@/lib/image';

export default function B2BTrips() {
  const { data } = useDesk();
  const [show, setShow] = useState<'all' | 'on' | 'off'>('all');
  const on = data.trips.filter((t) => t.is_on).length;
  // The ones on sale first. The order is kept while you switch, so a card never jumps away under the mouse.
  const order = useRef(new Map([...data.trips].sort((a, b) => Number(b.is_on) - Number(a.is_on)).map((t, i) => [t.id, i])));
  const place = (t: B2BTripPrice) => order.current.get(t.id) ?? 1e6;
  const trips = data.trips.filter((t) => show === 'all' || t.is_on === (show === 'on')).sort((a, b) => place(a) - place(b));
  const sold = (id: string) => data.bookings.filter((b) => b.trip.id === id && b.status !== 'cancelled').reduce((sum, b) => sum + b.travellers.length, 0);
  return (
    <>
      <Head title="Trips" />
      {!data.trips.length ? <div className={`${s.card} ${s.empty}`}><h2>You have no live trips</h2><p>Add a trip in the main admin first. Then you can give it a B2B price here.</p></div> : (
        <>
          <div className={`${s.filters} ${s.loose}`} role="group" aria-label="Show">
            <button type="button" aria-pressed={show === 'all'} onClick={() => setShow('all')}>All <span>{data.trips.length}</span></button>
            <button type="button" aria-pressed={show === 'on'} onClick={() => setShow('on')}>Sellers can sell <span>{on}</span></button>
            <button type="button" aria-pressed={show === 'off'} onClick={() => setShow('off')}>Hidden from sellers <span>{data.trips.length - on}</span></button>
          </div>
          {trips.length ? <ul className={s.grid}>{trips.map((t) => <TripPrice key={t.id} trip={t} sold={sold(t.id)} />)}</ul>
            : <p className={s.none}>{show === 'on' ? 'No trip is on sale for sellers yet.' : 'All your trips are on sale for sellers.'}</p>}
        </>
      )}
    </>
  );
}

function TripPrice({ trip, sold }: { trip: B2BTripPrice; sold: number }) {
  const { busy, error, setError, act } = useAct();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(trip.b2b_price?.toString() ?? '');
  const price = Number(text);
  const valid = text.trim() !== '' && price >= 1;
  const changed = text.trim() !== '' && price !== trip.b2b_price;
  const less = Math.round((trip.public_price - price) * 100) / 100;

  const save = (is_on: boolean) => {
    if (!valid) { setError('Enter the B2B price first.'); input.current?.focus(); return; }
    act(() => send('PUT', '/api/admin/b2b/prices', { trip_id: trip.id, price, is_on }));
  };
  return (
    <li className={s.trip} data-off={!trip.is_on || undefined}>
      <div className={s.photo}>{trip.image && <SafeImage src={IMG.cardLarge(trip.image)} alt="" />}</div>
      <div className={s.sale}>
        <div><h2>{trip.title}</h2><p>{sold ? `${many(sold, 'traveller')} from sellers` : trip.destination}{trip.paused && '. Booking paused'}</p></div>
        <button type="button" role="switch" aria-checked={trip.is_on} aria-label={`Sellers can sell ${trip.title}`} disabled={busy} onClick={() => save(!trip.is_on)} className="switch"><span /></button>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); save(trip.is_on); }}>
        <div><small>Your price</small><b>{rupees(trip.public_price)}</b></div>
        <label><small>Seller pays you</small>
          <span><i aria-hidden>₹</i><input ref={input} className="field" type="number" inputMode="decimal" min={1} step="any" value={text} onChange={(e) => { setText(e.target.value); setError(''); }} aria-invalid={!!error} /></span>
        </label>
        {changed && <button type="submit" disabled={busy} className="btn btn-primary">{busy ? 'Saving…' : 'Save'}</button>}
      </form>
      <p className={error ? s.problem : valid && less <= 0 ? s.owed : undefined} aria-live="polite">
        {error || (!valid ? 'No B2B price yet' : less > 0 ? `${rupees(less)} less than your price` : 'Not lower than your price, so a seller can’t compete')}
      </p>
    </li>
  );
}
