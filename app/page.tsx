import type { Metadata } from 'next';
import { jsonLdString, pageMetadata } from '@/lib/seo';
import Hero from '@/components/Hero';
import Trips from '@/components/Trips';
import Features from '@/components/Features';
import FAQ from '@/components/FAQ';
import Stats from '@/components/Stats';
import Testimonials from '@/components/Testimonials';
import About from '@/components/About';
import Newsletter from '@/components/Newsletter';
import CTA from '@/components/CTA';
import { HOME_FAQS } from '@/lib/home-faqs';
import WinterSeason from '@/components/winter/WinterSeason'; // WINTER: remove after the season
import { isWinter } from '@/components/winter/season'; // WINTER: remove after the season

export const revalidate = 3600; // WINTER: rebuilds the page hourly so the winter design ends on time

export const metadata: Metadata = pageMetadata({
  title: 'Ghumakkars — Budget Group Trips Across India | From ₹2,999',
  absoluteTitle: true,
  description:
    'Group trips to Manali, Goa, Rishikesh, Kashmir and 50+ places across India. Small groups, honest prices, stays, travel and plans sorted — just show up.',
  path: '/',
  ogHeadline: 'Group trips across India, done right',
});

export default function Home() {
  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: HOME_FAQS.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: { '@type': 'Answer', text: faq.answer },
    })),
  };

  return (
    <div className="pt-16 [&_:is(h1,h2)]:[text-wrap:balance] [&_.text-center_p]:[text-wrap:balance]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(faqJsonLd) }} />
      <WinterSeason on={isWinter()}>{/* WINTER: remove after the season */}
      <Hero />
      <Stats />
      <Trips />
      <Features />
      <FAQ />
      <Testimonials />
      <About />
      <Newsletter />
      <CTA />
      </WinterSeason>{/* WINTER: remove after the season */}
    </div>
  );
}
