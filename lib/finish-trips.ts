import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { toDateString } from '@/lib/recurrence';
import { lastTripDay, todayInIndia } from '@/lib/trip-dates';

/**
 * Trips finish by themselves: the day after everyone is back, their bookings become "completed".
 *
 * Only the status changes. Money, seats and partner bookings stay as they are, and nobody gets
 * a message. What a traveller still owes is worked out from their payments, so it keeps showing.
 */
const CAN_FINISH = ['confirmed', 'seat_locked', 'on_trip'];
const EVERY_MS = 60 * 60 * 1000;

/** Whether everyone on this booking's trip is home. Not while a payment waits for our check. */
export function isFinished(booking: any, today: string): boolean {
  const trip = Array.isArray(booking.trips) ? booking.trips[0] : booking.trips;
  if (!trip || trip.status === 'cancelled' || (trip.status === 'postponed' && !trip.postponed_to_date)) return false;
  if ((booking.payment_transactions || []).some((t: any) => t.payment_status === 'pending')) return false;
  const home = lastTripDay(trip, booking.departure_date);
  return !!home && home < today;
}

/** Returns how many bookings were finished. */
export async function finishPastTrips(admin: SupabaseClient = createAdminClient()): Promise<number> {
  const today = toDateString(todayInIndia());
  const { data, error } = await admin.from('bookings')
    .select('id, departure_date, trips ( status, is_recurring, start_date, end_date, postponed_to_date, duration_days, duration_text ), payment_transactions ( payment_status )')
    .in('booking_status', CAN_FINISH)
    .order('departure_date', { ascending: true })
    .limit(1000);
  if (error) throw error;
  const ids = (data || []).filter((b) => isFinished(b, today)).map((b) => b.id);
  let done = 0;
  for (let i = 0; i < ids.length; i += 100) {
    // The status is checked again: an admin may have cancelled one in the meantime.
    const { data: changed, error: problem } = await admin.from('bookings')
      .update({ booking_status: 'completed' }).in('id', ids.slice(i, i + 100)).in('booking_status', CAN_FINISH).select('id');
    if (problem) throw problem;
    done += changed?.length || 0;
  }
  return done;
}

/** Runs when the live server starts, then every hour. */
export function keepTripsFinished() {
  const run = () => finishPastTrips()
    .then((n) => { if (n) console.log(`Trips finished: ${n} bookings are now completed`); })
    .catch((e) => console.error('Finishing past trips failed:', e));
  setTimeout(run, 20_000).unref();
  setInterval(run, EVERY_MS).unref();
}
