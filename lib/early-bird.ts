/**
 * Early-bird pricing — shared by the booking page and the booking API so the
 * server charges exactly the per-person price the page showed, and nobody can
 * claim the early-bird price after it has ended.
 */
import { listPriceOn, ownPriceOn, type TripPriceFields } from './trip-price';

interface EarlyBirdTrip extends Omit<TripPriceFields, 'current_participants'> {
  early_bird_price?: number | string | null;
  early_bird_conditions?: any;
  current_participants?: number | string | null;
}

/**
 * Per-person price for a departure, booked right now: the early-bird price when all its
 * conditions are met. A date with its own price always costs that.
 */
export function effectivePerPersonPrice(trip: EarlyBirdTrip, date?: string | null, now: Date = new Date()): number {
  const priced = trip as TripPriceFields;
  if (ownPriceOn(priced, date)) return ownPriceOn(priced, date);
  const regular = listPriceOn(priced);
  const eb = trip.early_bird_conditions;
  const ebPrice = Number(trip.early_bird_price) || 0;
  // An "early bird" price that isn't lower is a mistake: nobody pays more for booking early.
  if (!eb?.enabled || ebPrice <= 0 || ebPrice >= regular) return regular;

  const conditions: any[] = Array.isArray(eb.conditions) ? eb.conditions : [];
  if (conditions.length === 0) return regular;

  const allMet = conditions.every((c: any) => {
    if (c?.type === 'date_range' && c.value) {
      const [start, end] = String(c.value).split('|');
      if (!start || !end) return false;
      return now >= new Date(start) && now <= new Date(end);
    }
    if (c?.type === 'first_bookings' && c.value) {
      return (Number(trip.current_participants) || 0) < parseInt(String(c.value), 10);
    }
    // user_limit & discount_code are not enforced here
    return true;
  });
  return allMet ? ebPrice : regular;
}
