import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import Navbar from "@/components/Navbar";
import ScrollToTop from "@/components/ScrollToTop";
import ConditionalFooter from "@/components/ConditionalFooter";
import ProfileCompletionGuard from "@/components/auth/ProfileCompletionGuard";
import { getSiteUrl } from "@/lib/site-url";
import { CONTACT } from "@/lib/contact";
import { DEFAULT_DESCRIPTION, ORG_ID, SITE_NAME, WEBSITE_ID, jsonLdString, ogImageUrl } from "@/lib/seo";

// Fonts live in app/fonts (Latin, variable weight) so builds never depend on Google Fonts being reachable.
const inter = localFont({
  src: "./fonts/inter-latin.woff2",
  weight: "100 900",
  display: "swap",
});
const playfair = localFont({
  src: [
    { path: "./fonts/playfair-latin.woff2", weight: "400 900", style: "normal" },
    { path: "./fonts/playfair-italic-latin.woff2", weight: "400 900", style: "italic" },
  ],
  variable: "--font-playfair",
  display: "swap",
});

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  applicationName: SITE_NAME,
  title: {
    default: "Ghumakkars — Budget Group Trips Across India",
    template: "%s | Ghumakkars",
  },
  description: DEFAULT_DESCRIPTION,
  keywords: [
    "group trips India",
    "budget travel India",
    "group tour packages India",
    "Manali group trip",
    "Goa group trip",
    "Rishikesh trip",
    "Kashmir budget tour",
    "weekend trips from Delhi",
    "backpacking India",
    "travel with strangers India",
    "Ghumakkars",
  ],
  authors: [{ name: SITE_NAME, url: siteUrl }],
  creator: SITE_NAME,
  publisher: SITE_NAME,
  formatDetection: { telephone: true, email: true, address: false },
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: siteUrl,
    siteName: SITE_NAME,
    title: "Ghumakkars — Budget Group Trips Across India",
    description: DEFAULT_DESCRIPTION,
    images: [{ url: ogImageUrl(), width: 1200, height: 630, alt: "Ghumakkars — group trips across India" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Ghumakkars — Budget Group Trips Across India",
    description: DEFAULT_DESCRIPTION,
    images: [ogImageUrl()],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  // No site-wide canonical: each public page sets its own via pageMetadata(),
  // so pages that forget one never get canonicalised to the home page.
  category: "travel",
  // Search Console / Bing ownership tags — set the env vars to turn them on.
  verification: {
    ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
      ? { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION }
      : {}),
    ...(process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION
      ? { other: { "msvalidate.01": process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION } }
      : {}),
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#7c3aed",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // One site-wide graph: the business (with contact details Google shows in
  // the knowledge panel) and the website it publishes. Page-level schema
  // (trips, FAQs, breadcrumbs) points back at these via @id.
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "TravelAgency",
        "@id": ORG_ID,
        name: SITE_NAME,
        alternateName: "Ghumakkars India",
        url: siteUrl,
        logo: { "@type": "ImageObject", url: `${siteUrl}/icon-512.png`, width: 512, height: 512 },
        image: `${siteUrl}/icon-512.png`,
        description:
          "Curated budget-friendly group trips across India. Real adventures, honest prices, unforgettable experiences.",
        email: CONTACT.supportEmail,
        telephone: `+${CONTACT.phoneDigits}`,
        address: {
          "@type": "PostalAddress",
          addressLocality: "Mathura",
          addressRegion: "Uttar Pradesh",
          addressCountry: "IN",
        },
        contactPoint: [
          {
            "@type": "ContactPoint",
            telephone: `+${CONTACT.phoneDigits}`,
            email: CONTACT.supportEmail,
            contactType: "customer support",
            areaServed: "IN",
            availableLanguage: ["en", "hi"],
          },
          {
            "@type": "ContactPoint",
            email: CONTACT.bookingsEmail,
            contactType: "reservations",
            areaServed: "IN",
            availableLanguage: ["en", "hi"],
          },
        ],
        sameAs: [CONTACT.instagram],
        priceRange: "₹₹",
        currenciesAccepted: "INR",
        paymentAccepted: "UPI, Credit Card, Debit Card, Net Banking",
        areaServed: { "@type": "Country", name: "India" },
      },
      {
        "@type": "WebSite",
        "@id": WEBSITE_ID,
        url: siteUrl,
        name: SITE_NAME,
        inLanguage: "en-IN",
        publisher: { "@id": ORG_ID },
      },
    ],
  };

  return (
    <html lang="en" className="scroll-smooth">
      <head>
        <link rel="icon" href="/logo.svg" type="image/svg+xml" />
        <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png" />
        <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16.png" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="manifest" href="/manifest.json" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }}
        />
      </head>
      <body className={`${inter.className} ${playfair.variable} antialiased`}>
        <Navbar />
        <main className="min-h-screen pb-16 md:pb-0">{children}</main>
        <ConditionalFooter />
        <ScrollToTop />
        <ProfileCompletionGuard />
      </body>
    </html>
  );
}
