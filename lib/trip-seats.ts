import { toDateString, tripDepartures } from './recurrence';
import { todayInIndia, upcomingDepartures, type TripDateFields } from './trip-dates';

/**
 * Whether a trip can be booked and how many seats are left, for the trip cards,
 * the trip page and the booking form. The booking API uses the same closed rule
 * and has the last word on seats.
 *
 * `max_participants` is the limit for ONE departure; a date can have its own in
 * `date_settings`. `current_participants` counts everyone on every date, so it only
 * answers for trips with one date.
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

/** Seats in all on a departure. 0: no limit. */
export function seatLimitOn(trip: TripSeatFields, date?: string | null): number {
  const own = trip.is_recurring && date ? Number(trip.date_settings?.[date]?.seats) || 0 : 0;
  return own || Math.max(0, Number(trip.max_participants) || 0);
}

/** Whether seats need counting: a limit for the trip, or for any one date. */
export function hasSeatLimit(trip: TripSeatFields): boolean {
  return Number(trip.max_participants) > 0 || (!!trip.is_recurring && Object.values(trip.date_settings || {}).some((s) => Number(s?.seats) > 0));
}

/** Seats left on one departure of a trip with several. Null: no limit, or not known. */
export function seatsLeftOn(trip: TripSeatFields, date: string): number | null {
  const max = seatLimitOn(trip, date);
  if (max <= 0 || !trip.seats_taken) return null;
  return Math.max(0, max - (trip.seats_taken[date] || 0));
}

/** Seats left and seats in all, over every upcoming departure. Null: some date has no limit, or not known. */
export function seatCount(trip: TripSeatFields, today: Date = todayInIndia()): { left: number; total: number } | null {
  if (!trip.is_recurring) {
    const max = seatLimitOn(trip);
    return max ? { left: Math.max(0, max - (Number(trip.current_participants) || 0)), total: max } : null;
  }
  const dates = tripDepartures(trip, today);
  if (!trip.seats_taken || dates.length === 0 || dates.some((d) => !seatLimitOn(trip, d))) return null;
  return {
    left: dates.reduce((sum, d) => sum + (seatsLeftOn(trip, d) ?? 0), 0),
    total: dates.reduce((sum, d) => sum + seatLimitOn(trip, d), 0),
  };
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
