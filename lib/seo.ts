import type { Metadata } from 'next';
import { getSiteUrl } from '@/lib/site-url';
import { CONTACT } from '@/lib/contact';

/**
 * Shared SEO building blocks so every public page ships the same complete set
 * of tags: canonical URL, Open Graph, Twitter card, and a share image that
 * actually exists (/og renders one on the fly).
 *
 * Next.js replaces the whole `openGraph` / `twitter` object when a page sets
 * one, so pages must build them here instead of setting partial objects —
 * otherwise the site name, locale and image silently drop off.
 */

export const SITE_NAME = 'Ghumakkars';
export const DEFAULT_DESCRIPTION =
  'Curated budget group trips across India — Manali, Goa, Rishikesh, Kashmir and more. Small groups, honest prices, everything planned. Lock your seat with a small deposit.';

/** Absolute URL for a site path ("/trips" → "https://www.ghumakkars.in/trips"). */
export function absoluteUrl(path = '/') {
  if (/^https?:\/\//i.test(path)) return path;
  return `${getSiteUrl()}${path.startsWith('/') ? path : `/${path}`}`;
}

/** Generated 1200×630 share card with the page's own headline on it. */
export function ogImageUrl(title?: string, subtitle?: string) {
  const params = new URLSearchParams();
  if (title) params.set('title', title.slice(0, 120));
  if (subtitle) params.set('subtitle', subtitle.slice(0, 140));
  // Card design version: bump after changing the card so cached previews refresh.
  params.set('c', '3');
  return absoluteUrl(`/og?${params}`);
}

/** Search snippets get cut around 160 characters; trim on a word boundary. */
export function clampDescription(text: string, max = 160) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 20)).replace(/[,.;:—-]+$/, '')}…`;
}

type PageSeo = {
  /** Page title without the brand; the root template adds " | Ghumakkars". */
  title: string;
  description: string;
  /** Site path, e.g. "/trips/manali-escape". */
  path: string;
  /** Use the title exactly as given (no " | Ghumakkars" suffix). */
  absoluteTitle?: boolean;
  /** Real photo for previews; falls back to the generated card. */
  image?: string | null;
  imageAlt?: string;
  /** Headline printed on the generated card when there's no photo. */
  ogHeadline?: string;
  type?: 'website' | 'article';
  keywords?: string[];
  modifiedTime?: string;
  noIndex?: boolean;
};

export function pageMetadata(seo: PageSeo): Metadata {
  const description = clampDescription(seo.description);
  // Social cards (WhatsApp, X, Facebook) cut off around 125 characters on
  // phones, so they get a shorter cut than Google's ~160.
  const socialDescription = clampDescription(seo.description, 125);
  const url = absoluteUrl(seo.path);
  const fullTitle = seo.absoluteTitle ? seo.title : `${seo.title} | ${SITE_NAME}`;
  const image = seo.image
    ? absoluteUrl(seo.image)
    : ogImageUrl(seo.ogHeadline || seo.title, seo.ogHeadline ? undefined : description);
  const images = [{ url: image, width: 1200, height: 630, alt: seo.imageAlt || fullTitle }];

  return {
    title: seo.absoluteTitle ? { absolute: seo.title } : seo.title,
    description,
    ...(seo.keywords?.length ? { keywords: seo.keywords } : {}),
    alternates: { canonical: url },
    openGraph: {
      type: seo.type || 'website',
      locale: 'en_IN',
      siteName: SITE_NAME,
      url,
      title: fullTitle,
      description: socialDescription,
      images,
      ...(seo.type === 'article' && seo.modifiedTime ? { modifiedTime: seo.modifiedTime } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title: fullTitle,
      description: socialDescription,
      images: [image],
    },
    ...(seo.noIndex ? { robots: { index: false, follow: false } } : {}),
  };
}

/** For signed-in / transactional screens that must never be indexed. */
export const NO_INDEX: Metadata = {
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
};

/** schema.org BreadcrumbList from [name, path] pairs, starting at Home. */
export function breadcrumbJsonLd(items: { name: string; path: string }[]) {
  const all = [{ name: 'Home', path: '/' }, ...items];
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: all.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

/** Stable @id so every page's schema points at the same business entity. */
export const ORG_ID = `${CONTACT.siteUrl}/#organization`;
export const WEBSITE_ID = `${CONTACT.siteUrl}/#website`;

/** Serialise JSON-LD safely for a <script> tag (no "</script>" breakouts). */
export function jsonLdString(data: unknown) {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
