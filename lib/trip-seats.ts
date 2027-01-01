import { toDateString, tripDepartures } from './recurrence';
import { todayInIndia, upcomingDepartures, type TripDateFields } from './trip-dates';

/**
 * Whether a trip can be booked and how many seats are left, for the trip cards,
 * the trip page and the booking form. The booking API uses the same closed rule
 * and has the last word on seats.
 *
 * `max_participants` is the limit for ONE departure. `current_participants`
 * counts everyone on every date, so it only answers for trips with one date.
 */

export interface TripOpenFields extends TripDateFields {
  booking_deadline_date?: string | null;
  booking_disabled?: boolean | null;
  is_active?: boolean | null;
  status?: string | null;
}

export interface TripSeatFields extends TripDateFields {
  max_participants?: number | null;
  current_participants?: number | null;
  /** Seats taken per departure (YYYY-MM-DD). Added by withSeats(); missing means we don't know. */
  seats_taken?: Record<string, number> | null;
}

export const PAST_STATUSES = ['completed', 'cancelled', 'postponed'];

/**
 * The last day to book has passed, or the trip has already left. Only for trips with one
 * date: the others keep offering their next one, and have no deadline. The day itself still counts.
 */
export function bookingEnded(trip: TripOpenFields, today: Date = todayInIndia()): boolean {
  if (trip.is_recurring) return false;
  const now = toDateString(today);
  return [trip.booking_deadline_date, trip.postponed_to_date || trip.start_date].some((d) => !!d && d.slice(0, 10) < now);
}

/** Paused, hidden, cancelled, postponed, finished or past its deadline: takes no bookings, whatever seats are left. */
export function isClosedForBooking(trip: TripOpenFields, today?: Date): boolean {
  return !!trip.booking_disabled || !trip.is_active || PAST_STATUSES.includes(trip.status || '') || bookingEnded(trip, today);
}

/** Seats left on one departure of a trip with several. Null: no limit, or not known. */
export function seatsLeftOn(trip: TripSeatFields, date: string): number | null {
  const max = Number(trip.max_participants) || 0;
  if (max <= 0 || !trip.seats_taken) return null;
  return Math.max(0, max - (trip.seats_taken[date] || 0));
}

/** Seats left and seats in all, over every upcoming departure. Null: no limit, or not known. */
export function seatCount(trip: TripSeatFields, today: Date = todayInIndia()): { left: number; total: number } | null {
  const max = Number(trip.max_participants) || 0;
  if (max <= 0) return null;
  if (!trip.is_recurring) return { left: Math.max(0, max - (Number(trip.current_participants) || 0)), total: max };
  const dates = tripDepartures(trip, today);
  if (!trip.seats_taken || dates.length === 0) return null;
  return { left: dates.reduce((sum, d) => sum + (seatsLeftOn(trip, d) ?? 0), 0), total: max * dates.length };
}

/** No seat left on any date. */
export function isFull(trip: TripSeatFields, today?: Date): boolean {
  return seatCount(trip, today)?.left === 0;
}

/** Upcoming departures that still have a seat. */
export function openDepartures(trip: TripSeatFields, today: Date = todayInIndia()): string[] {
  const dates = upcomingDepartures(trip, today);
  return trip.is_recurring ? dates.filter((d) => seatsLeftOn(trip, d) !== 0) : dates;
}
