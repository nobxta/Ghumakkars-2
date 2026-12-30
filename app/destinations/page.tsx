import type { Metadata } from 'next';
import Link from 'next/link';
import { destinationsData } from '@/lib/destinations';
import { photoCredits } from '@/lib/photo-credits';
import { regionOf } from '@/lib/regions';
import { absoluteUrl, breadcrumbJsonLd, jsonLdString, pageMetadata } from '@/lib/seo';
import Cards from './Cards';
import { colourOf } from './colours';
import styles from './destinations.module.css';

// Every guide in lib/destinations.ts shows up here by itself.
const guides = Object.values(destinationsData).map((d) => ({
  slug: d.slug,
  colour: colourOf(d.slug),
  name: d.name,
  bestTime: d.bestTime,
  days: d.idealDuration,
  state: regionOf(d.location) || d.location,
  photos: (d.cardPhotos ?? [[d.name, d.image]]).map(([spot, src]) => ({ spot, src })),
}));

export const metadata: Metadata = pageMetadata({
  title: 'Travel Guides — Kasol, Manali, Jibhi, Udaipur & More',
  description:
    'Travel guides to Kasol, Mussoorie, Manali, Rishikesh, McLeodganj, Jibhi, Udaipur and more: best time to visit, top places, food, how many days you need and practical tips.',
  path: '/destinations',
  ogHeadline: 'Travel guides',
  keywords: ['travel guides India', 'Himachal travel guide', 'Uttarakhand travel guide', 'Rajasthan travel guide', ...guides.map((g) => `${g.name} travel guide`)],
});

const listJsonLd = [
  {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Ghumakkars travel guides',
    url: absoluteUrl('/destinations'),
    numberOfItems: guides.length,
    itemListElement: guides.map((g, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      url: absoluteUrl(`/destinations/${g.slug}`),
      name: `${g.name} travel guide`,
    })),
  },
  breadcrumbJsonLd([{ name: 'Travel guides', path: '/destinations' }]),
];

export default function TravelGuidesPage() {
  const credits = guides.flatMap((g) => g.photos).filter((p, i, all) => p.src in photoCredits && all.findIndex((q) => q.src === p.src) === i)
    .map((p) => ({ spot: p.spot, ...photoCredits[p.src] }));

  return (
    <div className={`${styles.page} bk-app pt-16 md:pt-20`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(listJsonLd) }} />

      <header className={`${styles.wrap} ${styles.head}`}>
        <h1>Travel guides</h1>
        <p>When to go, what to see, what to eat and how many days you need. Pick a place and start planning.</p>
      </header>

      <div className={styles.wrap}>
        <Cards guides={guides} />
      </div>

      <div className={`${styles.wrap} ${styles.end}`}>
        <p>Found your place? See when we go.</p>
        <Link href="/trips" className={styles.trips}>See upcoming trips</Link>
      </div>

      {credits.length > 0 && (
        <details className={`${styles.wrap} ${styles.credits}`}>
          <summary>Photo credits</summary>
          <p>
            Photos via Wikimedia Commons:{' '}
            {credits.map((c, i) => (
              <span key={c.source}>
                {i > 0 && ' · '}
                {c.spot} by <a href={c.source} target="_blank" rel="noopener noreferrer">{c.author}</a> ({c.license})
              </span>
            ))}
          </p>
        </details>
      )}
    </div>
  );
}
