'use client';

import { useEffect, useRef } from 'react';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { prefersStill } from './useWorld';
import styles from './home.module.css';

/**
 * The one scroll animation of the page. Every section is the next mountain range: it rises over the
 * one before it, which falls back more slowly, while its far ridges climb out from behind the near one.
 * Everything that moves on scroll runs off the same smoothed position, so the page moves as one.
 *
 * A mouse wheel moves the page in jumps, so Lenis turns those into one glide. Fingers
 * keep the phone's own scrolling.
 *
 * It reads these from the page:
 *   data-range          a section; its content is in data-back, its ridges (if any) in data-ridge
 *   data-in="up | wipe" comes in as it scrolls into view (data-late: that many pixels later)
 *   data-drift          a photo that moves slightly inside its frame
 *   data-steps          data-at counts how many of its data-step children have been reached
 *   data-away           the hero's text, which lifts away
 * Without JavaScript, or for visitors who prefer less motion, all of it is simply in place.
 */
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/** Distance from the top of the document, ignoring any transform on the way. */
function topOf(el: HTMLElement) {
  let y = 0;
  for (let e: HTMLElement | null = el; e; e = e.offsetParent as HTMLElement | null) y += e.offsetTop;
  return y;
}

export default function Scroll() {
  const line = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = line.current?.parentElement;
    if (!root) return;
    const still = prefersStill();
    const all = (q: string) => [...document.querySelectorAll<HTMLElement>(q)];
    const away = document.querySelector<HTMLElement>('[data-away]');

    let ins: { el: HTMLElement; top: number; now: number }[] = [];
    let drifts: { el: HTMLElement; mid: number; h: number }[] = [];
    let steps: { box: HTMLElement; tops: number[]; at: number }[] = [];
    let ranges: { back: HTMLElement | null; ridges: SVGElement[]; top: number; ridge: number }[] = [];
    let vh = 0, end = 1;

    const measure = () => {
      vh = window.innerHeight;
      end = Math.max(1, topOf(root) + root.offsetHeight - vh);
      ins = all('[data-in]')
        .map((el) => ({ el, top: topOf(el) + Number(el.dataset.late || 0), now: -1 }))
        .filter((i) => i.top > vh * 0.98); // what is on screen from the start never hides
      drifts = all('[data-drift]').map((el) => {
        const frame = el.parentElement as HTMLElement;
        return { el, mid: topOf(frame) + frame.offsetHeight / 2, h: frame.offsetHeight };
      });
      steps = all('[data-steps]').map((box) => ({ box, tops: [...box.querySelectorAll<HTMLElement>('[data-step]')].map(topOf), at: -1 }));
      ranges = all('[data-range]').map((el) => {
        const ridge = el.querySelector('[data-ridge]');
        return { back: el.querySelector<HTMLElement>('[data-back]'), ridges: ridge ? [...ridge.querySelectorAll('svg')] as SVGElement[] : [], top: topOf(el), ridge: ridge?.getBoundingClientRect().height || 0 };
      });
    };

    const glide = still ? null : new Lenis({ autoRaf: true, lerp: 0.11, anchors: { offset: -16 } });
    // A press ends the glide, so buttons that move the page (back to top) aren't overruled by it.
    const settle = () => { if (glide?.isScrolling === 'smooth') { glide.stop(); glide.start(); } };
    window.addEventListener('pointerdown', settle, { passive: true });

    let now = window.scrollY, last = 0, frame = 0;
    const place = () => {
      line.current!.style.transform = `scaleX(${clamp(now / end).toFixed(4)})`;
      ranges.forEach((r, i) => {
        // 0 as this range's tallest peak appears at the bottom of the screen, 1 once it has reached the top.
        const t = clamp((now + vh - r.top + r.ridge) / vh);
        const [far, mid] = r.ridges;
        if (far) {
          far.style.transform = `translate3d(${((0.5 - t) * 3.2).toFixed(2)}%, ${((1 - t) * 62).toFixed(2)}%, 0)`;
          mid.style.transform = `translate3d(${((t - 0.5) * 2).toFixed(2)}%, ${((1 - t) * 34).toFixed(2)}%, 0)`;
        }
        const before = ranges[i - 1]?.back;
        if (before) before.style.transform = t > 0 && t < 1 ? `translate3d(0, ${(t * t * vh * 0.14).toFixed(1)}px, 0)` : '';
      });
      ins.forEach((i) => {
        const t = clamp((now + vh * 0.98 - i.top) / (vh * 0.34));
        if (t === i.now) return;
        i.now = t;
        i.el.style.setProperty('--in', (1 - (1 - t) ** 3).toFixed(4));
      });
      drifts.forEach(({ el, mid, h }) => {
        const t = (now + vh / 2 - mid) / ((vh + h) / 2);
        if (Math.abs(t) < 1.15) el.style.transform = `translate3d(0, ${(clamp(t, -1, 1) * h * 0.08).toFixed(1)}px, 0)`;
      });
      steps.forEach((st) => {
        const at = Math.max(1, st.tops.filter((t) => t < now + vh * 0.62).length);
        if (at !== st.at) st.box.dataset.at = String((st.at = at));
      });
      if (away) {
        const t = clamp(now / (vh * 0.75));
        away.style.transform = `translate3d(0, ${(t * vh * 0.16).toFixed(1)}px, 0)`;
        away.style.opacity = String(1 - t ** 1.6);
      }
    };

    const tick = (t: number) => {
      const dt = clamp((t - last) / 1000, 0.001, 0.05), goal = window.scrollY;
      last = t;
      // Already smooth while gliding, so following closely keeps everything together.
      now += (goal - now) * (1 - Math.exp(-dt * (glide?.isScrolling === 'smooth' ? 40 : 14)));
      if (Math.abs(goal - now) < 0.3) now = goal;
      place();
      frame = now === goal ? 0 : requestAnimationFrame(tick);
    };
    const wake = () => {
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };
    // For less motion, only the thin line follows the page.
    const lineOnly = () => { line.current!.style.transform = `scaleX(${clamp(window.scrollY / end)})`; };

    const redo = () => { measure(); if (still) lineOnly(); else place(); };
    // Heights change as photos, the slider and the questions open up.
    const size = new ResizeObserver(redo);
    size.observe(root);
    window.addEventListener('resize', redo);
    window.addEventListener('scroll', still ? lineOnly : wake, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      glide?.destroy();
      window.removeEventListener('pointerdown', settle);
      size.disconnect();
      window.removeEventListener('resize', redo);
      window.removeEventListener('scroll', still ? lineOnly : wake);
    };
  }, []);

  return <div ref={line} className={styles.progress} aria-hidden="true" />;
}
