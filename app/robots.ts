import type { MetadataRoute } from 'next';
import { getSiteUrl } from '@/lib/site-url';

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();

  // Private and transactional screens. They also carry a noindex meta tag;
  // blocking the crawl here just saves crawl budget for the public pages.
  const privatePaths = [
    '/admin/',
    '/api/',
    '/auth/',
    '/b2b',
    '/profile',
    '/bookings',
    '/wallet',
    '/referral',
    '/booking-success/',
    '/verify/',
    '/unsubscribe',
    '/trips/*/book',
  ];

  return {
    rules: [{ userAgent: '*', allow: ['/', '/og'], disallow: privatePaths }],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
