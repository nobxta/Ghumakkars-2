'use client';

import { useEffect, useState } from 'react';

/**
 * Shows its children once React has started in the browser.
 *
 * Use it around forms on public pages. Password managers and autofill extensions
 * add their own elements next to inputs, sometimes before React starts. React then
 * finds HTML it didn't make, throws a hydration error and redraws the whole page.
 *
 * `className` should reserve the height of the children so nothing moves.
 */
export default function AfterHydration({ children, className }: { children: React.ReactNode; className: string }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return ready ? <>{children}</> : <div className={className} aria-hidden="true" />;
}
