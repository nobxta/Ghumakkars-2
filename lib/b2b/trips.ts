import { b2bDb } from '@/lib/b2b/db';
import { getSettings, type B2BSettings } from '@/lib/b2b/settings';
import { toDateString } from '@/lib/recurrence';
import { todayInIndia, upcomingDepartures } from '@/lib/trip-dates';
import { PAST_STATUSES, hasSeatLimit, isClosedForBooking, seatCount, seatLimitOn, seatsLeftOn } from '@/lib/trip-seats';
import { listPriceOn } from '@/lib/trip-price';
import { pendingSeats, seatsTakenByDate } from '@/lib/trip-seats-server';
import { blocks, calmCaps, dayText, dayTitle, lengthInWords, listItems, pickupPoints, plain } from '@/lib/trip-text';

/**
 * Trips as B2B sellers see them, in the API and in their panel.
 *
 * Every field is picked by hand: a new column on `trips` (a WhatsApp group link,
 * say) must never reach sellers by itself. Coupons, early-bird and seat-lock
 * offers are ours, so they are left out.
 */

export interface B2BDeparture {
  date: string;
  /** Null: this trip has no seat limit. */
  seats_left: number | null;
  status: 'open' | 'full';
  /** What the seller pays for one traveller on this date, and our own price for it. */
  b2b_price: number;
  public_price: number;
}

export interface B2BTrip {
  id: string;
  slug: string | null;
  title: string;
  destination: string;
  short_description: string;
  duration: string;
  /** Cover photo first. */
  images: string[];
  currency: 'INR';
  b2b_price: number;
  public_price: number;
  status: 'open' | 'full' | 'closed';
  next_departure: string | null;
  pickup_points: string[];
}

export interface B2BTripDetail extends B2BTrip {
  description: string;
  highlights: string[];
  itinerary: { day: number; title: string; text: string; points: string[]; meals: string }[];
  included: string[];
  not_included: string[];
  extras: string[];
  departures: B2BDeparture[];
}

const COLUMNS =
  'id, slug, title, destination, short_description, description, full_description, discounted_price, duration_days, duration_text, '
  + 'image_url, cover_image_url, gallery_images, highlights, day_wise_itinerary, included_features, excluded_features, free_perks, '
  + 'pickup_points, display_sections, is_active, status, booking_disabled, booking_deadline_date, start_date, postponed_to_date, '
  + 'is_recurring, recurrence_day, recurrence_weeks_ahead, custom_dates, date_settings, max_participants, current_participants';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A date that costs ₹1,000 more on our site costs the seller ₹1,000 more too. */
function departuresOf({ raw: trip, price, settings }: Sellable): B2BDeparture[] {
  if (!settings.bookings_open || isClosedForBooking(trip)) return [];
  const first = todayInIndia();
  first.setDate(first.getDate() + settings.close_days);
  return upcomingDepartures(trip).filter((date) => date >= toDateString(first)).map((date) => {
    const left = trip.is_recurring ? seatsLeftOn(trip, date) : seatCount(trip)?.left ?? null;
    const public_price = listPriceOn(trip, date);
    const more = public_price - (Number(trip.discounted_price) || 0);
    return { date, seats_left: left, status: left === 0 ? 'full' : 'open', b2b_price: Math.max(1, Math.round((price + more) * 100) / 100), public_price };
  });
}

function toTrip(found: Sellable): B2BTripDetail {
  const { raw: trip, price } = found;
  const show = trip.display_sections || {};
  const departures = departuresOf(found);
  const next = departures.find((d) => d.status === 'open')?.date ?? null;
  const days: any[] = show.itinerary !== false && Array.isArray(trip.day_wise_itinerary) ? trip.day_wise_itinerary : [];
  const photos = [trip.cover_image_url || trip.image_url, ...(show.photos !== false ? trip.gallery_images || [] : [])];
  return {
    id: trip.id,
    slug: trip.slug,
    title: calmCaps(plain(trip.title)),
    destination: calmCaps(plain(trip.destination)),
    short_description: plain(trip.short_description),
    duration: lengthInWords(trip.duration_text, trip.duration_days),
    images: Array.from(new Set<string>(photos.filter(Boolean))),
    currency: 'INR',
    b2b_price: price,
    public_price: Number(trip.discounted_price),
    status: next ? 'open' : departures.length ? 'full' : 'closed',
    next_departure: next,
    pickup_points: pickupPoints(trip.pickup_points).map((p) => p.label),
    description: blocks(trip.full_description || trip.description || trip.short_description)
      .map((b) => (b.kind === 'list' ? b.items.map((i) => `- ${i}`).join('\n') : b.text)).join('\n\n'),
    highlights: listItems(trip.highlights),
    itinerary: days.map((day, i) => {
      const { text, points, meals } = dayText(day.description, day.activities);
      return { day: Number(day.day) || i + 1, title: dayTitle(day.title), text: text.join('\n'), points, meals };
    }),
    included: show.included !== false ? listItems(trip.included_features) : [],
    not_included: show.included !== false ? listItems(trip.excluded_features) : [],
    extras: show.perks !== false ? listItems(trip.free_perks) : [],
    departures,
  };
}

