'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, Moon, Sun, type LucideIcon } from 'lucide-react';
import { useAdminTheme } from '@/components/admin/AdminTheme';
import { initials } from './shared';

// Hues picked by hand: all readable at the same quiet strength.
const HUES = [262, 205, 168, 28, 338, 232, 92, 12];
const hueOf = (text: string) => HUES[Array.from(text).reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % HUES.length];

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Something that opens inside the page: it makes its own room bit by bit, and gives it back the same way. */
export function Grow({ show, children, className = '' }: { show: boolean; children: React.ReactNode; className?: string }) {
  const still = useReducedMotion();
  const shut = { height: 0, opacity: 0 };
  const box = useRef<HTMLDivElement>(null);
  // Cut off only while it moves: afterwards lists that hang out of it must be seen.
  const cut = (on: boolean) => { if (box.current) box.current.style.overflow = on ? 'hidden' : ''; };
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div ref={box} onAnimationStart={() => cut(true)} onAnimationComplete={() => cut(false)} initial={shut} animate={{ height: 'auto', opacity: 1 }} exit={shut} transition={{ duration: still ? 0 : 0.2, ease: [0.25, 0.8, 0.3, 1] }} className={className}>{children}</motion.div>
      )}
    </AnimatePresence>
  );
}

/** The whole page melts from the old layout into the new one. */
export function melt(change: () => void) {
  if (!document.startViewTransition || calm()) { change(); return; }
  const root = document.documentElement;
  root.classList.add('m-melt');
  document.startViewTransition(() => flushSync(change)).finished.finally(() => root.classList.remove('m-melt'));
}

export function Avatar({ name, id, className = 'h-9 w-9 text-xs' }: { name: string; /** Decides the colour, so one person keeps it. */ id?: string; className?: string }) {
  return <span aria-hidden className={`m-avatar flex shrink-0 select-none items-center justify-center rounded-full font-semibold ${className}`} style={{ '--h': hueOf((id || name).toLowerCase()) } as React.CSSProperties}>{initials(name)}</span>;
}

export function IconButton({ label, icon: Icon, onClick, active, disabled, danger, keys, className = '', iconClass = '' }: {
  label: string; icon: LucideIcon; onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  active?: boolean; disabled?: boolean; danger?: boolean; keys?: string; className?: string; iconClass?: string;
}) {
  return (
    <button type="button" aria-label={label} aria-pressed={active} data-tip={label} data-keys={keys} disabled={disabled} onClick={onClick}
      className={`m-press flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-mail-soft hover:bg-mail-select disabled:pointer-events-none disabled:opacity-40 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11 ${danger ? 'hover:text-mail-bad' : 'hover:text-mail-ink'} ${className}`}>
      <Icon className={`h-[18px] w-[18px] ${iconClass}`} strokeWidth={1.9} />
    </button>
  );
}

export function ThemeButton() {
  const { theme, toggle } = useAdminTheme();
  const dark = theme === 'dark';
  return <IconButton label={dark ? 'Light mode' : 'Dark mode'} icon={dark ? Sun : Moon} onClick={(e) => toggle(e.currentTarget)} />;
}

export function Chip({ children, on, onClick, disabled, icon: Icon, tip, className = '', ...rest }: {
  children: React.ReactNode; on?: boolean; onClick: (e: React.MouseEvent<HTMLButtonElement>) => void; disabled?: boolean; icon?: LucideIcon; tip?: string; className?: string;
} & Pick<React.ComponentProps<'button'>, 'aria-haspopup' | 'aria-expanded' | 'aria-label'>) {
  return (
    <button type="button" aria-pressed={on} data-tip={tip} disabled={disabled} onClick={onClick} {...rest}
      className={`m-press inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[12.5px] font-medium disabled:pointer-events-none disabled:opacity-45 [@media(pointer:coarse)]:h-10 ${on ? 'border-mail-solid bg-mail-solid text-mail-solid-ink' : 'border-mail-line bg-mail-card text-mail-soft hover:border-mail-edge hover:text-mail-ink'} ${className}`}>
      {Icon && <Icon className="h-3.5 w-3.5 shrink-0" />}{children}
    </button>
  );
}

