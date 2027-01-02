'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { IMG } from '@/lib/image';
import { formatDeparture, type DateSettings } from '@/lib/recurrence';
import { priceRange } from '@/lib/trip-price';
import { todayInIndia } from '@/lib/trip-dates';
import { bookingEnded, isClosedForBooking, isFull, openDepartures, seatCount } from '@/lib/trip-seats';
import { tidyTitle, durationLabel, placeLine } from '@/lib/regions';
import { startCityLabel } from '@/lib/start-cities';
import { askAboutTripLink } from '@/lib/contact';
import styles from './TripCard.module.css';

/**
 * The one trip card used everywhere a trip is listed (the /trips page and
 * "More trips nearby" on a trip page), so every list looks the same.
 */

export interface Trip {
  id: string;
  slug?: string;
  title: string;
  short_description?: string;
  description: string;
  destination: string;
  original_price: number;
  discounted_price: number;
  discount_percentage: number;
  duration_days: number;
  duration_text?: string;
  max_participants: number;
  current_participants: number;
  seats_taken?: Record<string, number> | null;
  start_date: string;
  end_date?: string;
  image_url?: string;
  cover_image_url?: string;
  included_features?: string[];
  highlights?: string[];
  is_active: boolean;
  status?: string;
  completed_at?: string;
  postponed_to_date?: string;
  booking_deadline_date?: string;
  seat_lock_price?: number;
  early_bird_price?: number;
  booking_disabled?: boolean;
  is_recurring?: boolean;
  recurrence_day?: number | null;
  recurrence_weeks_ahead?: number | null;
  custom_dates?: string[] | null;
  date_settings?: DateSettings | null;
  pickup_points?: string[] | null;
  is_featured?: boolean;
  created_at?: string;
}

const inr = (n: number | string | null | undefined) =>
  Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
/** Days from today (India) to a YYYY-MM-DD date. */
function daysUntil(dateStr: string, today: Date) {
  const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000);
}

/** Can this trip be booked right now? (Not switched off by admin, and a seat left on some date.) */
export function isBookable(trip: Trip): boolean {
  return !isClosedForBooking(trip) && !isFull(trip);
}

/** Bookings are switched off (as opposed to full). Its dates mean nothing to a visitor, so they are not shown. */
export function isPaused(trip: Trip): boolean {
  return isClosedForBooking(trip);
}

/**
 * One trip as a shop would show it: photo, name, the main facts, price, the
 * amount that locks a seat and a View button. A trip that can't be booked is
 * greyed out and sells nothing: no dates, discount, lock price or "Must go",
 * only what it is, its last price and a way to ask us. An upright card, except in `.list` (the /trips page)
 * on phones, where it is a row with the photo on the left.
 */
