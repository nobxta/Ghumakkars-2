import type { MetadataRoute } from 'next';
import { createAdminClient } from '@/lib/supabase/admin';
import { getSiteUrl } from '@/lib/site-url';
import { destinationsData } from '@/lib/destinations';
import { LEGAL_LAST_UPDATED_ISO } from '@/components/LegalPolicyPage';

// Rebuild hourly so new trips reach search engines quickly without hitting
// the database on every crawler request.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const now = new Date();
  const legalUpdated = new Date(LEGAL_LAST_UPDATED_ISO);

  // Only indexable pages belong here — sign-in/sign-up are noindex.
  const staticPages: MetadataRoute.Sitemap = [
    { url: siteUrl, lastModified: now, changeFrequency: 'daily', priority: 1.0 },
    { url: `${siteUrl}/trips`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${siteUrl}/destinations`, lastModified: new Date('2026-12-30'), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${siteUrl}/about`, lastModified: new Date('2026-10-01'), changeFrequency: 'monthly', priority: 0.6 },
    { url: `${siteUrl}/contact`, lastModified: new Date('2026-10-01'), changeFrequency: 'monthly', priority: 0.6 },
    { url: `${siteUrl}/privacy-policy`, lastModified: legalUpdated, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${siteUrl}/terms`, lastModified: legalUpdated, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${siteUrl}/refund-policy`, lastModified: legalUpdated, changeFrequency: 'yearly', priority: 0.3 },
  ];

  const destinationPages: MetadataRoute.Sitemap = Object.values(destinationsData).map((dest) => ({
    url: `${siteUrl}/destinations/${dest.slug}`,
    lastModified: new Date('2026-10-11'),
    changeFrequency: 'monthly',
    priority: 0.7,
  }));

  try {
    const supabase = createAdminClient();
    const { data: trips } = await supabase
      .from('trips')
      .select('id, slug, updated_at, status, is_active')
      .or('is_active.eq.true,status.in.(completed,cancelled,postponed)');

    const tripPages: MetadataRoute.Sitemap = (trips || []).map((trip) => ({
      url: `${siteUrl}/trips/${trip.slug || trip.id}`,
      lastModified: trip.updated_at ? new Date(trip.updated_at) : now,
      changeFrequency: trip.is_active ? 'daily' : 'monthly',
      priority: trip.is_active ? 0.8 : 0.4,
    }));

    return [...staticPages, ...destinationPages, ...tripPages];
  } catch {
    return [...staticPages, ...destinationPages];
  }
}
