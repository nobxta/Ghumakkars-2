import type { Viewport } from 'next';

// The booking status screen runs full-screen like an app. viewport-fit=cover
// lets its top bar and bottom action bar use the safe-area insets (notch /
// home indicator) on notched phones and when installed as a PWA.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
};

export default function BookingSuccessLayout({ children }: { children: React.ReactNode }) {
  return children;
}
