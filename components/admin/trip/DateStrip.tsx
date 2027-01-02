'use client';

import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, UserRound } from 'lucide-react';
import { formatDeparture } from '@/lib/recurrence';
import { plural } from './booking';
import { DatePicker } from './DatePicker';
import { useEnds } from './useEnds';
import s from './trip.module.css';

export interface Departure {
  date: string;
  /** Everyone with a seat. */
  people: number;
  /** Everyone who goes with a partner instead of us. */
  partner: number;
  /** Bookings that count, also those without a seat yet. */
  bookings: number;
  /** It has left. */
  past: boolean;
  /** It has left and come back. */
  over: boolean;
}

interface Props {
  dates: Departure[];
  /** A date, "all", or "none" for bookings without one. */
  selected: string;
  total: number;
  undated: number;
  onSelect: (date: string) => void;
}

/** The dates ahead that have bookings, in a row. Past trips are in the dropdown. */
export function DateStrip({ dates, selected, total, undated, onSelect }: Props) {
  const booked = dates.filter((d) => !d.over && d.bookings > 0);
  // An arrow, and a fade, only when there is more that way.
  const { row: strip, ends, measure } = useEnds<HTMLDivElement>(booked.length);
  const seen = useRef(false);

  // Bring the chosen date into view: at once the first time, then smoothly.
  useEffect(() => {
    const box = strip.current;
    const cell = box?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (box && cell) box.scrollTo({ left: cell.offsetLeft - (box.clientWidth - cell.offsetWidth) / 2, behavior: seen.current ? 'smooth' : 'auto' });
    seen.current = true;
  }, [selected, booked.length, strip]);

  const slide = (way: number) => strip.current!.scrollBy({ left: way * strip.current!.clientWidth * 0.7, behavior: 'smooth' });

  return (
    <nav className={s.strip} aria-label="Departure dates">
      <DatePicker dates={dates} selected={selected} away={!booked.some((d) => d.date === selected)} total={total} undated={undated} onSelect={onSelect} />
      {booked.length > 0 ? (
        <div className={s.slider} data-start={ends.start} data-end={ends.end}>
          <button type="button" className={`no-min-touch ${s.slide}`} onClick={() => slide(-1)} aria-label="Earlier dates"><ChevronLeft /></button>
          <div ref={strip} className={`${s.dates} ${s.fade}`} data-start={ends.start} data-end={ends.end} onScroll={measure}>
            {booked.map((d) => {
              const day = formatDeparture(d.date, { day: 'numeric', month: 'short' });
              const words = `${day} ${d.date.slice(0, 4)}, ${d.people ? plural(d.people, 'person', 'people') : d.partner ? `${d.partner} with a partner` : `${plural(d.bookings, 'booking')}, not confirmed`}${d.past ? ', travelling now' : ''}`;
              return (
                <button key={d.date} type="button" className={`no-min-touch ${s.date}`} aria-pressed={selected === d.date} aria-label={words} title={words} onClick={() => onSelect(d.date)}>
                  <span>{formatDeparture(d.date, { weekday: 'short' })}{d.people > 0 && <i><UserRound fill="currentColor" strokeWidth={0} />{d.people}</i>}</span>
                  <b>{day}</b>
                </button>
              );
            })}
          </div>
          <button type="button" className={`no-min-touch ${s.slide}`} onClick={() => slide(1)} aria-label="Later dates"><ChevronRight /></button>
        </div>
      ) : <p className={s.soft}>No bookings on upcoming dates yet</p>}
    </nav>
  );
}
