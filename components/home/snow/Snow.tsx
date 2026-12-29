'use client';

import { useEffect, useRef } from 'react';
import { useWinter } from '@/components/winter/WinterSeason';
import { clamp, onMouseFrame, readMouse, startRunner, stopRunner, watchMouse, type Runner } from '@/components/winter/physics';
import { addLedge, dropSnow, removeLedge, type Ledge } from '@/components/winter/snowWorld';
import { addPile, clearPile, isHolding, removePile, startBall, type Pile } from './balls';
import styles from './snow.module.css';

/**
 * SEASONAL: snow on the top edge of a card that you can play with. Press and drag along it to roll
 * a ball (balls.ts has the rest: throwing, stacking, snowmen), sweep the mouse through it to dust it
 * off, tap to knock some down. It grows back when left alone.
 *
 * Put <Snow /> directly inside the card. `small` is for buttons: dusting only, so they stay easy to
 * press. No balls lie around: one only appears when a visitor makes it.
 */
const STEP = 4; // px between snow columns
const ABOVE = 26, BELOW = 20, SIDE = 6; // room around the card's edge on the canvas
const CALM = 5000; // ms without being touched before it starts to grow back
const LOOSE = '#b9b3ee'; // white bits can't be seen on a white card

type Props = { small?: boolean };

export default function Snow(props: Props) {
  return useWinter() ? <Heap {...props} /> : null;
}

