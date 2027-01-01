'use client';

import { useState } from 'react';
import type { B2BStatus, PanelBooking } from '@/lib/b2b/bookings';
import { BookingRows, STATUS_TEXT } from './BookingRows';
import s from './b2b.module.css';

const STEP = 50;

export default function BookingsView({ bookings, unpaid }: { bookings: PanelBooking[]; unpaid: boolean }) {
  const [status, setStatus] = useState<B2BStatus | 'all' | 'unpaid'>(unpaid ? 'unpaid' : 'all');
  const [text, setText] = useState('');
  const [shown, setShown] = useState(STEP);

  const words = text.trim().toLowerCase();
  const found = bookings.filter((b) => (status === 'all' || (status === 'unpaid' ? b.due > 0 : b.status === status))
    && (!words || [b.ref, b.reference, b.trip.title, b.email, ...b.travellers.flatMap((t) => [t.name, t.phone])].some((v) => v?.toLowerCase().includes(words))));
  const count = (key: B2BStatus) => bookings.filter((b) => b.status === key).length;
  const toPay = bookings.filter((b) => b.due > 0).length;
  const tabs = (['waiting', 'confirmed', 'completed', 'cancelled'] as const).filter((k) => count(k) > 0);

  return (
    <div className={`${s.card} ${s.full}`}>
      <div className={s.tools}>
        <input type="search" className={`field ${s.find}`} value={text} onChange={(e) => { setText(e.target.value); setShown(STEP); }}
          placeholder="Name, phone or number" aria-label="Search bookings" />
        <div className={s.filters} role="group" aria-label="Show">
          <button type="button" aria-pressed={status === 'all'} onClick={() => setStatus('all')}>All</button>
          {(toPay > 0 || status === 'unpaid') && <button type="button" aria-pressed={status === 'unpaid'} onClick={() => { setStatus('unpaid'); setShown(STEP); }}>To pay <span>{toPay}</span></button>}
          {tabs.map((k) => (
            <button key={k} type="button" aria-pressed={status === k} onClick={() => { setStatus(k); setShown(STEP); }}>{STATUS_TEXT[k]} <span>{count(k)}</span></button>
          ))}
        </div>
      </div>
      {found.length > 0 && <div className={s.th} aria-hidden><span>Booked for</span><span>Trip</span><span>Status</span><span>You pay us</span></div>}
      {found.length ? <BookingRows bookings={found.slice(0, shown)} /> : <p className={s.none}>{status === 'unpaid' && !words ? 'You have paid for everything.' : 'No booking matches. Try another name or number.'}</p>}
      {found.length > shown && <button type="button" onClick={() => setShown(shown + STEP)} className="btn btn-secondary mt-4">Show more</button>}
    </div>
  );
}
