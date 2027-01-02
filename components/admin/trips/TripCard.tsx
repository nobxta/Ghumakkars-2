'use client';

import Link from 'next/link';
import { MoreHorizontal, Star } from 'lucide-react';
import { cldOptimize } from '@/lib/image';
import { formatDeparture, scheduleLabel, toDateString } from '@/lib/recurrence';
import { todayInIndia, upcomingDepartures } from '@/lib/trip-dates';
import { priceRange } from '@/lib/trip-price';
import { seatLimitOn, type TripOpenFields, type TripSeatFields } from '@/lib/trip-seats';
import s from './trips.module.css';

export interface AdminTrip extends TripOpenFields, TripSeatFields {
  id: string;
  slug?: string | null;
  title: string;
  destination?: string | null;
  original_price?: number | null;
  discounted_price?: number | null;
  duration_days?: number | null;
  end_date?: string | null;
  image_url?: string | null;
  cover_image_url?: string | null;
  scheduled_publish_at?: string | null;
  cancellation_reason?: string | null;
  completed_at?: string | null;
  actual_participants?: number | null;
  show_on_user_side?: boolean | null;
  is_featured?: boolean | null;
}

export type TripStatus = 'ongoing' | 'active' | 'scheduled' | 'draft' | 'postponed' | 'completed' | 'cancelled';

/** Ongoing: an active trip with today between its start and end date. */
export function tripStatus(trip: AdminTrip): TripStatus {
  const base = (trip.status || (trip.is_active ? 'active' : 'draft')) as TripStatus;
  if (base !== 'active' || !trip.start_date || !trip.end_date) return base;
  const today = new Date().setHours(0, 0, 0, 0);
  const day = (value: string) => new Date(value).setHours(0, 0, 0, 0);
  return today >= day(trip.start_date) && today <= day(trip.end_date) ? 'ongoing' : base;
}

/** Finished, cancelled or moved: takes no bookings, whatever its switch says. */
export const isOver = (status: TripStatus) => status === 'completed' || status === 'cancelled' || status === 'postponed';

/** People booked per trip on dates still to come. Undefined: loading. Null: could not be read. */
export type BookedAhead = Record<string, number> | null | undefined;

export const rupees = (value: unknown) => `₹${(Number(value) || 0).toLocaleString('en-IN')}`;
export const tripPhoto = (trip: AdminTrip, width: number) => cldOptimize(trip.cover_image_url || trip.image_url, width);

export function placeLine(trip: AdminTrip) {
  const days = Number(trip.duration_days) || 0;
  return [days && `${days} day${days === 1 ? '' : 's'}`, trip.destination?.trim()].filter(Boolean).join(', ');
}

/** A figure and the few words under it. `wide`: words a phone has no room for and does not need. */
interface Figure { value: string; words: string; wide?: boolean; none?: boolean }

function dateFigure(trip: AdminTrip, status: TripStatus): Figure {
  const figure = (value: string, words: string, wide = false): Figure => {
    const date = value.slice(0, 10);
    const year = date.slice(0, 4);
    return {
      value: formatDeparture(date, { day: 'numeric', month: 'short' }),
      words: year === String(new Date().getFullYear()) ? words : `${year}${wide ? '' : `, ${words}`}`,
      wide: wide && year === String(new Date().getFullYear()),
    };
  };
  if (status === 'draft') return { value: 'Draft', words: 'not live yet', wide: true };
  if (status === 'cancelled') return { value: 'Cancelled', words: 'not running', wide: true };
  if (status === 'completed') return trip.completed_at ? figure(trip.completed_at, 'completed') : { value: 'Completed', words: 'finished', wide: true };
  if (status === 'scheduled' && trip.scheduled_publish_at) return figure(trip.scheduled_publish_at, 'goes live');
  if (status === 'ongoing' && trip.end_date) return figure(trip.end_date, 'last day');
  if (status === 'postponed' && trip.postponed_to_date) return figure(trip.postponed_to_date, 'new date');

  const next = upcomingDepartures(trip)[0];
  if (!next) return { value: 'No date', words: 'nothing coming up', wide: true, none: true };
  const today = todayInIndia();
  const tomorrow = toDateString(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1));
  const soon = next === toDateString(today) ? 'Today' : next === tomorrow ? 'Tomorrow' : '';
  if (soon) return { value: soon, words: formatDeparture(next, { weekday: 'long', day: 'numeric', month: 'short' }), wide: true };
  return figure(next, formatDeparture(next, { weekday: 'long' }), true);
}

