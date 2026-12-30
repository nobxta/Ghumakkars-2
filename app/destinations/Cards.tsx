'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import styles from './destinations.module.css';

type Guide = { slug: string; colour: string; name: string; state: string; bestTime: string; days?: string; photos: { spot: string; src: string }[] };

/** Time between two photo changes. Only one card changes at a time. */
const PACE = 1700;

/**
 * The guide cards. They rise into place as they are scrolled to, and the photos of the cards on
 * screen change one after another. The card under the mouse goes first. All movement is in the CSS.
 */
export default function Cards({ guides }: { guides: Guide[] }) {
  const list = useRef<HTMLUListElement>(null);
  /** For each card: the photo it shows, and the one before it. */
  const [shown, setShown] = useState(() => guides.map(() => ({ now: 0, was: -1 })));
  /** The other photos are only fetched once the page itself is there. */
  const [more, setMore] = useState(false);

  useEffect(() => {
    const cards = [...(list.current?.children ?? [])] as HTMLElement[];
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const visible = new Set<number>();
    let last = -1, held = -1, timer = 0;

    const enter = new IntersectionObserver((all) => all.forEach((e) => {
      if (!e.isIntersecting) return;
      (e.target as HTMLElement).dataset.in = '';
      enter.unobserve(e.target);
    }), { rootMargin: '0px 0px -8% 0px' });
    const watch = new IntersectionObserver((all) => all.forEach((e) => {
      const i = cards.indexOf(e.target as HTMLElement);
      if (e.isIntersecting) visible.add(i);
      else visible.delete(i);
    }), { threshold: 0.55 });
    cards.forEach((c) => { enter.observe(c); watch.observe(c); });

    const change = (i: number) => setShown((all) => {
      const next = (all[i].now + 1) % guides[i].photos.length;
      const img = cards[i].querySelectorAll<HTMLImageElement>('[data-photo] img')[next];
      // Never swap to a photo that hasn't arrived yet
      if (next === all[i].now || !img?.complete || !img.naturalWidth) return all;
      return all.map((s, k) => (k === i ? { now: next, was: s.now } : s));
    });
    const tick = () => {
      timer = window.setTimeout(tick, PACE);
      if (document.hidden || calm.matches || !visible.size) return;
      if (held >= 0) return change(held);
      const order = [...visible].sort((a, b) => a - b), i = order.find((k) => k > last) ?? order[0];
      last = i;
      change(i);
    };
    const hold = (e: Event) => {
      const i = cards.findIndex((c) => c.contains(e.target as Node));
      if (i === held || i < 0) return;
      held = i;
      clearTimeout(timer);
      timer = window.setTimeout(tick, 350);
    };
    const free = () => { held = -1; };

    const el = list.current!;
    const mouse = window.matchMedia('(hover: hover)').matches;
    if (mouse) el.addEventListener('pointerover', hold);
    if (mouse) el.addEventListener('pointerleave', free);
    el.addEventListener('focusin', hold);
    el.addEventListener('focusout', free);
    const later = window.setTimeout(() => setMore(!calm.matches), 600);
    timer = window.setTimeout(tick, PACE + 900);
    return () => {
      clearTimeout(timer);
      clearTimeout(later);
      enter.disconnect();
      watch.disconnect();
      el.removeEventListener('pointerover', hold);
      el.removeEventListener('pointerleave', free);
      el.removeEventListener('focusin', hold);
      el.removeEventListener('focusout', free);
    };
  }, [guides]);

  return (
    <ul ref={list} className={styles.cards}>
      {guides.map((g, i) => {
        const { now, was } = shown[i];
        return (
          <li key={g.slug} className={styles.card} style={{ '--colour': g.colour } as React.CSSProperties}>
            <div className={styles.photos}>
              {g.photos.map((p, k) => (k === 0 || more) && (
                <div key={p.src} data-photo className={`${styles.photo} ${k === now ? styles.now : k === was ? styles.was : ''} ${was >= 0 ? styles.moving : ''}`}>
                  <Image src={p.src} alt="" fill sizes={`(min-width: 1000px) ${i < guides.length - (guides.length % 3) ? 400 : guides.length % 3 === 1 ? 800 : 600}px, (min-width: 640px) 50vw, 100vw`} priority={i === 0 && k === 0} />
                </div>
              ))}
            </div>
            <div className={styles.text}>
              <p className={styles.spot} aria-hidden="true">In the photo:&nbsp;<span key={now} className={was >= 0 ? styles.swap : undefined}>{g.photos[now].spot}</span></p>
              <h2><Link href={`/destinations/${g.slug}`}>{g.name}</Link></h2>
              <p>{g.state}{g.days && `, ${g.days.charAt(0).toLowerCase()}${g.days.slice(1)}`}</p>
              <p>Best time: {g.bestTime}</p>
              <span className={styles.read} aria-hidden="true">
                Read guide
                <svg viewBox="0 0 20 12" width="20" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 6h17M13 1l5 5-5 5" /></svg>
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
