'use client';

import Link from 'next/link';
import { type CSSProperties, type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { ArrowUp, X } from 'lucide-react';
import { useAdminLive } from '@/components/admin/live/AdminLiveProvider';

/* Motion vocabulary: things arrive fast and settle long. */
type Ease = [number, number, number, number];
export const EXPO: Ease = [0.16, 1, 0.3, 1];
export const CALM: Ease = [0.22, 1, 0.36, 1];
export const IN_OUT: Ease = [0.65, 0, 0.35, 1];

export const num = (n: number) => Math.round(n).toLocaleString('en-IN');
export const plural = (n: number, one: string, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`;
export const initialsOf = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join('') || '?';
const hueOf = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };

/** A figure that counts from where it is to its new value. */
export function Count({ value, format = num, duration = 1.1, delay = 0 }: { value: number; format?: (n: number) => string; duration?: number; delay?: number }) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => format(v));
  useEffect(() => {
    if (reduce) { mv.set(value); return; }
    const c = animate(mv, value, { duration, delay, ease: [0.33, 1, 0.68, 1] });
    return () => c.stop();
  }, [value, duration, delay, reduce, mv]);
  return <><motion.span aria-hidden="true">{text}</motion.span><span className="sr-only">{format(value)}</span></>;
}

export function Delta({ cur, prev }: { cur: number; prev: number }) {
  if (!prev) return <span className="v2-delta flat">{cur ? 'New' : 'No change'}</span>;
  const pct = Math.round(((cur - prev) / prev) * 100);
  if (!pct) return <span className="v2-delta flat">Same</span>;
  return (
    <span className={`v2-delta ${pct < 0 ? 'down' : ''}`}>
      <ArrowUp size={12} strokeWidth={2.4} aria-hidden="true" />
      <span className="sr-only">{pct < 0 ? 'down ' : 'up '}</span>{Math.abs(pct)}%
    </span>
  );
}

export function Avatar({ name, src, size = 34 }: { name: string; src?: string | null; size?: number }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className="v2-av" aria-hidden="true" style={{ '--h': hueOf(name), width: size, height: size, fontSize: Math.max(11, size * 0.34) } as CSSProperties}>
      {initialsOf(name)}
      {src && !broken && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
      )}
    </span>
  );
}

/** Segmented control with a sliding thumb. */
export function Segmented<T extends string>({ items, value, onChange, label }: {
  items: { id: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void; label: string;
}) {
  const i = items.findIndex((x) => x.id === value);
  return (
    <div role="group" aria-label={label} className="v2-seg">
      {i >= 0 && (
        <span style={{ width: `calc((100% - 6px) / ${items.length})` }} aria-hidden="true">
          <motion.span initial={false} animate={{ x: `${i * 100}%` }} transition={{ duration: 0.5, ease: EXPO }} />
        </span>
      )}
      {items.map((it) => (
        <button key={it.id} type="button" aria-pressed={it.id === value} onClick={() => onChange(it.id)}>
          {it.label}{it.count !== undefined && <em>{num(it.count)}</em>}
        </button>
      ))}
    </div>
  );
}

/** Page tabs: the pill's two edges travel separately, so it stretches towards the new tab. */
export function PillTabs({ items, current }: { items: { href: string; label: string; count?: number }[]; current: string | null }) {
  const track = useRef<HTMLDivElement>(null);
  const l = useMotionValue(0), r = useMotionValue(0), op = useMotionValue(0);
  const clip = useTransform([l, r], ([a, b]) => `inset(4px ${b}px 4px ${a}px round 999px)`);
  const prev = useRef<number | null>(null);
  const reduce = useReducedMotion();
  const place = useCallback((move: boolean) => {
    const box = track.current;
    const el = box?.querySelector<HTMLElement>('a[aria-current="page"]');
    if (!box || !el || !el.offsetWidth) { op.set(0); prev.current = null; return; }
    const left = el.offsetLeft, right = box.offsetWidth - left - el.offsetWidth, was = prev.current;
    prev.current = left;
    op.set(1);
    if (!move || reduce || was === null) { l.set(left); r.set(right); return; }
    const forward = left > was;
    animate(l, left, { duration: forward ? 0.55 : 0.36, ease: forward ? IN_OUT : CALM });
    animate(r, right, { duration: forward ? 0.36 : 0.55, ease: forward ? CALM : IN_OUT });
  }, [l, r, op, reduce]);
  useLayoutEffect(() => { place(true); }, [place, current]);
  useEffect(() => {
    if (!track.current) return;
    const ro = new ResizeObserver(() => place(false));
    ro.observe(track.current);
    return () => ro.disconnect();
  }, [place]);
  const inner = (it: (typeof items)[number]) => <>{it.label}{it.count ? <em>{it.count}</em> : null}</>;
  return (
    <nav aria-label="Main">
      <div ref={track} className="v2-tabs">
        {items.map((it) => <Link key={it.href} href={it.href} aria-current={it.href === current ? 'page' : undefined}>{inner(it)}</Link>)}
        <motion.div className="copy" aria-hidden="true" style={{ clipPath: clip, opacity: op }}>
          {items.map((it) => <span key={it.href}>{inner(it)}</span>)}
        </motion.div>
      </div>
    </nav>
  );
}

/** Page title whose letters ride up out of a mask, with room for page actions. */
export function PageHead({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  let n = 0;
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <h1 aria-label={title} className="text-[28px] font-semibold leading-[1.08] tracking-[-0.025em] lg:text-[34px]">
          {title.split(' ').map((w, wi) => (
            <span key={title + wi} aria-hidden="true">
              <span className="-mb-[.14em] inline-block overflow-hidden pb-[.14em] align-top">
                {Array.from(w).map((c, ci) => (
                  <motion.span key={ci} className="inline-block" initial={{ y: '110%' }} animate={{ y: 0 }} transition={{ duration: 0.8, ease: EXPO, delay: n++ * 0.018 }}>{c}</motion.span>
                ))}
              </span>{' '}
            </span>
          ))}
        </h1>
        {sub && <div className="v2-muted mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px]">{sub}</div>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2 max-sm:has-[.v2-seg,.ink]:w-full">{children}</div>}
    </div>
  );
}

/** A card landing in reading order. */
export function Land({ i = 0, className = '', children, label, id, style }: { i?: number; className?: string; children: ReactNode; label?: string; id?: string; style?: CSSProperties }) {
  return (
    <motion.section id={id} aria-label={label} className={className} style={style as any} initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease: EXPO, delay: 0.05 + i * 0.06 }}>
      {children}
    </motion.section>
  );
}

export function Tag({ tone, children }: { tone?: Tone; children: ReactNode }) {
  return <span className="v2-tag" data-tone={tone}>{children}</span>;
}
export type Tone = 'good' | 'warn' | 'bad' | 'info' | undefined;

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="v2-field"><span>{label}</span>{children}</label>;
}

/** Closes on an outside press or Escape, and gives focus back to its trigger. */
export function usePopover(name: string) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const { setOverlay } = useAdminLive();
  useEffect(() => { setOverlay(name, open); return () => setOverlay(name, false); }, [name, open, setOverlay]);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      root.current?.querySelector<HTMLElement>('[aria-expanded]')?.focus();
    };
    document.addEventListener('pointerdown', down);
    window.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', down); window.removeEventListener('keydown', key); };
  }, [open]);
  return { open, setOpen, root };
}

let locks = 0, overflow = '';
const lockScroll = () => {
  if (locks++ === 0) { overflow = document.body.style.overflow; document.body.style.overflow = 'hidden'; }
  return () => { if (--locks === 0) document.body.style.overflow = overflow; };
};
// Escape and Tab belong to the topmost layer only.
const stack: symbol[] = [];

/** Side sheet, or a centred dialog with `dialog`. Stays open while `busy`. */
export function Sheet({ open, onClose, title, sub, children, footer, dialog, width, busy = false }: {
  open: boolean; onClose: () => void; title: string; sub?: ReactNode; children: ReactNode; footer?: ReactNode; dialog?: boolean; width?: number; busy?: boolean;
}) {
  return (
    <AnimatePresence>
      {open && <Layer key="layer" {...{ onClose, title, sub, footer, dialog, width, busy }}>{children}</Layer>}
    </AnimatePresence>
  );
}

function Layer({ onClose, title, sub, children, footer, dialog, width, busy }: Omit<Parameters<typeof Sheet>[0], 'open'>) {
  const panel = useRef<HTMLDivElement>(null);
  const latest = useRef({ onClose, busy });
  latest.current = { onClose, busy };
  const close = () => { if (!latest.current.busy) latest.current.onClose(); };
  const { setOverlay } = useAdminLive();
  useEffect(() => {
    const id = Symbol();
    stack.push(id);
    const key = 'v2-sheet-' + stack.length;
    setOverlay(key, true);
    const opener = document.activeElement;
    const unlock = lockScroll();
    panel.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== id) return;
      if (e.key === 'Escape') { e.preventDefault(); if (!latest.current.busy) latest.current.onClose(); }
      if (e.key !== 'Tab') return;
      const items = panel.current?.querySelectorAll<HTMLElement>('a[href],button:not(:disabled),input,select,textarea');
      if (!items?.length) return;
      const first = items[0], last = items[items.length - 1], at = document.activeElement;
      if (e.shiftKey ? at === first || at === panel.current : at === last) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      stack.splice(stack.indexOf(id), 1);
      setOverlay(key, false);
      unlock();
      window.removeEventListener('keydown', onKey);
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [setOverlay]);
  return (
    <div className="v2-layer">
      <motion.div className="v2-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }} onClick={close} />
      <motion.div
        ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}
        className={(dialog ? 'v2-dialog' : 'v2-sheet') + ' !outline-none'}
        style={width ? ({ '--w': width + 'px' } as CSSProperties) : undefined}
        initial={dialog ? { opacity: 0, scale: 0.96, x: '-50%', y: '-47%' } : { x: '105%' }}
        animate={dialog ? { opacity: 1, scale: 1, x: '-50%', y: '-50%' } : { x: 0 }}
        exit={dialog ? { opacity: 0, scale: 0.98, x: '-50%', y: '-49%', transition: { duration: 0.16 } } : { x: '105%', transition: { duration: 0.3, ease: IN_OUT } }}
        transition={{ duration: dialog ? 0.35 : 0.5, ease: EXPO }}
      >
        <div className="v2-sheet-head">
          <div className="min-w-0"><h2 className="truncate">{title}</h2>{sub && <div className="v2-faint mt-0.5 truncate text-[12.5px]">{sub}</div>}</div>
          <button type="button" className="v2-btn ghost icon sm ml-auto" onClick={close} disabled={busy} aria-label="Close"><X size={18} /></button>
        </div>
        <div className="v2-sheet-body">{children}</div>
        {footer && <div className="v2-sheet-foot">{footer}</div>}
      </motion.div>
    </div>
  );
}

export function Pager({ page, size, total, onPage, noun }: { page: number; size: number; total: number; onPage: (p: number) => void; noun: string }) {
  const pages = Math.max(1, Math.ceil(total / size));
  if (!total) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
      <p className="v2-faint text-[12.5px]">{num((page - 1) * size + 1)}–{num(Math.min(total, page * size))} of {num(total)} {noun}</p>
      {pages > 1 && (
        <div className="flex items-center gap-2">
          <button type="button" className="v2-btn sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
          <span className="text-[12.5px] font-semibold">{page} / {pages}</span>
          <button type="button" className="v2-btn sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button>
        </div>
      )}
    </div>
  );
}

export function Bones({ rows = 6, h = 46 }: { rows?: number; h?: number }) {
  return <div role="status" aria-label="Loading" className="grid gap-2.5">{Array.from({ length: rows }, (_, i) => <div key={i} className="v2-sk" style={{ height: h }} />)}</div>;
}

export function LoadError({ message, retry }: { message: string; retry: () => void }) {
  return <div role="alert" className="v2-note mb-4" data-tone="bad"><span>{message}</span><button type="button" className="v2-link" onClick={retry}>Try again</button></div>;
}
