'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { moneyOf } from '@/lib/booking-money';
import { rupees, type AdminTrip } from './TripCard';
import s from './trips.module.css';

export type TripQuestion = 'complete' | 'cancel' | 'remind' | 'delete';

interface Props {
  question: TripQuestion;
  trip: AdminTrip;
  onClose: () => void;
  /** The change went through: say so, and load the list again. */
  onDone: (message: string) => void;
}

const WORDS: Record<TripQuestion, { title: string; button: string; busy: string }> = {
  complete: { title: 'Mark as complete?', button: 'Mark complete', busy: 'Saving…' },
  cancel: { title: 'Cancel this trip?', button: 'Cancel trip', busy: 'Cancelling…' },
  remind: { title: 'Send a reminder now?', button: 'Send emails', busy: 'Sending…' },
  delete: { title: 'Delete this trip?', button: 'Delete trip', busy: 'Deleting…' },
};

interface Booked { total: number; confirmed: number; pending: number; received: number; due: number }

async function send(url: string, method: string, body?: object) {
  const response = await fetch(url, {
    method,
    headers: body && { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'That did not work. Please try again.');
  return data;
}

export function TripDialog({ question, trip, onClose, onDone }: Props) {
  const box = useRef<HTMLDialogElement>(null);
  const [closing, setClosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reason, setReason] = useState('');
  const [booked, setBooked] = useState<Booked>();

  const words = WORDS[question];
  const risky = question === 'cancel' || question === 'delete';
  const ready = question !== 'delete' || !!booked;

  useEffect(() => {
    const dialog = box.current!;
    if (!dialog.open) dialog.showModal();
  }, []);

  const close = useCallback(() => setClosing(true), []);
  useEffect(() => {
    if (!closing) return;
    const timer = setTimeout(onClose, 130);
    return () => clearTimeout(timer);
  }, [closing, onClose]);

  // Deleting also removes bookings, so show what is on the trip first.
  useEffect(() => {
    if (question !== 'delete') return;
    let left = false;
    send(`/api/admin/trips/${trip.id}`, 'GET').then((info) => {
      if (left) return;
      setBooked({
        total: info.metrics?.totalBookings || 0,
        confirmed: info.metrics?.confirmedBookings || 0,
        pending: info.metrics?.pendingBookings || 0,
        received: info.metrics?.totalRevenue || 0,
        due: (info.bookings || [])
          .filter((b: any) => !['cancelled', 'rejected', 'referred'].includes(b.booking_status) && !b.partner_id)
          .reduce((sum: number, b: any) => sum + moneyOf(b, info.trip).remaining, 0),
      });
    }).catch((e) => { if (!left) setError(e.message); });
    return () => { left = true; };
  }, [question, trip.id]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !ready) return;
    setBusy(true);
    setError('');
    const status = `/api/admin/trips/${trip.id}/status`;
    try {
      let message = '';
      if (question === 'remind') {
        message = (await send(`/api/admin/trips/${trip.id}/send-reminder`, 'POST')).message || 'Reminders sent';
      } else if (question === 'delete') {
        await send(`/api/admin/trips/${trip.id}${booked!.total > 0 ? '?force=true' : ''}`, 'DELETE');
        message = 'Trip deleted';
      } else if (question === 'complete') {
        await send(status, 'POST', { action: 'complete' });
        message = 'Trip marked as complete';
      } else {
        await send(status, 'POST', { action: 'cancel', reason: reason.trim() });
        message = 'Trip cancelled';
      }
      onDone(message);
      close();
    } catch (err: any) {
      setError(err.message);
      setBusy(false);
    }
  };

  return createPortal(
    <dialog
      ref={box}
      className={`font-sans ${s.dialog}`}
      data-closing={closing}
      aria-labelledby="trip-question"
      onCancel={(e) => { e.preventDefault(); if (!busy) close(); }}
      onClick={(e) => { if (e.target === box.current && !busy && !reason) close(); }}
    >
      <form onSubmit={submit}>
        <h2 id="trip-question">{words.title}</h2>
        <p className={s.which}>{trip.title}</p>

        {question === 'complete' && (
          <p className={s.say}>
            It stops taking bookings and moves to your completed trips.
            {trip.is_recurring && ' This trip runs on several dates, and all of them will close.'}
          </p>
        )}
        {question === 'remind' && (
          <p className={s.say}>Everyone confirmed or seat locked who has not travelled yet gets the email straight away.</p>
        )}
        {question === 'cancel' && (
          <>
            <p className={s.say}>New bookings stop. People who already booked are not told or refunded automatically.</p>
            <div className={s.input}>
              <label htmlFor="trip-reason">Reason (optional)</label>
              <textarea id="trip-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Heavy snow, roads closed" />
            </div>
          </>
        )}
        {question === 'delete' && (booked ? (
          booked.total > 0 ? (
            <>
              <dl>
                <div><dt>Bookings</dt><dd>{booked.total}</dd></div>
                <div><dt>Confirmed</dt><dd>{booked.confirmed}</dd></div>
                <div><dt>Pending or seat locked</dt><dd>{booked.pending}</dd></div>
                <div><dt>Money received</dt><dd>{rupees(booked.received)}</dd></div>
                <div><dt>Still to collect</dt><dd>{rupees(booked.due)}</dd></div>
              </dl>
              <p className={s.say}>Bookings with money paid can&apos;t be deleted: cancel or refund them first. If there are none, all bookings above are removed for good.</p>
            </>
          ) : <p className={s.say}>It has no bookings. This can&apos;t be undone.</p>
        ) : !error && <p className={s.say}>Checking its bookings…</p>)}

        {error && <p className={s.error} role="alert">{error}</p>}

        <div className={s.actions}>
          <button type="button" className="btn btn-secondary" onClick={close} disabled={busy}>{question === 'cancel' ? 'Keep trip' : 'Not now'}</button>
          <button type="submit" className={`btn ${risky ? 'bg-red-600 text-white hover:bg-red-700' : 'btn-primary'}`} disabled={busy || !ready} aria-busy={busy}>
            {busy ? words.busy : words.button}
          </button>
        </div>
      </form>
    </dialog>,
    document.body,
  );
}
