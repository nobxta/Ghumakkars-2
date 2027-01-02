'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Ban, CheckCircle2, ExternalLink, Eye, EyeOff, Mail, Trash2, type LucideIcon } from 'lucide-react';
import { isOver, tripStatus, type AdminTrip } from './TripCard';
import type { TripQuestion } from './TripDialog';
import s from './trips.module.css';

interface Props {
  trip: AdminTrip;
  button: HTMLElement;
  onClose: () => void;
  onAsk: (question: TripQuestion) => void;
  onVisibility: (show: boolean) => void;
}

/** On a computer. Only what this trip's status allows. Drawn on the page itself, so no card can cut it off. */
export function TripMenu({ trip, button, onClose, onAsk, onVisibility }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ top: number; left: number }>();
  const [closing, setClosing] = useState(false);

  const status = tripStatus(trip);
  const running = status === 'active' || status === 'ongoing';
  const over = isOver(status);
  const shown = trip.show_on_user_side !== false;

  const close = useCallback((refocus = false) => {
    setClosing(true);
    if (refocus) button.focus();
  }, [button]);

  useEffect(() => {
    if (!closing) return;
    const timer = setTimeout(onClose, 110);
    return () => clearTimeout(timer);
  }, [closing, onClose]);

  useLayoutEffect(() => {
    const menu = box.current!;
    const at = button.getBoundingClientRect();
    const floor = window.innerHeight - (window.innerWidth < 768 ? 72 : 8); // the phone's bottom bar
    const below = at.bottom + 6;
    const top = below + menu.offsetHeight <= floor ? below : Math.max(8, at.top - 6 - menu.offsetHeight);
    setPlace({ top, left: Math.max(8, Math.min(at.right - menu.offsetWidth, window.innerWidth - menu.offsetWidth - 8)) });
  }, [button]);

  // Once it is placed: a hidden menu can't take the focus.
  useEffect(() => {
    if (place) box.current?.querySelector<HTMLElement>('a, button')?.focus({ preventScroll: true });
  }, [place]);

  useEffect(() => {
    const away = (e: Event) => {
      const target = e.target as Node;
      if (!box.current?.contains(target) && !button.contains(target)) close();
    };
    const gone = () => close();
    document.addEventListener('pointerdown', away);
    window.addEventListener('scroll', gone, { passive: true });
    window.addEventListener('resize', gone);
    return () => {
      document.removeEventListener('pointerdown', away);
      window.removeEventListener('scroll', gone);
      window.removeEventListener('resize', gone);
    };
  }, [button, close]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault();
      close(true);
      return;
    }
    const items = Array.from(box.current!.querySelectorAll<HTMLElement>('a, button'));
    const now = items.indexOf(document.activeElement as HTMLElement);
    const next = { ArrowDown: now + 1, ArrowUp: now - 1, Home: 0, End: items.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    items[(next + items.length) % items.length].focus();
  };

  const item = (Icon: LucideIcon, label: string, run: () => void, risky = false) => (
    <button type="button" role="menuitem" className={`no-min-touch ${risky ? s.risky : ''}`} onClick={() => { close(true); run(); }}><Icon aria-hidden />{label}</button>
  );

  return createPortal(
    <div
      ref={box}
      role="menu"
      aria-label={trip.title}
      className={`font-sans ${s.menu}`}
      data-closing={closing}
      style={place || { visibility: 'hidden', top: 0, left: 0 }}
      onKeyDown={onKeyDown}
    >
      {running && <a role="menuitem" href={`/trips/${trip.slug || trip.id}`} target="_blank" rel="noopener" onClick={() => close()}><ExternalLink aria-hidden />See it on the website</a>}
      {running && item(Mail, 'Send reminder email', () => onAsk('remind'))}
      {running && item(CheckCircle2, 'Mark as complete', () => onAsk('complete'))}
      {over && item(shown ? EyeOff : Eye, shown ? 'Hide from the website' : 'Show on the website', () => onVisibility(!shown))}
      {(running || over) && <hr />}
      {status !== 'completed' && status !== 'cancelled' && item(Ban, 'Cancel trip', () => onAsk('cancel'), true)}
      {item(Trash2, 'Delete trip', () => onAsk('delete'), true)}
    </div>,
    document.body,
  );
}
