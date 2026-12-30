'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import styles from './guide.module.css';

export type Photo = { src: string; alt: string };

/** The photos at the top. They change by themselves, and wait while the mouse is on them. */
export function TopPhotos({ photos }: { photos: Photo[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [{ now, was }, setShown] = useState({ now: 0, was: -1 });
  /** The rest are only fetched once the page is there. */
  const [more, setMore] = useState(false);

  useEffect(() => {
    if (photos.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let seen = true;
    const watch = new IntersectionObserver(([e]) => { seen = e.isIntersecting; });
    watch.observe(box.current!);
    const later = window.setTimeout(() => setMore(true), 700);
    const timer = window.setInterval(() => {
      if (document.hidden || !seen || box.current!.matches(':hover, :focus-within')) return;
      setShown((s) => {
        const next = (s.now + 1) % photos.length, img = box.current!.querySelectorAll('img')[next];
        return img?.complete && img.naturalWidth ? { now: next, was: s.now } : s;
      });
    }, 3600);
    return () => { watch.disconnect(); clearTimeout(later); clearInterval(timer); };
  }, [photos]);

  return (
    <div ref={box} className={styles.top}>
      <button type="button" data-view={photos[now].src} aria-label="See all photos" className={styles.shots}>
        {photos.map((p, k) => (k === 0 || more) && (
          <span key={p.src} className={`${styles.shot} ${k === now ? styles.now : k === was ? styles.was : ''} ${was >= 0 ? styles.moving : ''}`}>
            <Image src={p.src} alt="" fill sizes="(min-width: 1000px) 640px, 100vw" priority={k === 0} />
          </span>
        ))}
      </button>
      <p className={styles.shows} aria-hidden="true">In the photo:&nbsp;<span key={now} className={was >= 0 ? styles.swap : undefined}>{photos[now].alt}</span></p>
    </div>
  );
}

/**
 * Everything on the page that reacts: parts that rise in as they are scrolled to, the menu that
 * marks where you are, photos that failed to load, and the full-screen photo viewer. Any element
 * with `data-view="<photo>"` opens the viewer on that photo.
 */
export default function Live({ photos }: { photos: Photo[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  /** The small version of the photo that was tapped: shown until the large one arrives. */
  const [small, setSmall] = useState({ of: '', url: '' });

  useEffect(() => {
    const root = document.querySelector<HTMLElement>('[data-guide]')!;
    const rise = new IntersectionObserver((all) => all.forEach((e) => {
      if (!e.isIntersecting) return;
      (e.target as HTMLElement).dataset.in = '';
      rise.unobserve(e.target);
    }), { rootMargin: '0px 0px -7% 0px' });
    root.querySelectorAll('[data-rise]').forEach((el) => rise.observe(el));

    const menu = root.querySelector<HTMLElement>('[data-menu]')!;
    const links = [...menu.querySelectorAll('a')];
    const place = new IntersectionObserver((all) => all.forEach((e) => {
      const link = links.find((a) => a.hash === `#${e.target.id}`);
      if (!link) return;
      if (!e.isIntersecting) {
        link.removeAttribute('aria-current');
        // Back above the first part: the menu starts from its beginning again
        if (link === links[0] && e.boundingClientRect.top > 0) menu.scrollTo({ left: 0, behavior: 'smooth' });
        return;
      }
      link.setAttribute('aria-current', 'location');
      menu.scrollTo({ left: link.offsetLeft - (menu.clientWidth - link.offsetWidth) / 2, behavior: 'smooth' });
    }), { rootMargin: '-35% 0px -64% 0px' });
    links.forEach((a) => { const el = document.getElementById(a.hash.slice(1)); if (el) place.observe(el); });

    const dead = (img: HTMLImageElement) => { const box = img.closest<HTMLElement>('[data-photo]'); if (box) box.dataset.dead = ''; };
    const failed = (e: Event) => { if (e.target instanceof HTMLImageElement) dead(e.target); };
    root.querySelectorAll('img').forEach((i) => { if (i.complete && i.currentSrc && !i.naturalWidth) dead(i); });
    root.addEventListener('error', failed, true);

    const click = (e: MouseEvent) => {
      const button = (e.target as Element).closest<HTMLElement>('[data-view]'), src = button?.dataset.view;
      if (!src) return;
      const img = [...button!.querySelectorAll('img')].find((m) => getComputedStyle(m).visibility === 'visible');
      setSmall({ of: src, url: img?.currentSrc ?? '' });
      setAt(Math.max(0, photos.findIndex((p) => p.src === src)));
      setOpen(true);
    };
    root.addEventListener('click', click);
    return () => {
      rise.disconnect();
      place.disconnect();
      root.removeEventListener('error', failed, true);
      root.removeEventListener('click', click);
    };
  }, [photos]);

  useEffect(() => {
    if (!open) return;
    dialog.current!.showModal();
    track.current!.scrollTo({ left: at * track.current!.clientWidth, behavior: 'instant' });
    document.documentElement.style.overflow = 'hidden';
    return () => { document.documentElement.style.overflow = ''; };
    // Only when it opens: after that the photo follows the swipe.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const go = (step: number) => {
    const to = (at + step + photos.length) % photos.length;
    track.current!.scrollTo({ left: to * track.current!.clientWidth, behavior: Math.abs(to - at) > 1 ? 'instant' : 'smooth' });
  };

  if (!open) return null;
  return (
    <dialog
      ref={dialog}
      className={styles.viewer}
      aria-label="Photos"
      onClose={() => setOpen(false)}
      onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); go(e.key === 'ArrowRight' ? 1 : -1); } }}
    >
      <div ref={track} className={styles.track} onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
        {photos.map((p, i) => (
          <div key={p.src} className={styles.slide} onClick={(e) => { if (e.target === e.currentTarget) dialog.current!.close(); }}>
            {Math.abs(i - at) < 3 && <Image src={p.src} alt={p.alt} width={1600} height={1100} sizes="100vw" style={p.src === small.of ? { backgroundImage: `url("${small.url}")` } : undefined} />}
          </div>
        ))}
      </div>
      <div className={styles.controls}>
        <p aria-live="polite">{photos[at]?.alt}<span>{at + 1} of {photos.length}</span></p>
        {photos.length > 1 && <button type="button" aria-label="Previous photo" onClick={() => go(-1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7" /></svg></button>}
        {photos.length > 1 && <button type="button" aria-label="Next photo" onClick={() => go(1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7" /></svg></button>}
        <button type="button" aria-label="Close photos" onClick={() => dialog.current!.close()}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19" /></svg></button>
      </div>
    </dialog>
  );
}
