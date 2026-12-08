import type { Metadata, Viewport } from 'next';
import { NO_INDEX } from '@/lib/seo';

// Signed-in / transactional screen: keep it out of search results.
export const metadata: Metadata = NO_INDEX;

// App-style screen: viewport-fit=cover lets the app bar and the bottom tab bar
// use the safe-area insets (notch / home indicator) on phones and installed PWAs.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: '#F6F5FB',
};

export default function BookingsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
