import { createPublicClient } from '@/lib/supabase/public';
import { IMG } from '@/lib/image';
import { daysRange, tidyTitle } from '@/lib/regions';
import { listPriceOn } from '@/lib/trip-price';
import { isFull, openDepartures } from '@/lib/trip-seats';
import { withSeats } from '@/lib/trip-seats-server';

/** Data for the home page (app/page.tsx). */

export type Departure = {
  href: string;
  title: string;
  days: string;
  /** Price per day, rounded up, using the shortest length the trip is sold in. 0 if unknown. */
  perDay: number;
  dates: string[]; // YYYY-MM-DD, soonest first, never empty
  /** For the first of these dates. */
  price: number;
  original: number;
  seatLock: number;
  photo: string;
};

const COLUMNS =
  'id,slug,title,original_price,discounted_price,duration_days,duration_text,max_participants,current_participants,start_date,postponed_to_date,is_recurring,recurrence_day,recurrence_weeks_ahead,custom_dates,date_settings,seat_lock_price,booking_disabled,cover_image_url,image_url,status';

// The Manali covers are posters with text on them. They work on /trips, but not as a clean photo here.
const MANALI_PHOTO = '/images/destinations/solang/winter-paragliding.webp';

/** Trips people can book right now, soonest departure first. */
export async function getDepartures(): Promise<Departure[]> {
  const { data } = await createPublicClient()
    .from('trips')
    .select(COLUMNS)
    .or('is_active.eq.true,status.eq.active,status.eq.scheduled');

  return (await withSeats((data || []) as any[]))
    .filter((t) => !t.booking_disabled && !['completed', 'cancelled', 'postponed'].includes(t.status || ''))
    .filter((t) => !isFull(t))
    .map((t) => {
      const range = daysRange(t.duration_text, t.duration_days);
      const dates = openDepartures(t);
      const price = listPriceOn(t, dates[0]);
      return {
        href: `/trips/${t.slug || t.id}`,
        title: tidyTitle(t.title).replace(/\s+\d+D\/\d+N(\s+trip)?$/i, '').replace('Mcleodganj', 'McLeodganj'), // the length has its own place
        days: !range ? '' : range.min === range.max ? `${range.max} days` : `${range.min}–${range.max} days`,
        perDay: range ? Math.ceil(price / range.min) : 0,
        dates,
        price,
        original: Number(t.original_price),
        seatLock: Math.round(Number(t.seat_lock_price || 0)),
        photo: /manali/i.test(t.title) ? MANALI_PHOTO : IMG.cardLarge(t.cover_image_url || t.image_url),
      };
    })
    .filter((t) => t.dates.length > 0)
    .sort((a, b) => a.dates[0].localeCompare(b.dates[0]) || a.price - b.price);
}

export const rupees = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

/** Road distance from Delhi, rounded (it varies a little by route). Nearest first. */
export const PLACES = [
  { name: 'Rishikesh', slug: 'rishikesh', km: 240, photo: '/images/destinations/rishikesh/triveni-ghat-aarti.webp' },
  { name: 'Mussoorie', slug: 'mussorie', km: 280, photo: '/images/destinations/landour/mussoorie-from-landour.webp' },
  { name: 'Kasol', slug: 'kasol', km: 520, photo: '/images/destinations/kasol/tosh.webp' },
  { name: 'Manali', slug: 'manali', km: 540, photo: '/images/destinations/solang/solang-snow.webp' },
  { name: 'Spiti', slug: 'spiti', km: 730, photo: '/images/destinations/spiti/key-monastery.webp' },
];

/** Photos on this page that need a credit (see lib/photo-credits.ts). */
export const CREDITED_PHOTOS = [...PLACES.map((p) => p.photo), MANALI_PHOTO];

const CLOUD = 'https://res.cloudinary.com/dumhqc5k6/image/upload';
/** Real Ghumakkars batches. */
export const GROUP_PHOTOS = {
  jibhi: `${CLOUD}/v1794397594/trips/mfkequr7mzsyz4pu7jks.png`,
  mcleodganj: `${CLOUD}/v1794422421/trips/u8yioepu78jcfzrxakcl.jpg`,
};

/**
 * Add only real reviews, with the traveller's permission. The section stays hidden while this is empty.
 */
export const REVIEWS: { quote: string; name: string; trip: string; date: string; photo?: string }[] = [];
