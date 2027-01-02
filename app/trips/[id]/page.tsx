import { cache } from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { createPublicClient } from '@/lib/supabase/public';
import { ORG_ID, absoluteUrl, breadcrumbJsonLd, jsonLdString, pageMetadata } from '@/lib/seo';
import { regionOf, neighboursOf } from '@/lib/regions';
import { todayInIndia } from '@/lib/trip-dates';
import { isClosedForBooking, isFull, openDepartures } from '@/lib/trip-seats';
import { withSeats } from '@/lib/trip-seats-server';
import { priceRange } from '@/lib/trip-price';
import { createAdminClient } from '@/lib/supabase/admin';
import { globalDueDays, resolveDueDays } from '@/lib/payment-due';
import { TRIP_COLUMNS } from '@/lib/trip-columns';
import TripDetailClient, { type NearbyGroup } from './TripDetailClient';

// ISR: trip detail is public and identical for everyone. Render on the server
// and revalidate every 10 minutes so the HTML (including the JSON-LD) ships
// fully built instead of being fetched client-side after hydration.
export const revalidate = 600;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// cache() dedupes the fetch within a single request so generateMetadata and the
// page render share one DB round trip instead of two.
const getTrip = cache(async (idOrSlug: string) => {
  const supabase = createPublicClient();
  const query = supabase.from('trips').select(TRIP_COLUMNS);
  const { data } = UUID_RE.test(idOrSlug)
    ? await query.eq('id', idOrSlug).single()
    : await query.eq('slug', idOrSlug).single();
  return data ? (await withSeats([data as any]))[0] : null;
});

// Only what a trip card needs.
const CARD_COLUMNS =
  'id,slug,title,short_description,description,destination,original_price,discounted_price,discount_percentage,duration_days,duration_text,max_participants,current_participants,start_date,end_date,image_url,cover_image_url,gallery_images,is_active,status,booking_disabled,seat_lock_price,early_bird_price,is_recurring,recurrence_day,recurrence_weeks_ahead,custom_dates,date_settings,postponed_to_date,booking_deadline_date,pickup_points,is_featured,created_at';
const PAST_STATUSES = ['completed', 'cancelled', 'postponed'];

/**
 * "More trips in Uttarakhand" + "Trips nearby" for a trip page: same region
 * first, then neighbouring regions; open trips leaving soonest first. Falls
 * back to featured/newest trips when we can't place the trip.
 */
async function getNearby(trip: any): Promise<NearbyGroup[]> {
  const supabase = createPublicClient();
  const { data } = await supabase
    .from('trips')
    .select(CARD_COLUMNS)
    .or('is_active.eq.true,status.eq.active,status.eq.scheduled')
    .neq('id', trip.id)
    .limit(60);
  const today = todayInIndia();
  const others = (await withSeats(((data || []) as any[]).filter((t) => !PAST_STATUSES.includes(t.status || ''))))
    .map((t) => ({ t, next: openDepartures(t, today)[0] || '9999-12-31', open: !isClosedForBooking(t) && !isFull(t, today) }))
    // Bookable trips first, then by the next departure.
    .sort((a, b) => Number(b.open) - Number(a.open) || a.next.localeCompare(b.next))
    .map((x) => x.t);

  const region = regionOf(trip.destination, trip.title);
  const near = neighboursOf(region);
  const same = region ? others.filter((t) => regionOf(t.destination, t.title) === region).slice(0, 6) : [];
  const neighbours = others.filter((t) => near.includes(regionOf(t.destination, t.title) || '')).slice(0, Math.max(3, 6 - same.length));

  const groups: NearbyGroup[] = [];
  if (same.length) groups.push({ title: `More trips in ${region}`, trips: same });
  if (neighbours.length) groups.push({ title: same.length ? 'Trips nearby' : `Trips near ${region}`, trips: neighbours });
  if (!groups.length) {
    const picks = [...others].sort((a, b) => Number(!!b.is_featured) - Number(!!a.is_featured)).slice(0, 3);
    if (picks.length) groups.push({ title: 'You might also like', trips: picks });
  }
  return groups;
}

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const trip = await getTrip(String(params.id));
  if (!trip) return { title: 'Trip not found', robots: { index: false, follow: true } };
  const lowest = priceRange(trip).from;
  const price = lowest ? `₹${lowest.toLocaleString('en-IN')}` : '';
  const days = trip.duration_text?.trim() || (trip.duration_days ? `${trip.duration_days} days` : '');
  const facts = [days, price && `from ${price}`].filter(Boolean).join(' · ');
  const base =
    trip.short_description ||
    trip.description ||
    `Join our ${trip.destination} group trip with Ghumakkars — stays, travel and plans sorted.`;
  return pageMetadata({
    title: `${trip.title}${facts ? ` — ${facts}` : ''}`,
    description: facts ? `${facts}. ${base}` : base,
    path: `/trips/${trip.slug || trip.id}`,
    // Branded share card: the trip's cover photo with name, duration and price
    // on it. v= changes when the trip is edited so WhatsApp/Facebook re-fetch.
    // c= is the card design version: bump it after changing the card so
    // previews that were already cached get fetched again.
    image: `/og?trip=${encodeURIComponent(trip.slug || trip.id)}&c=3&v=${
      trip.updated_at ? new Date(trip.updated_at).getTime().toString(36) : '1'
    }`,
    imageAlt: `${trip.title} — ${trip.destination} group trip with Ghumakkars`,
    keywords: [
      `${trip.destination} trip`,
      `${trip.destination} group trip`,
      `${trip.destination} tour package`,
      `${trip.destination} budget trip`,
      trip.title,
      'group trips India',
    ],
  });
}