function peopleFigure(trip: AdminTrip, status: TripStatus, ahead: BookedAhead): Figure {
  if (status === 'completed') {
    const went = Number(trip.actual_participants ?? trip.current_participants) || 0;
    return { value: String(went), words: 'travelled', none: !went };
  }
  if (!trip.is_recurring) {
    const limit = seatLimitOn(trip);
    const booked = Number(trip.current_participants) || 0;
    return { value: limit ? `${booked}/${limit}` : String(booked), words: 'booked', none: !booked };
  }
  if (ahead === undefined) return { value: '…', words: 'booked', none: true };
  if (ahead === null) return { value: '?', words: 'not loaded', none: true };
  return { value: String(ahead[trip.id] || 0), words: 'booked', none: !ahead[trip.id] };
}

interface Props {
  trip: AdminTrip;
  index: number;
  ahead: BookedAhead;
  menuOpen: boolean;
  onStar: () => void;
  onBookings: () => void;
  onMenu: (button: HTMLElement) => void;
}

export function TripCard({ trip, index, ahead, menuOpen, onStar, onBookings, onMenu }: Props) {
  const status = tripStatus(trip);
  const over = isOver(status);
  const photo = tripPhoto(trip, 640);
  const date = dateFigure(trip, status);
  const people = peopleFigure(trip, status, ahead);
  const { from, varies } = priceRange(trip);
  const was = Number(trip.original_price) || 0;
  const place = placeLine(trip);
  const note = [
    status === 'cancelled' && trip.cancellation_reason,
    over && trip.show_on_user_side === false && 'Hidden from the website',
  ].filter(Boolean).join('. ');

  return (
    <article className={s.card} data-off={!!trip.booking_disabled || over} data-note={!!note} style={{ ['--i' as string]: index }}>
      <div className={s.photo}>
        {photo
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={photo} alt="" loading={index < 8 ? 'eager' : 'lazy'} decoding="async" />
          : 'No photo'}
      </div>

      <div className={s.about}>
        <div>
          <h3 className={s.name}>
            <Link href={`/admin/trips/${trip.id}`}>{trip.title?.trim() || 'Untitled trip'}</Link>
            {trip.is_featured && <Star className={s.first} aria-label="Shown first on the trips page" />}
          </h3>
          {trip.booking_disabled && !over && <p className={s.warn}>Bookings off</p>}
          <p className={s.place} title={trip.destination || undefined}>{place || 'No place yet'}</p>
        </div>
        <button
          type="button"
          className={s.star}
          onClick={onStar}
          aria-pressed={!!trip.is_featured}
          aria-label={`Show ${trip.title} first on the trips page`}
          title={trip.is_featured ? 'Shown first on the trips page' : 'Show first on the trips page'}
        >
          <Star strokeWidth={1.75} />
        </button>
      </div>

      <dl className={s.figures}>
        <div title={trip.is_recurring ? scheduleLabel(trip) : undefined}>
          <dt data-wide={date.wide || undefined}>{date.words}</dt>
          <dd data-none={!!date.none}>{date.value}</dd>
        </div>
        <div title={trip.is_recurring && !over ? 'People booked on every date still to come' : undefined}>
          <dt>{people.words}</dt>
          <dd data-none={!!people.none}>{people.value}</dd>
        </div>
        <div>
          <dt data-wide>{was > from && from > 0 ? <s>{rupees(was)}</s> : !from ? 'not set yet' : varies ? 'and up' : 'per person'}</dt>
          <dd data-none={!from}>{from ? rupees(from) : 'No price'}</dd>
        </div>
      </dl>

      {note && <p className={s.note}>{note}</p>}

      <div className={s.foot}>
        {over ? <span className={s.closed}>Bookings closed</span> : (
          <label className={s.sell}>
            <button
              type="button"
              role="switch"
              className="switch"
              aria-checked={!trip.booking_disabled}
              aria-label={`Bookings for ${trip.title}`}
              onClick={onBookings}
            ><span /></button>
            <span aria-hidden>{trip.booking_disabled ? 'Bookings off' : status === 'active' || status === 'ongoing' ? 'Bookings on' : 'On when live'}</span>
          </label>
        )}
        <Link href={`/admin/trips/edit/${trip.id}`} className={s.edit} aria-label={`Edit ${trip.title}`}>Edit</Link>
        <button
          type="button"
          className={s.more}
          aria-label={`More for ${trip.title}`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={(e) => onMenu(e.currentTarget)}
        ><MoreHorizontal /></button>
      </div>
    </article>
  );
}