export default function TripCard({ trip, departures: given, today: givenToday, eager }: { trip: Trip; departures?: string[]; today?: Date; eager?: boolean }) {
  const today = useMemo(() => givenToday || todayInIndia(), [givenToday]);
  const departures = useMemo(() => given || openDepartures(trip, today), [given, trip, today]);
  const [imgBroken, setImgBroken] = useState(false);
  const image = trip.cover_image_url || trip.image_url;
  const seatsLeft = seatCount(trip, today)?.left ?? null;
  const { from: price, varies } = priceRange(trip);
  const original = Number(trip.original_price) || 0;
  const off = price > 0 && original > price ? Math.round((1 - price / original) * 100) : 0;
  const closed = !isBookable(trip);
  const paused = isPaused(trip);
  const ended = paused && !trip.booking_disabled && !!trip.is_active && bookingEnded(trip);
  // Not next to an early bird price (the trip page drops the seat lock then), or when it would be the whole price.
  const lock = Number(trip.seat_lock_price) || 0;
  const showLock = !closed && lock > 0 && lock < price && !(Number(trip.early_bird_price) > 0);
  const next = departures[0]?.slice(0, 10);
  // "… 2D/3N Trip" at the end of a name goes: the length has its own line, and the two don't always agree.
  const title = tidyTitle(trip.title).replace(/\s+\d+\s*[DN]\s*\/\s*\d+\s*[DN](\s+trip)?$/i, '');

  // The year only when the date is far enough away to be unclear.
  const leaves = closed ? '' : !next ? 'Dates soon'
    : formatDeparture(next, { day: 'numeric', month: 'short', ...(daysUntil(next, today) > 300 ? { year: 'numeric' } : {}) });
  // As many cities as each layout has room for.
  const from = { narrow: startCityLabel(trip.pickup_points, 13), wide: startCityLabel(trip.pickup_points, 24) };
  const duration = durationLabel(trip.duration_text, trip.duration_days);

  return (
    <article data-trip={trip.id} className={`${styles.card} ${closed ? styles.closed : ''}`}>
      <div className={styles.photo}>
        {image && !imgBroken && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={IMG.cardLarge(image)} alt="" loading={eager ? 'eager' : 'lazy'} onError={() => setImgBroken(true)} />
        )}
      </div>

      <div className={styles.text}>
        {closed && (
          <p className={styles.tag}>
            {paused && !ended && <svg viewBox="0 0 16 16" aria-hidden><path d="M3.5 2h3v12h-3zm6 0h3v12h-3z" /></svg>}
            {ended ? 'Bookings closed' : paused ? 'Paused' : 'Fully booked'}
          </p>
        )}
        {/* Starred by admin on the Trips page. */}
        {!closed && trip.is_featured && (
          <p className={styles.tag}>
            <svg viewBox="0 0 16 16" aria-hidden><path d="m8 1.2 2.05 4.3 4.7.62-3.45 3.27.86 4.68L8 11.8l-4.16 2.27.86-4.68L1.25 6.12l4.7-.62z" /></svg>
            Must go
          </p>
        )}
        <h3 className={styles.name}>
          {/* The whole card is the link (stretched over it). */}
          <Link href={`/trips/${trip.slug || trip.id}`}>{title || placeLine(trip.destination) || 'Group trip'}</Link>
        </h3>
        <dl className={styles.facts}>
          {duration && <div><dt>Length</dt><dd>{duration}</dd></div>}
          {leaves && <div><dt>Next trip</dt><dd>{leaves}{departures.length > 1 && <span className={styles.wide}> + {departures.length - 1} more</span>}</dd></div>}
          {from.wide && (
            <div className={styles.from}>
              <dt>From</dt>
              <dd><span className={styles.wide}>{from.wide}</span><span className={styles.narrow}>{from.narrow}</span></dd>
            </div>
          )}
        </dl>
        {!closed && seatsLeft != null && seatsLeft < 5 && <p className={styles.few}>{seatsLeft === 1 ? 'Last seat' : `Last ${seatsLeft} seats`}</p>}
      </div>

      {closed ? (
        <div className={styles.ask}>
          {price > 0 && <p>{paused ? 'Last price' : 'Price'} <b>₹{inr(price)}</b></p>}
          {/* Lies above the link that covers the card. */}
          <a href={askAboutTripLink(title)} target="_blank" rel="noopener noreferrer" aria-label={`Ask on WhatsApp about ${title}`}>
            <svg viewBox="0 0 20 20" aria-hidden><path d="M10 2.75a7.25 7.25 0 0 0-6.3 10.85L2.75 17.25l3.75-.95A7.25 7.25 0 1 0 10 2.75Z" /></svg>
            Ask on WhatsApp
          </a>
        </div>
      ) : (
        <div className={styles.buy}>
          <div className={styles.money}>
            <p className={styles.price}>{price > 0 ? <>{varies && 'from '}<b>₹{inr(price)}</b> /person</> : <b>Price soon</b>}</p>
            {off > 0 && <p className={styles.was}><s><span className="sr-only">Usual price </span>₹{inr(original)}</s> <span>{off}% off</span></p>}
          </div>
          {showLock && <p className={styles.lock}>Lock seat <b>₹{inr(lock)}</b></p>}
          <span aria-hidden className={styles.button}>View trip</span>
        </div>
      )}
    </article>
  );
}
