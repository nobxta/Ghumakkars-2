'use client';

import { useEffect, useState } from 'react';
import { BookingRows, STATUS_TEXT } from '@/components/admin/b2b/parts';
import { Head, useDesk } from '@/components/admin/b2b/Shell';
import s from '@/components/admin/b2b/desk.module.css';
import type { B2BStatus } from '@/lib/b2b/bookings';
import { nextPayment } from '@/lib/b2b/terms';
import { toDateString } from '@/lib/recurrence';
import { todayInIndia } from '@/lib/trip-dates';

const STEP = 50;

export default function B2BBookings() {
  const { data } = useDesk();
  const [status, setStatus] = useState<B2BStatus | 'all'>('all');
  const [seller, setSeller] = useState('');
  const [pay, setPay] = useState('');
  const [text, setText] = useState('');
  const [shown, setShown] = useState(STEP);
  useEffect(() => {
    const show = new URLSearchParams(window.location.search).get('show');
    if (show === 'waiting') setStatus('waiting');
    if (show === 'late') setPay('late');
  }, []);
  useEffect(() => setShown(STEP), [status, seller, pay, text]);

  const words = text.trim().toLowerCase();
  const today = toDateString(todayInIndia());
  const paid = (b: (typeof data.bookings)[number]) => (pay === 'due' ? b.due > 0 : pay === 'late' ? !!nextPayment(b, today)?.late : pay === 'paid' ? b.due <= 0 && b.status !== 'cancelled' : true);
  const scope = data.bookings.filter((b) => (!seller || b.account_id === seller) && paid(b)
    && (!words || [b.ref, b.reference, b.trip.title, b.email, b.company, ...b.travellers.flatMap((t) => [t.name, t.phone])].some((v) => v?.toLowerCase().includes(words))));
  const count = (key: B2BStatus) => scope.filter((b) => b.status === key).length;
  const found = scope.filter((b) => status === 'all' || b.status === status);

  return (
    <>
      <Head title="Bookings" />
      {!data.bookings.length ? (
        <div className={`${s.card} ${s.empty}`}><h2>No seller bookings yet</h2><p>When a seller books in their panel or through the API, you see it here and confirm it.</p></div>
      ) : (
        <div className={s.card}>
          <div className={`${s.tools} ${data.sellers.length > 1 ? s.three : ''}`}>
            <input type="search" className={`field ${s.find}`} value={text} onChange={(e) => setText(e.target.value)} placeholder="Name, phone or booking number" aria-label="Search bookings" />
            <select className="field" value={pay} onChange={(e) => setPay(e.target.value)} aria-label="Payment">
              <option value="">Any payment</option>
              <option value="due">Still to collect</option>
              <option value="late">Late</option>
              <option value="paid">Fully paid</option>
            </select>
            {data.sellers.length > 1 && (
              <select className="field" value={seller} onChange={(e) => setSeller(e.target.value)} aria-label="Seller">
                <option value="">All sellers</option>
                {data.sellers.map((x) => <option key={x.id} value={x.id}>{x.company}</option>)}
              </select>
            )}
          </div>
          <div className={s.filters} role="group" aria-label="Show">
            <button type="button" aria-pressed={status === 'all'} onClick={() => setStatus('all')}>All</button>
            {(['waiting', 'confirmed', 'completed', 'cancelled'] as const).map((k) => (
              <button key={k} type="button" aria-pressed={status === k} onClick={() => setStatus(k)}>{STATUS_TEXT[k]} <span>{count(k)}</span></button>
            ))}
          </div>
          {found.length ? <BookingRows bookings={found.slice(0, shown)} />
            : <p className={s.none}>{pay === 'late' && !words && !seller && status === 'all' ? 'No seller is late with a payment.' : status === 'waiting' && !words && !seller && !pay ? 'Nothing is waiting for you.' : 'No booking matches. Try another name, or change the filters.'}</p>}
          {found.length > shown && <button type="button" onClick={() => setShown(shown + STEP)} className="btn btn-secondary mt-4">Show more</button>}
        </div>
      )}
    </>
  );
}