/** One tooltip for the whole mailbox: any element with data-tip shows it on hover or keyboard focus. */
export function TipLayer() {
  const [tip, setTip] = useState<{ text: string; keys?: string; x: number; y: number; below: boolean } | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let current: Element | null = null;
    // Once one tip is open, the next ones follow without the wait.
    let shown = false, lastShown = 0;
    const hide = () => { clearTimeout(timer); if (shown) lastShown = Date.now(); shown = false; current = null; setTip(null); };
    const show = (target: EventTarget | null, wait: number) => {
      const el = (target as Element | null)?.closest?.('.gk-mail [data-tip]') || null;
      if (el === current) return;
      hide();
      if (!el) return;
      current = el;
      timer = setTimeout(() => {
        if (!el.isConnected) return;
        shown = true;
        const box = el.getBoundingClientRect();
        const below = box.top < 90;
        setTip({ text: el.getAttribute('data-tip')!, keys: el.getAttribute('data-keys') || undefined, x: Math.min(Math.max(box.left + box.width / 2, 70), window.innerWidth - 70), y: below ? box.bottom + 8 : box.top - 8, below });
      }, wait);
    };
    const over = (e: PointerEvent) => { if (e.pointerType === 'mouse') show(e.target, Date.now() - lastShown < 300 ? 40 : 350); };
    const focus = (e: FocusEvent) => { if ((e.target as Element)?.matches?.(':focus-visible')) show(e.target, 100); };
    document.addEventListener('pointerover', over);
    document.addEventListener('focusin', focus);
    document.addEventListener('focusout', hide);
    document.addEventListener('pointerdown', hide);
    window.addEventListener('scroll', hide, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('pointerover', over);
      document.removeEventListener('focusin', focus);
      document.removeEventListener('focusout', hide);
      document.removeEventListener('pointerdown', hide);
      window.removeEventListener('scroll', hide, true);
    };
  }, []);
  if (!tip) return null;
  return createPortal(
    <div className="gk-mail"><div role="presentation" style={{ left: tip.x, top: tip.y }} className={`m-tip pointer-events-none fixed z-[120] flex max-w-[240px] -translate-x-1/2 items-center gap-2 rounded-lg bg-mail-solid px-2.5 py-1.5 text-xs font-medium text-mail-solid-ink ${tip.below ? '' : '-translate-y-full'}`}>
      {tip.text}{tip.keys && <kbd className="font-sans text-[11px] opacity-60">{tip.keys}</kbd>}
    </div></div>, document.body);
}

export interface MenuItem { label: string; hint?: string; icon?: LucideIcon; onClick: () => void; on?: boolean; danger?: boolean; disabled?: boolean; line?: boolean }