/** schema.org TouristTrip + breadcrumbs, rendered into the server HTML. */
function tripJsonLd(trip: any) {
  const url = absoluteUrl(`/trips/${trip.slug || trip.id}`);
  const gallery: string[] = Array.isArray(trip.gallery_images) ? trip.gallery_images.filter(Boolean) : [];
  const images = [trip.cover_image_url || trip.image_url, ...gallery].filter(Boolean).slice(0, 6);
  const past = PAST_STATUSES.includes(trip.status || '');
  const availability = past
    ? 'https://schema.org/Discontinued'
    : isClosedForBooking(trip) || isFull(trip)
      ? 'https://schema.org/SoldOut'
      : 'https://schema.org/InStock';
  const highlights: string[] = Array.isArray(trip.highlights) ? trip.highlights.filter(Boolean) : [];

  return [
    {
      '@context': 'https://schema.org',
      '@type': 'TouristTrip',
      '@id': `${url}#trip`,
      name: trip.title,
      description: trip.short_description || trip.description || undefined,
      url,
      image: images.length ? images : undefined,
      touristType: ['Group travellers', 'Budget travellers', 'Backpackers'],
      ...(trip.start_date ? { startDate: trip.start_date } : {}),
      ...(trip.end_date ? { endDate: trip.end_date } : {}),
      ...(trip.duration_days ? { duration: `P${trip.duration_days}D` } : {}),
      ...(trip.destination
        ? { itinerary: { '@type': 'Place', name: trip.destination, address: { '@type': 'PostalAddress', addressCountry: 'IN' } } }
        : {}),
      ...(highlights.length
        ? {
            subjectOf: {
              '@type': 'ItemList',
              name: 'Trip highlights',
              itemListElement: highlights.map((h, i) => ({ '@type': 'ListItem', position: i + 1, name: h })),
            },
          }
        : {}),
      ...(trip.discounted_price
        ? {
            offers: {
              '@type': 'Offer',
              price: priceRange(trip).from,
              priceCurrency: 'INR',
              availability,
              url,
              seller: { '@id': ORG_ID },
            },
          }
        : {}),
      provider: { '@id': ORG_ID },
    },
    breadcrumbJsonLd([
      { name: 'Trips', path: '/trips' },
      { name: trip.title, path: `/trips/${trip.slug || trip.id}` },
    ]),
  ];
}

export default async function TripDetailPage({ params }: { params: { id: string } }) {
  const trip = await getTrip(String(params.id));
  // Preserve the previous behaviour: a missing trip redirects to the list.
  if (!trip) redirect('/trips');
  const [nearby, usualDueDays] = await Promise.all([
    getNearby(trip).catch(() => [] as NearbyGroup[]),
    globalDueDays(createAdminClient()).catch(() => null),
  ]);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(tripJsonLd(trip)) }} />
      <TripDetailClient trip={trip} nearby={nearby} dueDays={resolveDueDays(trip.payment_due_days_before, usualDueDays)} />
    </>
  );
}
