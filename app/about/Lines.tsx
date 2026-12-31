'use client';

import { useEffect, useRef } from 'react';
import styles from './about.module.css';

/**
 * Ruled lines that rise into a mountain range. The mouse lifts them, and scrolling lets them settle
 * back into plain ruled paper (or, with `rise`, does the opposite: they grow as you arrive).
 * It draws only while something is changing, so a still page costs nothing.
 */
type Peak = [x: number, depth: number, width: number, height: number];

const noise = (x: number, z: number) =>
  Math.sin(x * 31 + z * 9) * 0.5 + Math.sin(x * 67 - z * 21) * 0.3 + Math.sin(x * 143 + z * 37) * 0.2;

export default function Lines({ peaks, from, to, paper, rise = false }: { peaks: Peak[]; from: string; to: string; paper: string; rise?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current, ctx = canvas?.getContext('2d'), stage = canvas?.parentElement;
    if (!canvas || !ctx || !stage) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mix = (f: number) => {
      const a = from.split(' ').map(Number), b = to.split(' ').map(Number);
      return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * f)).join(' ')})`;
    };

    let w = 0, h = 0, rows = 0, cols = 0, field: Float32Array[] = [], colours: string[] = [];
    const STEP = 9;
    const measure = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 768 ? 2 : 1.5);
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      rows = w < 768 ? 22 : 30;
      cols = Math.ceil(w / STEP) + 2;
      colours = Array.from({ length: rows }, (_, i) => mix(i / (rows - 1)));
      const wide = Math.max(w, 820); // a phone shows part of the range, not a squeezed copy of it
      field = Array.from({ length: rows }, (_, r) => {
        const z = r / (rows - 1), line = new Float32Array(cols);
        for (let c = 0; c < cols; c++) {
          const x = (c * STEP) / w;
          let up = 0;
          for (const [px, pz, pw, ph] of peaks) {
            const d = Math.hypot(((x - px) * w) / (pw * wide), (z - pz) / 0.34);
            if (d < 1) up = Math.max(up, ph * (1 - d) ** 1.25);
          }
          line[c] = up * (1 + noise(x, z) * 0.2) + noise(x * 0.6, z) * 0.006;
        }
        return line;
      });
    };

    let grow = still ? 1 : 0, lift = 0, lifting = 0, mx = 0, my = 0, tx = 0, ty = 0;
    let frame = 0, last = 0, seen = false;

    /** How far this drawing has scrolled: 1 is full mountains, 0 is flat lines. */
    const height = () => {
      if (still) return 1;
      const box = canvas.getBoundingClientRect(), vh = window.innerHeight;
      const t = rise ? (vh - box.top) / (box.height * 1.05) : 1 - (vh - box.bottom) / (vh * 0.85);
      const k = Math.min(1, Math.max(0, t));
      return k * k * (3 - 2 * k);
    };

    const draw = () => {
      const tall = height() * (1 - (1 - grow) ** 3);
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = paper;
      ctx.lineJoin = 'round';
      for (let r = 0; r < rows; r++) {
        const f = r / (rows - 1), base = h * (0.62 + 0.38 * f ** 1.2), near = Math.exp(-(((base - my) / (h * 0.2)) ** 2));
        const line = new Path2D(), paperUnder = new Path2D();
        for (let c = 0; c < cols; c++) {
          const x = c * STEP, dx = (x - mx) / Math.max(90, w * 0.075);
          const pull = lift > 0.004 ? lift * near * Math.exp(-dx * dx) * h * 0.2 : 0;
          const y = base - field[r][c] * h * tall - pull;
          if (c) line.lineTo(x, y); else line.moveTo(-2, y);
        }
        // The paper under a line hides the lines behind it. None of those reach below this line's foot,
        // so only that much is painted; the first one also covers the foot of the photo.
        const foot = r ? base + 1 : h;
        paperUnder.addPath(line);
        paperUnder.lineTo(w + 9, foot); paperUnder.lineTo(-9, foot); paperUnder.closePath();
        ctx.fill(paperUnder);
        ctx.lineWidth = 1 + f * 1.5;
        ctx.strokeStyle = colours[r];
        ctx.stroke(line);
      }
    };

    const tick = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000 || 0.016);
      last = t;
      grow = Math.min(1, grow + dt / 1.1);
      const k = 1 - Math.exp(-dt * 9);
      mx += (tx - mx) * k; my += (ty - my) * k; lift += (lifting - lift) * (1 - Math.exp(-dt * 5));
      draw();
      const busy = grow < 1 || Math.abs(lifting - lift) > 0.004 || (lifting > 0 && Math.hypot(tx - mx, ty - my) > 0.4);
      frame = busy && seen ? requestAnimationFrame(tick) : 0;
    };
    const wake = () => {
      if (frame || !seen) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };

    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const box = canvas.getBoundingClientRect();
      tx = e.clientX - box.left; ty = e.clientY - box.top;
      if (lift < 0.02) { mx = tx; my = ty; }
      lifting = 1;
      wake();
    };
    const leave = () => { lifting = 0; wake(); };

    measure(); draw();
    const size = new ResizeObserver(() => { if (canvas.clientWidth !== w || canvas.clientHeight !== h) { measure(); draw(); } });
    size.observe(canvas);
    const view = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { if (still) draw(); else wake(); } });
    view.observe(canvas);
    if (!still) {
      stage.addEventListener('pointermove', move);
      stage.addEventListener('pointerleave', leave);
      window.addEventListener('scroll', wake, { passive: true });
    }
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect(); view.disconnect();
      stage.removeEventListener('pointermove', move);
      stage.removeEventListener('pointerleave', leave);
      window.removeEventListener('scroll', wake);
    };
    // The drawing is set once by the page and never changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <canvas ref={ref} className={styles.lines} aria-hidden="true" />;
}