interface Sellable {
  /** The row in `trips`, with the seats that are really taken. */
  raw: any;
  price: number;
  settings: B2BSettings;
}

/** Trips with a B2B price that is switched on and that are live on our own site. */
async function load(idOrSlug?: string): Promise<Sellable[]> {
  const admin = b2bDb();
  const [{ data: prices, error }, settings] = await Promise.all([admin.from('b2b_trip_prices').select('trip_id, price').eq('is_on', true), getSettings()]);
  if (error) throw error;
  if (!prices.length) return [];

  let query = admin.from('trips').select(COLUMNS).eq('is_active', true).in('id', prices.map((p) => p.trip_id));
  if (idOrSlug) query = query.eq(UUID.test(idOrSlug) ? 'id' : 'slug', idOrSlug);
  const { data: trips, error: tripsError } = await query;
  if (tripsError) throw tripsError;

  const priceOf = new Map(prices.map((p) => [p.trip_id, Number(p.price)]));
  const live = (trips as any[]).filter((t) => !PAST_STATUSES.includes(t.status || ''));
  return Promise.all(live.map(async (trip) => {
    // Not withSeats(): when seats can't be counted it says "no limit", and a seller would oversell.
    const price = priceOf.get(trip.id)!;
    if (!hasSeatLimit(trip)) return { raw: trip, price, settings };
    if (trip.is_recurring) return { raw: { ...trip, seats_taken: await seatsTakenByDate(admin, trip.id, { checkouts: true }) }, price, settings };
    // `current_participants` only knows confirmed people. Bookings waiting for us hold a seat too.
    return { raw: { ...trip, current_participants: (Number(trip.current_participants) || 0) + await pendingSeats(admin, trip.id) }, price, settings };
  }));
}

/** All trips: the ones that can be sold first, soonest departure on top. */
export async function listB2BTrips(): Promise<B2BTrip[]> {
  const order = (t: B2BTrip) => `${t.next_departure || '9999'} ${t.title}`;
  return (await load()).map(toTrip)
    .sort((a, b) => order(a).localeCompare(order(b)))
    .map(({ description, highlights, itinerary, included, not_included, extras, departures, ...trip }) => trip);
}

export async function getB2BTrip(idOrSlug: string): Promise<B2BTripDetail | null> {
  const [found] = await load(idOrSlug);
  return found ? toTrip(found) : null;
}

/** What the booking form offers: trips with an open date. */
export interface BookableTrip {
  id: string;
  title: string;
  image: string | null;
  b2b_price: number;
  pickup_points: string[];
  departures: B2BDeparture[];
}

export async function listBookable(): Promise<BookableTrip[]> {
  return (await load()).map(toTrip)
    .filter((t) => t.status === 'open')
    .sort((a, b) => a.title.localeCompare(b.title))
    .map(({ id, title, images, b2b_price, pickup_points, departures }) => ({ id, title, image: images[0] ?? null, b2b_price, pickup_points, departures }));
}

/** A departure sold past its limit. Only happens when two people book the last seats at the same moment. */
export async function isOversold(tripId: string, date: string): Promise<boolean> {
  const [found] = await load(tripId);
  if (!found) return true;
  const { raw } = found;
  const max = seatLimitOn(raw, date);
  return max > 0 && (raw.is_recurring ? raw.seats_taken[date] || 0 : raw.current_participants) > max;
}
