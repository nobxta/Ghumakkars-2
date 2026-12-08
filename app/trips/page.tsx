import type { Metadata } from 'next';
import { createPublicClient } from '@/lib/supabase/public';
import { absoluteUrl, breadcrumbJsonLd, jsonLdString, pageMetadata } from '@/lib/seo';
import TripsBrowser from './TripsBrowser';

// ISR: the public trips list is the same for everyone, so render it on the
// server and revalidate every 10 minutes instead of fetching client-side on
// every visit. This removes the client data waterfall (HTML now arrives with
// trips already in it) and makes the page feel instant.
export const revalidate = 600;

export const metadata: Metadata = pageMetadata({
  title: 'Upcoming Group Trips Across India — Manali, Goa, Rishikesh & More',
  description:
    'Browse upcoming budget group trips across India — Manali, Goa, Rishikesh, Kashmir and more. Compare dates and prices, lock your seat with a small deposit, pay the rest later.',
  path: '/trips',
  ogHeadline: 'Upcoming group trips across India',
  keywords: [
    'group trips India',
    'upcoming group trips',
    'budget tour packages India',
    'Manali group trip',
    'Goa group trip',
    'Rishikesh trip package',
    'Kashmir group tour',
  ],
});

const TRIP_COLUMNS =
  'id,slug,title,short_description,description,destination,original_price,discounted_price,discount_percentage,duration_days,duration_text,max_participants,current_participants,start_date,end_date,image_url,cover_image_url,included_features,highlights,is_active,status,completed_at,postponed_to_date,booking_deadline_date,seat_lock_price,early_bird_price,booking_disabled,is_recurring,recurrence_day,recurrence_weeks_ahead,custom_dates,is_featured,created_at,updated_at';

const PAST_STATUSES = ['completed', 'cancelled', 'postponed'];

export default async function TripsPage() {
  const supabase = createPublicClient();

  // Fetch active and past trips in parallel — no sequential waterfall.
  const [activeRes, pastRes] = await Promise.all([
    supabase
      .from('trips')
      .select(TRIP_COLUMNS)
      .or('is_active.eq.true,status.eq.active,status.eq.scheduled')
      .order('created_at', { ascending: false }),
    supabase
      .from('trips')
      .select(TRIP_COLUMNS)
      .in('status', PAST_STATUSES)
      .order('updated_at', { ascending: false })
      .limit(20),
  ]);

  const activeData = (activeRes.data || []) as any[];
  const pastData = (pastRes.data || []) as any[];

  const pastIds = new Set(pastData.map((t) => t.id));
  // Ensure completed/cancelled/postponed never show under Available.
  const availableOnly = activeData.filter(
    (t) => !PAST_STATUSES.includes(t.status || '') && !pastIds.has(t.id)
  );

  // ItemList of the open trips so search engines discover every trip page
  // from the listing, plus a breadcrumb trail.
  const listJsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: 'Upcoming group trips by Ghumakkars',
      url: absoluteUrl('/trips'),
      numberOfItems: availableOnly.length,
      itemListElement: availableOnly.map((t, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        url: absoluteUrl(`/trips/${t.slug || t.id}`),
        name: t.title,
      })),
    },
    breadcrumbJsonLd([{ name: 'Trips', path: '/trips' }]),
  ];

  return (
    <div className="min-h-screen bg-gray-50 pt-16 pb-24 md:pb-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(listJsonLd) }} />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-8">
        <div className="mb-4 sm:mb-6">
          <h1 className="text-2xl sm:text-[32px] font-bold text-slate-900 tracking-tight leading-tight">
            Explore trips
          </h1>
          <p className="mt-1 text-sm sm:text-[15px] text-slate-500">
            Small-group trips across India. Reserve your seat with a small amount and pay the rest later.
          </p>
        </div>

        <TripsBrowser trips={availableOnly} completedTrips={pastData} />
      </div>
    </div>
  );
}
