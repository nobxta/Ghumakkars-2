import { useLayoutEffect, useRef, type RefObject } from 'react';

/** In a row of choices, the colour behind the chosen one slides over from the last one. */
export function useGlide(row: RefObject<HTMLElement>, choice: string) {
  const last = useRef<{ left: number; width: number }>();
  useLayoutEffect(() => {
    const box = row.current;
    const on = box?.querySelector<HTMLElement>('[aria-pressed="true"], input:checked + span');
    if (!box || !on) { last.current = undefined; return; }
    const at = on.getBoundingClientRect();
    const from = last.current;
    last.current = { left: at.left - box.getBoundingClientRect().left + box.scrollLeft, width: at.width };
    if (!from || !at.width || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    on.animate(
      [{ transform: `translateX(${from.left - last.current.left}px) scaleX(${from.width / at.width})` }, { transform: 'none' }],
      { duration: 280, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', pseudoElement: '::before' },
    );
  }, [row, choice]);
}
