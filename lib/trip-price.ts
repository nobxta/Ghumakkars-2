import { openDepartures, type TripSeatFields } from './trip-seats';

/**
 * What a seat costs on a date. A date can have its own price (set in the trip's
 * "Dates & seats" step); all others cost the trip's normal price.
 */

export interface TripPriceFields extends TripSeatFields {
  discounted_price?: number | string | null;
}

/** The price an admin gave this one date, or 0. */
export function ownPriceOn(trip: TripPriceFields, date?: string | null): number {
  return (trip.is_recurring && date && Number(trip.date_settings?.[date]?.price)) || 0;
}

/** Normal price per person on a date, before early bird and coupons. */
export function listPriceOn(trip: TripPriceFields, date?: string | null): number {
  return ownPriceOn(trip, date) || Number(trip.discounted_price) || 0;
}

/**
 * Lowest price on the dates that can still be booked, and whether others cost more
 * ("from ₹5,999"). `priceOn` is another way to price a date, such as with early bird.
 */
export function priceRange(trip: TripPriceFields, priceOn: (date?: string) => number = (d) => listPriceOn(trip, d)): { from: number; varies: boolean } {
  const prices = trip.is_recurring ? openDepartures(trip).map(priceOn) : [];
  if (!prices.length) return { from: priceOn(), varies: false };
  const from = Math.min(...prices);
  return { from, varies: prices.some((p) => p !== from) };
}
