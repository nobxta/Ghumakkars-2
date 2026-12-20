'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MosaicReveal } from './MosaicReveal';

const panels = [
  '.card', '.an-card > div:last-child', '[data-mosaic-card]',
  ':is(div,section,article,button):is(.rounded-xl,.rounded-2xl,.rounded-3xl):is(.border,.bg-white,.shadow-sm)',
].join(',');

// Mount with the loaded page. Keep the original grid, sticky positions and
// scroll containers intact by rendering into the visible panels themselves.
export function AdminPageReveal() {
  const marker = useRef<HTMLSpanElement>(null);
  const [targets, setTargets] = useState<HTMLElement[]>([]);

  useLayoutEffect(() => {
    const root = marker.current?.parentElement;
    if (!root || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const selected: HTMLElement[] = [];
    for (const card of root.querySelectorAll<HTMLElement>(panels)) {
      if (card.closest('[role="dialog"], [role="tablist"], [aria-busy="true"]')) continue;
      if (card.closest('header, nav, .an-kpi, .sticky, [data-static], .an-toolbar') ||
          card.querySelector('h1, h2, h3, thead, nav, [role="tablist"], input, select, textarea, [data-static]')) continue;
      if (selected.some(parent => parent.contains(card))) continue;
      const rect = card.getBoundingClientRect();
      if (rect.height < 64 || rect.width < 110 || rect.bottom <= 0 || rect.top >= innerHeight) continue;
      selected.push(card);
      if (selected.length === 16) break;
    }
    if (!selected.length) return;
    setTargets(selected);
    const cleanup = window.setTimeout(() => setTargets([]), 700);
    return () => window.clearTimeout(cleanup);
  }, []);

  return (
    <>
      <span hidden ref={marker} />
      {targets.map((target, i) => createPortal(<MosaicReveal />, target, String(i)))}
    </>
  );
}
