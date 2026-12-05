import type { Viewport } from 'next';

// The checkout runs as a full-screen, app-style flow. viewport-fit=cover lets
// the app bar and bottom action bar use the safe-area insets (notch / home
// indicator) when the site is installed as a PWA or opened on a notched phone.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: '#ffffff',
};

export default function BookLayout({ children }: { children: React.ReactNode }) {
  return children;
}
