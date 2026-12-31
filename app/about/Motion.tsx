'use client';

import { useEffect, useRef } from 'react';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import styles from './about.module.css';

/**
 * Everything on the About page that answers to scrolling or the mouse, apart from the line drawings (Lines.tsx).
 * It reads these from the page:
 *   data-show     gets data-on when it scrolls into view (the CSS decides what that does)
 *   data-word     --p goes from 0 to 1 as it crosses the screen, --lean follows the mouse
 *   data-drift    a photo that moves slightly inside its frame
 *   data-tilt     a print that leans towards the mouse
 *   data-cells    a ruled grid whose squares light up under the mouse
 *   data-peek     a row that shows its photo beside the mouse
 * Without JavaScript, or for visitors who prefer less motion, everything is simply in place.
 */
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

export default function Motion({ photos }: { photos: string[] }) {
  const peek = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = peek.current, page = box?.parentElement;
    if (!box || !page || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const all = (q: string) => [...page.querySelectorAll<HTMLElement>(q)];
    const mouse = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    /* ── Coming into view ── */
    const shown = new IntersectionObserver(
      (list) => list.forEach((e) => { if (e.isIntersecting) { (e.target as HTMLElement).dataset.on = ''; shown.unobserve(e.target); } }),
      { rootMargin: '0px 0px -14% 0px' },
    );
    all('[data-show]').forEach((el) => {
      if (el.getBoundingClientRect().top < window.innerHeight * 0.86) el.dataset.on = ''; // already past it, or on screen
      else shown.observe(el);
    });
    page.dataset.live = '';

    /* ── Scrolling: one glide for the wheel, fingers keep the phone's own ── */
    const glide = new Lenis({ autoRaf: true, lerp: 0.11, anchors: { offset: -96 } });
    const settle = () => { if (glide.isScrolling === 'smooth') { glide.stop(); glide.start(); } };
    window.addEventListener('pointerdown', settle, { passive: true });

    const word = page.querySelector<HTMLElement>('[data-word]'), drifts = all('[data-drift]');
    let queued = 0;
    const place = () => {
      queued = 0;
      const vh = window.innerHeight;
      if (word) {
        const b = word.getBoundingClientRect();
        if (b.bottom > -80 && b.top < vh + 80) word.style.setProperty('--p', clamp((vh * 0.98 - b.top) / (vh * 0.62)).toFixed(3));
      }
      for (const el of drifts) {
        const b = el.parentElement!.getBoundingClientRect();
        if (b.bottom < -40 || b.top > vh + 40) continue;
        el.style.transform = `translate3d(0, ${(((b.top + b.height / 2 - vh / 2) / (vh + b.height)) * -b.height * 0.13).toFixed(1)}px, 0)`;
      }
    };
    const queue = () => { queued ||= requestAnimationFrame(place); };
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    place();

    /* ── The mouse ── */
    const lit = new WeakMap<HTMLElement, string>();
    const light = (e: PointerEvent, target: HTMLElement) => {
      const rules = target.closest<HTMLElement>('[data-sec]')?.querySelector<HTMLElement>('[data-cells]');
      if (!rules) return;
      const b = rules.getBoundingClientRect(), n = Number(getComputedStyle(rules).getPropertyValue('--cols')) || 12, side = b.width / n;
      const c = Math.floor((e.clientX - b.left) / side), r = Math.floor((e.clientY - b.top) / side), key = `${c},${r}`;
      if (c < 0 || c >= n || lit.get(rules) === key) return;
      lit.set(rules, key);
      const cell = document.createElement('b');
      cell.style.cssText = `width:${side}px;height:${side}px;transform:translate(${c * side}px,${r * side}px)`;
      rules.append(cell);
      cell.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1100, easing: 'cubic-bezier(.3,0,.6,1)' }).onfinish = () => cell.remove();
    };

    let leaning: HTMLElement | null = null;
    const lean = (e: PointerEvent, target: HTMLElement) => {
      const el = target.closest<HTMLElement>('[data-tilt]');
      if (leaning && leaning !== el) leaning.removeAttribute('style');
      leaning = el;
      if (!el) return;
      const b = el.getBoundingClientRect(), x = (e.clientX - b.left) / b.width - 0.5, y = (e.clientY - b.top) / b.height - 0.5;
      el.style.cssText = `--rx:${(-y * 7).toFixed(2)}deg;--ry:${(x * 9).toFixed(2)}deg;--sx:${(-x * 34).toFixed(1)}px;--sy:${(26 - y * 26).toFixed(1)}px`;
    };

    let px = 0, py = 0, gx = 0, gy = 0, frame = 0, open = -1;
    const follow = () => {
      px += (gx - px) * 0.16; py += (gy - py) * 0.16;
      box.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) rotate(${clamp((gx - px) / 14, -9, 9).toFixed(2)}deg)`;
      frame = open >= 0 || Math.hypot(gx - px, gy - py) > 0.5 ? requestAnimationFrame(follow) : 0;
    };
    const glance = (e: PointerEvent, target: HTMLElement) => {
      const row = target.closest<HTMLElement>('[data-peek]'), i = row ? Number(row.dataset.peek) : -1;
      gx = Math.min(e.clientX + 28, window.innerWidth - box.offsetWidth - 16);
      gy = clamp(e.clientY - box.offsetHeight / 2, 90, window.innerHeight - box.offsetHeight - 12);
      if (i === open) return;
      if (open < 0) { px = gx; py = gy; }
      open = i;
      box.toggleAttribute('data-open', i >= 0);
      if (i >= 0) [...box.children].forEach((img, n) => {
        if (n === i && !img.getAttribute('src')) img.setAttribute('src', (img as HTMLElement).dataset.src!);
        img.toggleAttribute('data-now', n === i);
      });
      frame ||= requestAnimationFrame(follow);
    };

    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const target = e.target as HTMLElement;
      light(e, target); lean(e, target); glance(e, target);
      if (word && target.closest('[data-sec]')?.contains(word)) word.style.setProperty('--lean', `${((e.clientX / window.innerWidth - 0.5) * 5).toFixed(2)}deg`);
    };
    // A wheel moves the page under a mouse that stays put, so the photo would hang over the wrong row.
    const hide = () => { if (open >= 0) { open = -1; box.removeAttribute('data-open'); } };
    if (mouse) {
      page.addEventListener('pointermove', move);
      page.addEventListener('pointerleave', hide);
      window.addEventListener('wheel', hide, { passive: true });
    }

    return () => {
      delete page.dataset.live;
      shown.disconnect();
      glide.destroy();
      cancelAnimationFrame(queued); cancelAnimationFrame(frame);
      window.removeEventListener('pointerdown', settle);
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
      page.removeEventListener('pointermove', move);
      page.removeEventListener('pointerleave', hide);
      window.removeEventListener('wheel', hide);
    };
  }, []);

  return (
    <div ref={peek} className={styles.peek} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {photos.map((p) => <img key={p} data-src={p} alt="" />)}
    </div>
  );
}
