'use client';

import { useEffect, useId, useState } from 'react';
import styles from './Mosaic.module.css';

export function MosaicReveal() {
  const id = useId();
  const [finished, setFinished] = useState(false);
  const [delays] = useState(() => {
    // Seed jitter by card so rerenders and hydration keep the same pattern.
    let seed = Array.from(id).reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 1);
    const distances = Array.from({ length: 48 }, (_, i) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return Math.hypot(i % 8 - 3.5, Math.floor(i / 8) - 2.5) + seed / 2 ** 32 * .32;
    });
    const min = Math.min(...distances);
    const span = Math.max(...distances) - min;
    // The last tile begins at 260ms and finishes at 600ms.
    return distances.map(d => Math.round(260 * (d - min) / span));
  });

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setFinished(true);
  }, []);

  if (finished) return null;
  return (
    <div aria-hidden="true" className={styles.mosaic}>
      {delays.map((delay, i) => (
        <span key={i} style={{ animationDelay: delay + 'ms' }}
          onAnimationEnd={delay === 260 ? () => setFinished(true) : undefined} />
      ))}
    </div>
  );
}
