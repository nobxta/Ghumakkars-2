import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Ghumakkars for sellers', template: '%s | Ghumakkars for sellers' },
  robots: { index: false, follow: false },
};

// Sellers must always see today's prices and seats, never a saved copy.
export const dynamic = 'force-dynamic';

export default function B2BLayout({ children }: { children: React.ReactNode }) {
  return children;
}