function Heap({ small = false }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current, card = canvas?.parentElement, ctx = canvas?.getContext('2d');
    if (!canvas || !card || !ctx) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const size = small ? 0.6 : 1, seed = Math.random() * 100;

    let width = 0, gap = STEP;
    let xs: number[] = [], edges: number[] = [], full: number[] = [], drip: number[] = [], h: number[] = [];
    let running = false, seen = false, calmAt = 0, owed = 0;

    const near = (x: number) => clamp(Math.round((x - xs[0]) / gap), 0, xs.length - 1);

    const layout = () => {
      const w = card.offsetWidth;
      if (!w || w === width) return;
      const kept = h.length ? h.reduce((sum, v, i) => sum + v / full[i], 0) / h.length : 1;
      width = pile.width = ledge.width = w;
      pile.biggest = clamp(w * 0.085, 20, 44);
      const radius = Math.min(parseFloat(getComputedStyle(card).borderTopLeftRadius) || 0, card.offsetHeight / 2);
      const inset = radius * (small ? 0.45 : 0.3), n = Math.max(4, Math.round((w - inset * 2) / STEP) + 1);
      gap = (w - inset * 2) / (n - 1);
      xs = Array.from({ length: n }, (_, i) => inset + i * gap);
      edges = xs.map((x) => { const c = Math.max(0, radius - Math.min(x, w - x)); return radius - Math.sqrt(radius * radius - c * c); });
      const taper = xs.map((x) => Math.min(1, Math.sqrt(Math.max(0, Math.min(x, w - x) - inset) / 26)));
      full = xs.map((x, i) => 0.6 + taper[i] * size * (12 + 3.4 * Math.sin(x * 0.026 + seed) + 1.6 * Math.sin(x * 0.071 + seed * 2)));
      drip = xs.map((x, i) => taper[i] * size * Math.max(1.5, 4.5 + 3.2 * Math.sin(x * 0.09 + seed) + 1.8 * Math.sin(x * 0.21 + seed * 3)));
      h = full.map((f) => f * kept);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round((w + SIDE * 2) * dpr);
      canvas.height = Math.round((ABOVE + BELOW) * dpr);
      canvas.style.cssText = `position:absolute;max-width:none;margin:0;pointer-events:none;z-index:4;width:${w + SIDE * 2}px;height:${ABOVE + BELOW}px;left:${-SIDE - card.clientLeft}px;top:${-ABOVE - card.clientTop}px`;
      ctx.setTransform(dpr, 0, 0, dpr, SIDE * dpr, ABOVE * dpr);
      const fill = ctx.createLinearGradient(0, -14 * size, 0, 11 * size);
      fill.addColorStop(0, '#fff');
      fill.addColorStop(0.45, '#f6f4ff');
      fill.addColorStop(1, '#cbc5f6');
      ctx.fillStyle = fill;
      ctx.strokeStyle = small ? 'rgba(150,140,225,.22)' : 'rgba(150,140,225,.45)';
      ctx.lineJoin = 'round';
      draw();
    };

    const draw = () => {
      ctx.clearRect(-SIDE, -ABOVE, width + SIDE * 2, ABOVE + BELOW);
      const last = xs.length;
      const up = (i: number) => edges[i] - h[i];
      const down = (i: number) => edges[i] + drip[i] * Math.min(1, h[i] / full[i]);
      // One unbroken stretch at a time: where it has been cleared, there is a real gap.
      for (let a = 0; a < last; a++) {
        if (h[a] <= 0.7) continue;
        let b = a;
        while (b + 1 < last && h[b + 1] > 0.7) b++;
        if (b > a) {
          ctx.beginPath();
          ctx.moveTo(xs[a], edges[a]);
          ctx.lineTo(xs[a], up(a));
          for (let i = a + 1; i < b; i++) ctx.quadraticCurveTo(xs[i], up(i), (xs[i] + xs[i + 1]) / 2, (up(i) + up(i + 1)) / 2);
          ctx.lineTo(xs[b], up(b));
          ctx.lineTo(xs[b], down(b));
          for (let i = b - 1; i > a; i--) ctx.quadraticCurveTo(xs[i], down(i), (xs[i] + xs[i - 1]) / 2, (down(i) + down(i - 1)) / 2);
          ctx.lineTo(xs[a], down(a));
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        a = b;
      }
    };

    const touched = () => {
      calmAt = performance.now() + CALM;
      wake();
    };
    /** Lets snow go from column i as loose bits. */
    const shed = (box: DOMRect, i: number, amount: number, vx: number, vy: number) => {
      owed += amount;
      const zoom = box.width / width;
      while (owed > 0) {
        const piece = (16 + Math.random() ** 3 * 150) * (small ? 0.4 : 1);
        if (owed < piece) break;
        const flew = dropSnow({
          x: box.left + window.scrollX + (xs[i] + (Math.random() - 0.5) * 12) * zoom,
          y: box.top + window.scrollY + (edges[i] - h[i] * Math.random() - 2) * zoom,
          vx: vx * (0.6 + Math.random() * 0.7) + (Math.random() - 0.5) * 70,
          vy: vy * (0.6 + Math.random() * 0.7),
          amount: piece, colour: small ? undefined : LOOSE, from: vy >= 0 ? ledge : undefined,
        });
        if (!flew) { owed = 0; break; }
        owed -= piece;
      }
    };
    const heap = (x: number, amount: number, spread = 4) => {
      const m = near(x);
      let shares = 0;
      for (let d = -spread; d <= spread; d++) if (xs[m + d] !== undefined) shares += spread + 1 - Math.abs(d);
      for (let d = -spread; d <= spread; d++) if (xs[m + d] !== undefined) h[m + d] = Math.min(full[m + d] + 9 * size, h[m + d] + (amount / gap) * ((spread + 1 - Math.abs(d)) / shares));
    };

    const pile: Pile = {
      card, width: 0, biggest: 30,
      edge: (x) => edges[near(x)] ?? 0,
      depth: (x) => h[near(x)] ?? 0,
      take: (x, reach) => {
        let got = 0;
        for (let i = near(x - reach); i <= near(x + reach); i++) {
          const left = Math.min(h[i], Math.max(0, 5 * size * Math.sin(xs[i] * 0.083 + seed) * Math.sin(xs[i] * 0.21 + seed * 2))); // a few patches stay behind
          got += (h[i] - left) * gap;
          h[i] = left;
        }
        if (got) touched();
        return got;
      },
      add: (x, amount) => { heap(x, amount, 9); touched(); },
    };
    const ledge: Ledge = { card, width: 0, surface: (x) => pile.edge(x) - pile.depth(x), add: (x, amount) => { heap(x, amount); touched(); } };

    const runner: Runner = {
      tick: (dt) => {
        const n = h.length;
        // Steep sides slump, and loose snow settles.
        for (let pass = 0; pass < 2; pass++) {
          for (let i = 0; i < n - 1; i++) {
            const slope = h[i] - h[i + 1] - (edges[i] - edges[i + 1]), over = Math.abs(slope) - gap * 0.9;
            if (over <= 0) continue;
            const from = slope > 0 ? i : i + 1, to = slope > 0 ? i + 1 : i, moved = Math.min(h[from], over * Math.min(0.45, dt * 9));
            h[from] -= moved;
            h[to] += moved;
          }
        }
        let growing = false;
        const calm = performance.now() > calmAt;
        for (let i = 0; i < n; i++) {
          const short = full[i] - h[i];
          if (calm && short > 0.15) { growing = true; h[i] += Math.min(short, (0.5 + short * 0.4) * dt * (0.4 + Math.random() * 1.2)); }
        }
        draw();
        if (!seen || (calm && !growing)) { running = false; stopRunner(runner); }
      },
    };
    const wake = () => {
      if (running || !seen || !width) return;
      running = true;
      startRunner(runner);
    };

    /** A quick sweep of the mouse dusts it off. Moving slowly doesn't, so you can reach for it. */
    const dust = () => {
      if (isHolding() || !width) return;
      const m = readMouse(), speed = Math.hypot(m.vx, m.vy);
      if (speed < (small ? 200 : 520)) return;
      const box = card.getBoundingClientRect(), x = (m.x - box.left) / (box.width / width), y = m.y - box.top;
      if (x < -10 || x > width + 10 || y < -24 * size - 6 || y > 9) return;
      const reach = 15 * size + Math.abs(m.vx) * 0.008;
      let hit = false;
      for (let i = near(x - reach); i <= near(x + reach); i++) {
        const lost = h[i] * 0.55;
        if (lost < 0.3) continue;
        hit = true;
        h[i] -= lost;
        shed(box, i, lost * gap, clamp(m.vx * 0.4, -620, 620), -110 - speed * 0.1);
      }
      if (hit) touched();
    };
    /** A tap knocks some down the front. */
    const knock = (at: number, much: number) => {
      const box = card.getBoundingClientRect();
      for (let i = 0; i < h.length; i++) {
        const lost = h[i] * much * Math.exp(-(((xs[i] - at) / Math.max(40, width * 0.13)) ** 2));
        h[i] -= lost;
        shed(box, i, lost * gap, 0, 40);
      }
      touched();
    };
    const onTap = (e: MouseEvent) => {
      if (small && (e as PointerEvent).pointerType === 'touch') knock(e.clientX - card.getBoundingClientRect().left, 0.7);
    };

    // The strip you press to start a ball. Up and down still scrolls the page on a phone.
    let strip: HTMLSpanElement | null = null;
    if (!small) {
      strip = document.createElement('span');
      strip.className = styles.strip;
      strip.setAttribute('aria-hidden', 'true');
      strip.addEventListener('pointerdown', (e) => {
        if (e.button) return;
        e.stopPropagation(); // the slider must not swipe
        if (e.pointerType === 'mouse') e.preventDefault();
        startBall(e, pile);
      });
      strip.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });
      card.append(strip);
      card.addEventListener('dragstart', noDrag);
    }

    let stopDust: (() => void) | null = null;
    const stopMouse = watchMouse();
    const show = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      stopDust?.();
      stopDust = null;
      removePile(pile);
      removeLedge(ledge);
      if (!seen) return;
      layout();
      if (!width) return;
      if (!small) addPile(pile);
      if (!still) {
        addLedge(ledge);
        stopDust = onMouseFrame(dust);
      }
      wake();
    }, { rootMargin: '60px 0px' });
    const resize = new ResizeObserver(() => { if (width) { layout(); wake(); } });
    show.observe(card);
    resize.observe(card);
    if (!still) card.addEventListener('click', onTap);

    return () => {
      stopRunner(runner);
      stopDust?.();
      stopMouse();
      removeLedge(ledge);
      clearPile(pile);
      strip?.remove();
      show.disconnect();
      resize.disconnect();
      card.removeEventListener('click', onTap);
      card.removeEventListener('dragstart', noDrag);
    };
  }, [small]);

  return <canvas ref={ref} width={1} height={1} aria-hidden="true" style={{ position: 'absolute', top: 0, left: 0, pointerEvents: 'none' }} />;
}

/** Links and photos would otherwise be picked up by the browser. */
const noDrag = (e: Event) => { if (isHolding()) e.preventDefault(); };
