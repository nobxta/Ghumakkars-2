'use client';

import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { Ban, CheckCircle2, ExternalLink, Eye, EyeOff, Mail, Pencil, Share2, Star, Ticket, Trash2, type LucideIcon } from 'lucide-react';
import { isOver, placeLine, tripPhoto, tripStatus, type AdminTrip } from './TripCard';
import type { TripQuestion } from './TripDialog';
import s from './trips.module.css';

interface Props {
  trip: AdminTrip;
  onClose: () => void;
  onAsk: (question: TripQuestion) => void;
  onStar: () => void;
  onBookings: () => void;
  onVisibility: (show: boolean) => void;
}

/** Everything that can be done with a trip, on a phone. Slides up, and can be pulled back down. */
export function TripSheet({ trip, onClose, onAsk, onStar, onBookings, onVisibility }: Props) {
  const sheet = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const pull = useRef<{ y: number; at: number; by: number }>();
  const next = useRef<() => void>();
  const [closing, setClosing] = useState(false);

  const status = tripStatus(trip);
  const running = status === 'active' || status === 'ongoing';
  const over = isOver(status);
  const shown = trip.show_on_user_side !== false;
  const photo = tripPhoto(trip, 160);
  const link = `/trips/${trip.slug || trip.id}`;

  useEffect(() => {
    const dialog = sheet.current!;
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    if (!dialog.open) dialog.showModal();
    title.current?.focus();
    return () => { document.body.style.overflow = overflow; };
  }, []);

  /** Slide away first, then do the rest. */
  const leave = useCallback((then?: () => void) => {
    next.current = then;
    setClosing(true);
  }, []);
  useEffect(() => {
    if (!closing) return;
    const timer = setTimeout(() => { onClose(); next.current?.(); }, 200);
    return () => clearTimeout(timer);
  }, [closing, onClose]);

  const onPullStart = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pull.current = { y: e.clientY, at: e.timeStamp, by: 0 };
  };
  const onPull = (e: PointerEvent<HTMLDivElement>) => {
    if (!pull.current) return;
    pull.current.by = Math.max(0, e.clientY - pull.current.y);
    sheet.current!.style.transition = 'none';
    sheet.current!.style.transform = `translateY(${pull.current.by}px)`;
  };
  const onPullEnd = (e: PointerEvent<HTMLDivElement>) => {
    const p = pull.current;
    pull.current = undefined;
    if (!p) return;
    sheet.current!.style.transition = '';
    const flick = p.by > 24 && p.by / Math.max(1, e.timeStamp - p.at) > 0.5;
    if (e.type === 'pointerup' && (p.by > 110 || flick)) leave();
    else sheet.current!.style.transform = '';
  };

  const row = (Icon: LucideIcon, label: string, run: () => void, risky = false) => (
    <button type="button" className={`no-min-touch ${s.row} ${risky ? s.risky : ''}`} onClick={() => leave(run)}><Icon aria-hidden />{label}</button>
  );
  const toggle = (Icon: LucideIcon, label: ReactNode, on: boolean, run: () => void) => (
    <button type="button" role="switch" aria-checked={on} className={`no-min-touch ${s.row}`} onClick={run}>
      <Icon aria-hidden />{label}
      <span className="switch" aria-checked={on} aria-hidden><span /></span>
    </button>
  );

  return createPortal(
    <dialog
      ref={sheet}
      className={`font-sans ${s.sheet}`}
      data-closing={closing}
      aria-labelledby="trip-sheet"
      onCancel={(e) => { e.preventDefault(); leave(); }}
      onClick={(e) => { if (e.target === sheet.current) leave(); }}
    >
      <div className={s.grip} onPointerDown={onPullStart} onPointerMove={onPull} onPointerUp={onPullEnd} onPointerCancel={onPullEnd}>
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {photo && <img src={photo} alt="" draggable={false} />}
          <div className="min-w-0">
            <h2 id="trip-sheet" ref={title} tabIndex={-1}>{trip.title}</h2>
            <p>{placeLine(trip)}</p>
          </div>
        </div>
      </div>

      <div className={s.rows}>
        {!over && toggle(Ticket, running ? 'Taking bookings' : 'Take bookings when live', !trip.booking_disabled, onBookings)}
        {toggle(Star, 'Show first on the trips page', !!trip.is_featured, onStar)}
      </div>
      <div className={s.rows}>
        <Link href={`/admin/trips/edit/${trip.id}`} className={s.row}><Pencil aria-hidden />Edit trip</Link>
        {running && <a href={link} target="_blank" rel="noopener" className={s.row} onClick={() => leave()}><ExternalLink aria-hidden />See it on the website</a>}
        {running && typeof navigator !== 'undefined' && !!navigator.share && (
          <button
            type="button"
            className={`no-min-touch ${s.row}`}
            onClick={() => navigator.share({ title: trip.title, url: location.origin + link }).catch(() => { /* closed without sharing */ })}
          ><Share2 aria-hidden />Share trip</button>
        )}
        {running && row(Mail, 'Send reminder email', () => onAsk('remind'))}
        {running && row(CheckCircle2, 'Mark as complete', () => onAsk('complete'))}
        {over && row(shown ? EyeOff : Eye, shown ? 'Hide from the website' : 'Show on the website', () => onVisibility(!shown))}
      </div>
      <div className={s.rows}>
        {status !== 'completed' && status !== 'cancelled' && row(Ban, 'Cancel trip', () => onAsk('cancel'), true)}
        {row(Trash2, 'Delete trip', () => onAsk('delete'), true)}
      </div>
    </dialog>,
    document.body,
  );
}
