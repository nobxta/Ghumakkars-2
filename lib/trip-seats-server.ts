import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { SEAT_STATUSES } from '@/lib/booking-admin-sync';
import { ONLINE_CHECKOUT_TTL_MS } from '@/lib/booking-holds';
import { toDateString } from '@/lib/recurrence';
import { todayInIndia } from '@/lib/trip-dates';
import type { TripSeatFields } from '@/lib/trip-seats';

/**
 * Seats taken on each upcoming departure: booked ones, plus bookings waiting for
 * the admin. `checkouts` adds online payments in progress, as the booking API
 * does; leave them out on cached pages, where an abandoned one would linger.
 */
export async function seatsTakenByDate(admin: SupabaseClient, tripId: string, { checkouts = false } = {}): Promise<Record<string, number>> {
  const { data, error } = await admin
    .from('bookings')
    .select('departure_date, number_of_participants, booking_status, payment_mode, created_at')
    .eq('trip_id', tripId)
    .gte('departure_date', toDateString(todayInIndia()))
    .in('booking_status', [...SEAT_STATUSES, 'pending']);
  if (error) throw error;
  const cutoff = Date.now() - ONLINE_CHECKOUT_TTL_MS;
  const taken: Record<string, number> = {};
  (data || []).forEach((b: any) => {
    if (b.booking_status === 'pending' && b.payment_mode === 'razorpay'
      && !(checkouts && new Date(b.created_at).getTime() >= cutoff)) return;
    const date = String(b.departure_date).slice(0, 10);
    taken[date] = (taken[date] || 0) + (Number(b.number_of_participants) || 1);
  });
  return taken;
}

/** Seats held by bookings that are not confirmed yet, on every date together. For trips with one date. */
export async function pendingSeats(admin: SupabaseClient, tripId: string): Promise<number> {
  const { data, error } = await admin
    .from('bookings')
    .select('number_of_participants, payment_mode, created_at')
    .eq('trip_id', tripId)
    .eq('booking_status', 'pending');
  if (error) throw error;
  const cutoff = Date.now() - ONLINE_CHECKOUT_TTL_MS;
  return (data || [])
    .filter((b: any) => b.payment_mode !== 'razorpay' || new Date(b.created_at).getTime() >= cutoff)
    .reduce((sum: number, b: any) => sum + (Number(b.number_of_participants) || 1), 0);
}

/**
 * Adds `seats_taken` to the trips that need it (several dates and a seat limit).
 * If the count can't be read the trip stays open, and the booking API decides.
 */
export async function withSeats<T extends TripSeatFields & { id: string }>(trips: T[]): Promise<T[]> {
  return Promise.all(trips.map(async (trip) => {
    if (!trip.is_recurring || !(Number(trip.max_participants) > 0)) return trip;
    try {
      return { ...trip, seats_taken: await seatsTakenByDate(createAdminClient(), trip.id) };
    } catch (e) {
      console.error('withSeats:', e);
      return trip;
    }
  }));
}
