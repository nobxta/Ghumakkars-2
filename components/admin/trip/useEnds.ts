import { useCallback, useEffect, useRef, useState } from 'react';

/** A row that slides sideways: is it at its start, and at its end? A mouse can pull it, as a finger does. */
export function useEnds<T extends HTMLElement>(changes: unknown) {
  const row = useRef<T>(null);
  const [ends, setEnds] = useState({ start: true, end: true });
  const measure = useCallback(() => {
    const box = row.current;
    if (!box) return;
    const start = box.scrollLeft < 8, end = box.scrollLeft > box.scrollWidth - box.clientWidth - 8;
    setEnds((now) => (now.start === start && now.end === end ? now : { start, end }));
  }, []);
  useEffect(() => {
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure, changes]);

  useEffect(() => {
    const box = row.current;
    if (!box) return;
    let from: { x: number; left: number } | undefined;
    let pulled = false;
    const down = (e: PointerEvent) => {
      pulled = false;
      if (e.pointerType === 'mouse' && e.button === 0 && box.scrollWidth > box.clientWidth) from = { x: e.clientX, left: box.scrollLeft };
    };
    const move = (e: PointerEvent) => {
      if (!from) return;
      if (!e.buttons) { from = undefined; return; }
      if (Math.abs(e.clientX - from.x) > 4) pulled = true;
      if (pulled) box.scrollLeft = from.left + from.x - e.clientX;
    };
    const up = () => { from = undefined; };
    // Letting go after a pull is not a choice.
    const click = (e: MouseEvent) => { if (pulled) { pulled = false; e.preventDefault(); e.stopPropagation(); } };
    box.addEventListener('pointerdown', down);
    box.addEventListener('click', click, true);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      box.removeEventListener('pointerdown', down);
      box.removeEventListener('click', click, true);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  }, [changes]);
  return { row, ends, measure };
}