/** A button that opens a small list. The list is drawn above everything, so no pane can cut it off. */
export function Menu({ items, trigger, label, width = 240, align = 'left' }: {
  items: MenuItem[]; label: string; width?: number; align?: 'left' | 'right';
  trigger: (props: { onClick: (e: React.MouseEvent<HTMLButtonElement>) => void; open: boolean }) => React.ReactNode;
}) {
  const [at, setAt] = useState<DOMRect | null>(null);
  const [place, setPlace] = useState<{ left: number; top: number; up: boolean } | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const leaving = useRef<ReturnType<typeof setTimeout>>();
  const close = useCallback((focus = false) => {
    if (focus) opener.current?.focus();
    if (leaving.current) return;
    const end = () => { leaving.current = undefined; setAt(null); setPlace(null); };
    if (!list.current || calm()) { end(); return; }
    list.current.style.pointerEvents = 'none';
    list.current.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(.97)' }], { duration: 110, easing: 'ease-in', fill: 'forwards' });
    leaving.current = setTimeout(end, 100);
  }, []);
  useEffect(() => () => clearTimeout(leaving.current), []);

  useLayoutEffect(() => {
    if (!at || !list.current) return;
    const h = list.current.offsetHeight, w = list.current.offsetWidth;
    const left = align === 'right' ? at.right - w : at.left;
    const below = at.bottom + 6;
    const up = below + h > window.innerHeight - 8;
    setPlace({ left: Math.max(8, Math.min(left, window.innerWidth - w - 8)), top: up ? Math.max(8, at.top - h - 6) : below, up });
  }, [at, align]);

  // Only after the list is placed: a hidden element cannot take the keyboard.
  useLayoutEffect(() => {
    if (place) list.current?.querySelector<HTMLElement>('[aria-checked="true"], button:not(:disabled)')?.focus({ preventScroll: true });
  }, [place]);

  useEffect(() => {
    if (!at) return;
    const down = (e: PointerEvent) => { if (!list.current?.contains(e.target as Node) && !opener.current?.contains(e.target as Node)) close(); };
    const resize = () => close();
    document.addEventListener('pointerdown', down);
    window.addEventListener('resize', resize);
    return () => { document.removeEventListener('pointerdown', down); window.removeEventListener('resize', resize); };
  }, [at, close]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); close(true); return; }
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const buttons = Array.from(list.current?.querySelectorAll<HTMLElement>('button:not(:disabled)') || []);
    buttons[(buttons.indexOf(document.activeElement as HTMLElement) + step + buttons.length) % buttons.length]?.focus();
  };

  return (
    <>
      {trigger({ open: !!at, onClick: (e) => { opener.current = e.currentTarget; if (at) close(); else setAt(e.currentTarget.getBoundingClientRect()); } })}
      {at && createPortal(
        <div className="gk-mail font-sans">
          <div ref={list} role="menu" aria-label={label} onKeyDown={onKeyDown} style={{ width, left: place?.left ?? 0, top: place?.top ?? 0, visibility: place ? undefined : 'hidden', boxShadow: 'var(--m-pop)', transformOrigin: `${align} ${place?.up ? 'bottom' : 'top'}` }}
            className="m-pop m-scroll fixed z-[110] max-h-[60vh] overflow-y-auto rounded-2xl border border-mail-line bg-mail-card p-1.5" >
            {items.map((item) => (
              <button key={item.label} type="button" role={item.on === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={item.on} disabled={item.disabled} data-bare
                onClick={() => { close(true); item.onClick(); }}
                className={`flex min-h-[38px] w-full items-center gap-2.5 rounded-[10px] px-2.5 py-1.5 text-left text-[13.5px] transition-colors hover:bg-mail-select focus:bg-mail-select disabled:opacity-40 [@media(pointer:coarse)]:min-h-[46px] ${item.danger ? 'text-mail-bad' : 'text-mail-ink'} ${item.line ? 'mt-1 border-t border-mail-line' : ''}`}>
                {item.icon && <item.icon className="h-4 w-4 shrink-0 opacity-70" />}
                <span className="min-w-0 flex-1"><span className="block truncate">{item.label}</span>{item.hint && <span className="block truncate text-xs text-mail-mute">{item.hint}</span>}</span>
                {item.on && <Check className="h-4 w-4 shrink-0 text-mail-tint-ink" />}
              </button>
            ))}
          </div>
        </div>, document.body)}
    </>
  );
}

export function useMedia(query: string) {
  const [match, setMatch] = useState(false);
  useLayoutEffect(() => {
    const m = window.matchMedia(query);
    const update = () => setMatch(m.matches);
    update();
    m.addEventListener('change', update);
    return () => m.removeEventListener('change', update);
  }, [query]);
  return match;
}

/** A setting that is remembered in this browser. */
export function useSaved<T>(key: string, start: T): [T, (v: T) => void] {
  const [value, setValue] = useState(start);
  useLayoutEffect(() => {
    try { const s = localStorage.getItem(key); if (s !== null) setValue(JSON.parse(s)); } catch { /* storage blocked */ }
  }, [key]);
  const save = useCallback((v: T) => { setValue(v); try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage blocked */ } }, [key]);
  return [value, save];
}
