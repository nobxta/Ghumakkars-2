'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { CaretLeftIcon as CaretLeft } from '@phosphor-icons/react/dist/csr/CaretLeft';
import { CaretRightIcon as CaretRight } from '@phosphor-icons/react/dist/csr/CaretRight';
import { ImagesIcon as Images } from '@phosphor-icons/react/dist/csr/Images';
import { MountainsIcon as Mountains } from '@phosphor-icons/react/dist/csr/Mountains';
import { XIcon as X } from '@phosphor-icons/react/dist/csr/X';
import { cldOptimize, IMG } from '@/lib/image';

const STRIP = 'flex h-full w-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden';
const at = (el: HTMLElement) => Math.round(el.scrollLeft / el.clientWidth);
const srcSet = (url: string) => url.includes('res.cloudinary.com') ? [640, 1080, 1600].map((w) => `${cldOptimize(url, w)} ${w}w`).join(', ') : undefined;

/**
 * The big photo with small ones under it. Swipe it on phones, tap it to see all
 * photos full screen. Upright photos are shown whole on a blurred copy of
 * themselves instead of being cropped; a photo that no longer loads is left out.
 */
export default function Gallery({ photos, title, children }: { photos: string[]; title: string; children?: ReactNode }) {
  const [broken, setBroken] = useState<string[]>([]);
  const [upright, setUpright] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const stripRef = useRef<HTMLUListElement>(null);
  const thumbsRef = useRef<HTMLDivElement>(null);
  const shown = photos.filter((p) => !broken.includes(p));
  const current = Math.min(index, Math.max(0, shown.length - 1));

  const drop = useCallback((url: string) => setBroken((b) => (b.includes(url) ? b : [...b, url])), []);
  const measure = useCallback((img: HTMLImageElement) => {
    const url = img.dataset.url || '';
    if (img.naturalWidth && img.naturalWidth / img.naturalHeight < 1.15) setUpright((u) => (u.includes(url) ? u : [...u, url]));
  }, []);

  // Photos that finished before the page woke up send no event.
  useEffect(() => {
    stripRef.current?.querySelectorAll<HTMLImageElement>('img[data-url]').forEach((img) => {
      if (!img.complete) return;
      if (img.naturalWidth) measure(img); else drop(img.dataset.url!);
    });
  }, [drop, measure]);

  // Keep the small photo of the current one in view.
  useEffect(() => {
    const row = thumbsRef.current;
    const thumb = row?.children[current] as HTMLElement | undefined;
    if (row && thumb) row.scrollTo({ left: thumb.offsetLeft - (row.clientWidth - thumb.clientWidth) / 2, behavior: 'smooth' });
  }, [current]);

  const show = (i: number) => {
    const strip = stripRef.current;
    strip?.scrollTo({ left: i * strip.clientWidth, behavior: 'smooth' });
  };

  return (
    <div>
      <div className="group relative aspect-[16/10] max-h-[60vh] w-full overflow-hidden rounded-[20px] border border-gray-200 bg-gray-100 shadow-sm sm:rounded-[24px] lg:aspect-[16/9]">
        {shown.length > 0 ? (
          <ul ref={stripRef} className={STRIP} onScroll={(e) => setIndex(at(e.currentTarget))}>
            {shown.map((url, i) => (
              <li key={url} className="relative h-full w-full shrink-0 snap-center snap-always overflow-hidden">
                {upright.includes(url) && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={cldOptimize(url, 200)} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-xl" />
                )}
                <button type="button" onClick={() => setOpen(true)} aria-label={`Open photo ${i + 1} of ${shown.length}`} className="no-min-touch absolute inset-0 h-full w-full cursor-zoom-in focus-visible:outline focus-visible:outline-[3px] focus-visible:-outline-offset-4 focus-visible:outline-white">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={cldOptimize(url, 1080)}
                    srcSet={srcSet(url)}
                    sizes="(min-width: 1024px) 800px, 100vw"
                    data-url={url}
                    alt={i === 0 ? title : ''}
                    loading={i === 0 ? 'eager' : 'lazy'}
                    decoding="async"
                    onLoad={(e) => measure(e.currentTarget)}
                    onError={() => drop(url)}
                    className={`h-full w-full ${upright.includes(url) ? 'object-contain' : 'object-cover'}`}
                  />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex h-full items-center justify-center bg-purple-50 text-purple-300"><Mountains size={64} weight="duotone" aria-hidden /></div>
        )}

        {children}

        {shown.length > 1 && (
          <>
            <p className="pointer-events-none absolute bottom-3 right-3 flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-xs font-medium tabular-nums text-white">
              <Images size={14} aria-hidden />{current + 1}/{shown.length}
            </p>
            <Arrow side="left" label="Previous photo" hidden={current === 0} onClick={() => show(current - 1)} />
            <Arrow side="right" label="Next photo" hidden={current === shown.length - 1} onClick={() => show(current + 1)} />
          </>
        )}
      </div>

      {shown.length > 1 && (
        <div ref={thumbsRef} className="relative mt-3 grid auto-cols-[calc((100%-32px)/5)] grid-flow-col gap-2 overflow-x-auto sm:auto-cols-[calc((100%-48px)/7)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {shown.map((url, i) => (
            <button
              key={url}
              type="button"
              onClick={() => show(i)}
              aria-label={`Photo ${i + 1}`}
              aria-current={i === current || undefined}
              className={`no-min-touch aspect-[4/3] w-full overflow-hidden rounded-xl transition-opacity ${i === current ? 'outline outline-[3px] -outline-offset-[3px] outline-purple-700' : 'opacity-65 hover:opacity-100'}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={cldOptimize(url, 200)} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}

      {open && shown.length > 0 && <Viewer photos={shown} start={current} title={title} onBroken={drop} onClose={() => setOpen(false)} />}
    </div>
  );
}

function Arrow({ side, label, hidden, onClick }: { side: 'left' | 'right'; label: string; hidden: boolean; onClick: () => void }) {
  const Icon = side === 'left' ? CaretLeft : CaretRight;
  return (
    <button type="button" aria-label={label} onClick={onClick} disabled={hidden} className={`absolute top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-gray-900 shadow-md transition hover:bg-white disabled:invisible lg:flex ${side === 'left' ? 'left-3' : 'right-3'}`}>
      <Icon size={18} weight="bold" aria-hidden />
    </button>
  );
}

/** All photos full screen: swipe on phones, arrows or arrow keys on a PC. */
function Viewer({ photos, start, title, onBroken, onClose }: { photos: string[]; start: number; title: string; onBroken: (url: string) => void; onClose: () => void }) {
  const [index, setIndex] = useState(start);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stripRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    const { overflow, paddingRight } = document.body.style;
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (scrollbar > 0) document.body.style.paddingRight = `${scrollbar}px`;
    if (dialog && !dialog.open) dialog.showModal();
    stripRef.current?.scrollTo({ left: start * stripRef.current.clientWidth, behavior: 'instant' });
    return () => {
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = paddingRight;
      dialog?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const go = (to: number) => {
    const strip = stripRef.current;
    strip?.scrollTo({ left: Math.max(0, Math.min(photos.length - 1, to)) * strip.clientWidth, behavior: 'smooth' });
  };

  return (
    <dialog
      ref={dialogRef}
      aria-label={`Photos of ${title}`}
      className="fixed inset-0 m-0 h-full max-h-full w-full max-w-full bg-black p-0 text-white"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') { e.preventDefault(); go(index + 1); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); go(index - 1); }
      }}
    >
      <ul ref={stripRef} className={STRIP} onScroll={(e) => setIndex(at(e.currentTarget))}>
        {photos.map((url, i) => (
          <li key={url} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} className="flex h-full w-full shrink-0 snap-center snap-always items-center justify-center py-16 lg:px-20">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={IMG.lightbox(url)} alt={`${title}, photo ${i + 1}`} loading={Math.abs(i - start) < 2 ? 'eager' : 'lazy'} onError={() => onBroken(url)} className="max-h-full max-w-full object-contain" />
          </li>
        ))}
      </ul>
      <button type="button" onClick={onClose} aria-label="Close photos" className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 hover:bg-white/25"><X size={22} aria-hidden /></button>
      <p aria-live="polite" className="absolute bottom-5 left-1/2 -translate-x-1/2 rounded-full bg-white/15 px-3 py-1 text-sm tabular-nums">{index + 1} / {photos.length}</p>
      {photos.length > 1 && (
        <>
          <Arrow side="left" label="Previous photo" hidden={index === 0} onClick={() => go(index - 1)} />
          <Arrow side="right" label="Next photo" hidden={index === photos.length - 1} onClick={() => go(index + 1)} />
        </>
      )}
    </dialog>
  );
}
