// Metadata for trip pages lives in page.tsx (generateMetadata), which shares
// one cached DB read with the page render and keeps the route ISR-friendly.
export default function TripLayout({ children }: { children: React.ReactNode }) {
  return children;
}
