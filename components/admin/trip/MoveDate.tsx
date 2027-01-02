'use client';

import { useState } from 'react';
import { formatDeparture, tripDepartures } from '@/lib/recurrence';
import { seatLimitOn } from '@/lib/trip-seats';
import { nameOf, peopleIn, plural, shortDate, type Booking } from './booking';
import type { Departure } from './DateStrip';
import { Panel } from './Panel';
import s from './trip.module.css';

interface Props {
  b: Booking;
  trip: any;
  dates: Departure[];
  onClose: () => void;
  onDone: (message: string) => void;
}

export function MoveDate({ b, trip, dates, onClose, onDone }: Props) {
  const now: string = b.departure_date || '';
  const [to, setTo] = useState(now);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Dates on sale, and the one it is on now even when that is over or closed.
  const choices = Array.from(new Set([...(now ? [now] : []), ...tripDepartures(trip)])).sort();
  const booked = (date: string) => dates.find((d) => d.date === date)?.people || 0;

  const save = async (close: () => void) => {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/admin/bookings/${b.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ departure_date: to || null }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error);
      onDone(to ? `${nameOf(b)} moved to ${shortDate(to)}` : `${nameOf(b)} has no date now`);
      close();
    } catch (err: any) {
      setError(`The date was not changed. ${err.message && err.message !== 'Failed to fetch' ? err.message : 'Check your internet and try again.'}`);
      setBusy(false);
    }
  };

  return (
    <Panel title="Change date" sub={`${nameOf(b)}, ${plural(peopleIn(b), 'person', 'people')}`} onClose={onClose}>
      {(close) => (
        <form onInput={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); save(close); }}>
          <div className={s.tiles} role="radiogroup" aria-label="New date">
            {[...choices, ''].map((date) => {
              const limit = date ? seatLimitOn(trip, date) : 0;
              const left = limit - booked(date);
              const state = date === now ? 'now' : !date ? '' : limit ? (left > 0 ? `${plural(left, 'seat')} left` : 'full') : booked(date) ? `${booked(date)} going` : 'empty';
              return (
                <label key={date || 'none'} className={s.tile} data-wide={!date} data-now={date === now}>
                  <input type="radio" name="date" checked={to === date} onChange={() => setTo(date)} />
                  <span>
                    {date && formatDeparture(date, { weekday: 'short' })}
                    <b>{date ? formatDeparture(date, { day: 'numeric', month: 'short' }) : 'No date for now'}</b>
                    {state && <i data-tone={date !== now && limit && left < peopleIn(b) ? 'due' : undefined}>{state}</i>}
                  </span>
                </label>
              );
            })}
          </div>
          <p className={s.soft}>The price stays the same. They are not told automatically.</p>
          {error && <p className={s.problem} role="alert">{error}</p>}
          <div className={s.end}>
            <button type="button" className={s.button} onClick={close} disabled={busy}>Cancel</button>
            <button type="submit" className={`${s.button} ${s.main}`} disabled={busy || to === now} aria-busy={busy}>{busy ? 'Saving…' : 'Change date'}</button>
          </div>
        </form>
      )}
    </Panel>
  );
}
