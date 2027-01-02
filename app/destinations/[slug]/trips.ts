import { createPublicClient } from '@/lib/supabase/public';
import { regionOf } from '@/lib/regions';
import { todayInIndia } from '@/lib/trip-dates';
import { isClosedForBooking, isFull, openDepartures } from '@/lib/trip-seats';
import { withSeats } from '@/lib/trip-seats-server';
import type { Trip } from '@/components/trips/TripCard';

const CARD_COLUMNS =
  'id,slug,title,short_description,description,destination,original_price,discounted_price,discount_percentage,duration_days,duration_text,max_participants,current_participants,start_date,end_date,image_url,cover_image_url,is_active,status,booking_disabled,seat_lock_price,early_bird_price,is_recurring,recurrence_day,recurrence_weeks_ahead,custom_dates,date_settings,postponed_to_date,booking_deadline_date,pickup_points,is_featured,created_at';
const PAST_STATUSES = ['completed', 'cancelled', 'postponed'];

/** Places seen as part of a trip to a bigger one next door. */
const PART_OF: Record<string, string> = { solang: 'Manali', landour: 'Mussoorie' };

const goesTo = (t: Trip, place: string) => `${t.title} ${t.destination}`.toLowerCase().includes(place.toLowerCase());

/**
 * Trips that can be booked now and go to this place, soonest first. When there
 * are none, trips in the same state. Empty when there is nothing to book.
 */
export async function tripsFor(slug: string, name: string, location: string): Promise<{ title: string; here: boolean; trips: Trip[] }> {
  const none = { title: '', here: false, trips: [] };
  try {
    const { data } = await createPublicClient().from('trips').select(CARD_COLUMNS)
      .or('is_active.eq.true,status.eq.active,status.eq.scheduled').limit(60);
    const today = todayInIndia();
    const open = (await withSeats(((data || []) as any[]).filter((t) => !PAST_STATUSES.includes(t.status || ''))))
      .filter((t) => !isClosedForBooking(t) && !isFull(t, today))
      .map((t) => ({ t: t as Trip, next: openDepartures(t, today)[0] || '9999-12-31' }))
      .sort((a, b) => a.next.localeCompare(b.next))
      .map((x) => x.t);
    for (const place of [name, PART_OF[slug]]) {
      const here = place ? open.filter((t) => goesTo(t, place)) : [];
      if (here.length) return { title: `Trips to ${place}`, here: true, trips: here.slice(0, 4) };
    }
    const state = regionOf(location);
    const near = open.filter((t) => state && regionOf(t.destination, t.title) === state);
    return near.length ? { title: `Trips in ${state}`, here: false, trips: near.slice(0, 4) } : none;
  } catch {
    // The guide must open even when the trips can't be read.
    return none;
  }
}
