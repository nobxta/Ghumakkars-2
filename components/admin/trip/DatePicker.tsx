'use client';

import { useEffect, useRef, useState } from 'react';
import { CalendarDays, Check, ChevronDown, UserRound } from 'lucide-react';
import { formatDeparture } from '@/lib/recurrence';
import { plural, shortDate } from './booking';
import { useGlide } from './useGlide';
import type { Departure } from './DateStrip';
import s from './trip.module.css';

interface Props {
  dates: Departure[];
  selected: string;
  /** The chosen date is not in the slider, so this button shows it. */
  away: boolean;
  total: number;
  undated: number;
  onSelect: (date: string) => void;
}

/** Every date with bookings, coming and past, in a dropdown beside the slider. Empty dates are left out. */
export function DatePicker({ dates, selected, away, total, undated, onSelect }: Props) {
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [past, setPast] = useState(false);
  const parts = useRef<HTMLDivElement>(null);
  useGlide(parts, String(past));
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const booked = dates.filter((d) => d.bookings > 0);
  const coming = booked.filter((d) => !d.over);
  const gone = booked.filter((d) => d.over).reverse();
  const shown = past ? gone : coming;

  const shut = () => setClosing(true);
  const toggle = () => {
    if (open) return shut();
    setPast(gone.some((d) => d.date === selected) || coming.length === 0);
    setOpen(true);
  };
  useEffect(() => {
    if (!closing) return;
    const timer = setTimeout(() => { setOpen(false); setClosing(false); }, 110);
    return () => clearTimeout(timer);
  }, [closing]);
  const choose = (date: string) => {
    shut();
    button.current?.focus();
    onSelect(date);
  };

  useEffect(() => {
    if (!open) return;
    const box = list.current!;
    const outside = (e: PointerEvent) => { if (!box.contains(e.target as Node) && !button.current?.contains(e.target as Node)) setClosing(true); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setClosing(true); button.current?.focus(); } };
    // A finger on this list scrolls the list: it must not pull the page to refresh it.
    const stay = (e: TouchEvent) => e.stopPropagation();
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', key);
    box.addEventListener('touchstart', stay, { passive: true });
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', key);
      box.removeEventListener('touchstart', stay);
    };
  }, [open]);
  // Opens with the chosen date in view, without moving the page.
  useEffect(() => {
    const rows = list.current?.querySelector('ul');
    const row = rows?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (rows) rows.scrollTop = row ? row.offsetTop - rows.clientHeight / 2 + row.offsetHeight / 2 : 0;
  }, [open, past]);

  const thisYear = String(new Date().getFullYear());
  const label = !away ? 'More dates' : selected === 'all' ? 'All dates' : selected === 'none' ? 'No date' : formatDeparture(selected, { day: 'numeric', month: 'short', ...(!selected.startsWith(thisYear) && { year: '2-digit' }) });

  return (
    <>
      <button ref={button} type="button" className={`no-min-touch ${s.pick}`} aria-haspopup="true" aria-expanded={open && !closing} data-on={away} onClick={toggle}>
        <CalendarDays aria-hidden />
        <span>{label}</span>
        <ChevronDown aria-hidden />
        {undated > 0 && selected !== 'none' && <i title={`${plural(undated, 'person', 'people')} without a date`} />}
      </button>

      {open && (
        <div ref={list} className={s.drop} data-closing={closing} role="group" aria-label="All dates of this trip">
          <div className={s.whole}>
            <button type="button" className="no-min-touch" aria-pressed={selected === 'all'} onClick={() => choose('all')}>All dates together <span>{plural(total, 'person', 'people')}</span></button>
            {undated > 0 && <button type="button" className="no-min-touch" aria-pressed={selected === 'none'} onClick={() => choose('none')}><b data-tone="due">No date chosen</b> <span>{plural(undated, 'person', 'people')}</span></button>}
          </div>
          <div ref={parts} className={s.segment} role="group" aria-label="Which dates">
            <button type="button" className={`no-min-touch ${s.tab}`} aria-pressed={!past} onClick={() => setPast(false)}>Upcoming <span>{coming.length}</span></button>
            <button type="button" className={`no-min-touch ${s.tab}`} aria-pressed={past} onClick={() => setPast(true)}>Past <span>{gone.length}</span></button>
          </div>
          {shown.length > 0 ? (
            <ul key={String(past)} className={s.fresh}>
              {shown.map((d) => (
                <li key={d.date}>
                  <button type="button" className="no-min-touch" aria-pressed={selected === d.date} onClick={() => choose(d.date)}>
                    <b>{shortDate(d.date)}{!d.date.startsWith(thisYear) && ` ${d.date.slice(0, 4)}`}</b>
                    <span>
                      {d.past && !d.over && 'travelling now, '}
                      {d.people > 0 ? <><UserRound aria-hidden fill="currentColor" strokeWidth={0} />{plural(d.people, 'person', 'people')}</> : d.partner > 0 ? `${d.partner} with a partner` : 'not confirmed'}
                    </span>
                    {selected === d.date && <Check aria-hidden />}
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className={s.fresh}>{past ? 'No past trips yet' : 'No bookings on upcoming dates yet'}</p>}
        </div>
      )}
    </>
  );
}
