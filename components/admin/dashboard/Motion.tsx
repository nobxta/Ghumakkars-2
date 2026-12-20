'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = (t: number) => t * t * (3 - 2 * t);

export function RollingFigure({ amount, pending, format }: {
  amount: number; pending: boolean; format: (n: number) => string;
}) {
  const current = useRef(amount);
  const [display, setDisplay] = useState(amount);
  useEffect(() => {
    const draw = (n: number) => {
      current.current = n;
      setDisplay(Math.round(n));
    };
    if (reduced() || current.current === amount) {
      draw(amount);
      return;
    }
    let frame: number;
    const start = performance.now();
    const from = current.current;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, now - start) / 380);
      draw(from + (amount - from) * ease(t));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [amount, pending]);

  return (
    <>
      <span className="sr-only">{pending ? 'Updating' : format(amount)}</span>
      <span aria-hidden className="tabular-nums">
        {format(display)}
        {pending && <span className="ml-1 align-middle text-xs tracking-normal text-violet-500">•••</span>}
      </span>
    </>
  );
}

type Point = { x: number; y: number };

// Include the vertices of both curves so even narrow peaks land exactly.
function sample(points: Point[], x: number, cursor: { i: number }) {
  while (cursor.i < points.length - 2 && points[cursor.i + 1].x < x) cursor.i++;
  const a = points[cursor.i], b = points[cursor.i + 1];
  return a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x);
}

export function useCurvePath(heights: number[], width: number, baseline: number) {
  const key = heights.join(',');
  const last = useRef<Point[]>([]);
  const [transition, setTransition] = useState<string | null>(null);
  const path = (points: Point[]) => points.map(({x, y}, i) =>
    (i ? 'L' : 'M') + x.toFixed(3) + ',' + y.toFixed(2)).join(' ');
  const points = (values: number[]) => {
    const ys = values.length > 1 ? values : [baseline, baseline];
    return ys.map((y, i) => ({ x: width * i / (ys.length - 1), y }));
  };
  useLayoutEffect(() => {
    const next = points(key ? key.split(',').map(Number) : []);
    const old = last.current;
    // A hidden or newly mounted chart can report zero width before ResizeObserver runs.
    if (width <= 0 || old.length < 2 || old[old.length - 1].x !== width || reduced()) {
      last.current = next;
      setTransition(null);
      return;
    }
    const xs = Array.from(new Set([...old, ...next].map(p => p.x))).sort((a, b) => a - b);
    const a = { i: 0 }, b = { i: 0 };
    const pairs = xs.map(x => ({ x, from: sample(old, x, a), to: sample(next, x, b) }));
    const start = performance.now();
    let frame: number;
    const tick = (now: number) => {
      const t = ease(Math.min(1, Math.max(0, now - start) / 420));
      if (t === 1) {
        last.current = next;
        setTransition(null);
        return;
      }
      last.current = pairs.map(({x, from, to}) => ({ x, y: from + (to - from) * t }));
      setTransition(path(last.current));
      frame = requestAnimationFrame(tick);
    };
    tick(start);
    return () => cancelAnimationFrame(frame);
    // key captures the numeric series without restarting on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, width, baseline]);
  return { d: transition ?? path(points(heights)), moving: transition !== null };
}
