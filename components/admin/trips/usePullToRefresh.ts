import { useEffect, useRef, useState } from 'react';

const ENOUGH = 64;

/**
 * Pull the page down to load it again, as in an app. An installed app has no
 * reload button, and the admin turns off the browser's own pull.
 */
export function usePullToRefresh(refresh: () => Promise<unknown>) {
  const body = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const run = useRef(refresh);
  run.current = refresh;
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const page = body.current;
    if (!page) return;
    let from: { x: number; y: number } | undefined;
    let by = 0;
    let working = false;

    const move = (px: number, smooth = false) => {
      by = px;
      page.style.transition = smooth ? 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)' : '';
      page.style.transform = px ? `translateY(${px}px)` : '';
      if (ring.current) {
        ring.current.style.opacity = String(Math.min(1, px / ENOUGH));
        ring.current.style.transform = `translateY(${px / 2}px) rotate(${px * 4}deg)`;
      }
    };
    const start = (e: TouchEvent) => {
      from = !working && window.scrollY <= 0 && e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : undefined;
    };
    const drag = (e: TouchEvent) => {
      if (!from) return;
      const down = e.touches[0].clientY - from.y;
      // Sideways or upwards is ordinary scrolling.
      if (!by && (down < 8 || Math.abs(e.touches[0].clientX - from.x) > down)) {
        if (down < -4) from = undefined;
        return;
      }
      e.preventDefault();
      move(Math.min(96, Math.max(0, down - 8) * 0.5));
    };
    const end = async () => {
      if (!from || !by) return;
      from = undefined;
      if (by < ENOUGH) return move(0, true);
      working = true;
      setBusy(true);
      move(48, true);
      try { await run.current(); } finally {
        working = false;
        setBusy(false);
        move(0, true);
      }
    };
    page.addEventListener('touchstart', start, { passive: true });
    page.addEventListener('touchmove', drag, { passive: false });
    page.addEventListener('touchend', end);
    page.addEventListener('touchcancel', end);
    return () => {
      page.removeEventListener('touchstart', start);
      page.removeEventListener('touchmove', drag);
      page.removeEventListener('touchend', end);
      page.removeEventListener('touchcancel', end);
    };
  }, []);

  return { body, ring, busy };
}
