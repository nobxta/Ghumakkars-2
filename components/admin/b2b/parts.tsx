'use client';

import Link from 'next/link';
import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import SafeImage from '@/components/SafeImage';
import type { B2BStatus } from '@/lib/b2b/bookings';
import { rupees } from '@/lib/b2b/money';
import { nextPayment } from '@/lib/b2b/terms';
import { IMG } from '@/lib/image';
import { formatDeparture, toDateString } from '@/lib/recurrence';
import { todayInIndia } from '@/lib/trip-dates';
import { useDesk } from './Shell';
import { send, type AdminB2BBooking, type B2BSeller } from './types';
import s from './desk.module.css';

export const STATUS_TEXT: Record<B2BStatus, string> = { waiting: 'Waiting for you', confirmed: 'Confirmed', completed: 'Completed', cancelled: 'Cancelled' };
export const Status = ({ status }: { status: B2BStatus }) => <span className={`${s.status} ${s[status]}`}>{STATUS_TEXT[status]}</span>;

/** "Asha Rao and 2 more" */
export const people = (b: Pick<AdminB2BBooking, 'travellers'>) => b.travellers[0].name + (b.travellers.length > 1 ? ` and ${b.travellers.length - 1} more` : '');
export const many = (n: number, one: string, more = `${one}s`) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : more}`;

const initials = (name: string) => name.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).slice(0, 2).map((w) => Array.from(w)[0]).join('').toUpperCase();

/** The seller's own wordmark on white, or the first letters of their name. */
export function Mark({ seller, large }: { seller: Pick<B2BSeller, 'id' | 'company' | 'has_wordmark'>; large?: boolean }) {
  return (
    <span className={`${s.mark} ${large ? s.large : ''}`} data-letters={!seller.has_wordmark || undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {seller.has_wordmark ? <img src={`/api/admin/b2b/sellers/${seller.id}/wordmark`} alt="" /> : <b aria-hidden>{initials(seller.company)}</b>}
    </span>
  );
}

/** Runs one action at a time and keeps its problem to show. */
export function useAct() {
  const { reload } = useDesk();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const act = async (work: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    setError('');
    try {
      await work();
      await reload();
      return true;
    } catch (e: any) {
      setError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, act };
}

/** "Are you sure?" in the page's own look. Put it on the page while the question is open. */
export function Ask({ title, text, yes, wait, no = 'Not now', danger, busy, error, onYes, onNo, children }: {
  title: string; text: string; yes: string; wait: string; no?: string; danger?: boolean; busy: boolean; error?: string; onYes: () => void; onNo: () => void; children?: React.ReactNode;
}) {
  const box = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = box.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);
  const leave = () => { if (!busy) onNo(); };
  return (
    <dialog ref={box} className={s.ask} aria-labelledby="ask-title"
      onCancel={(e) => { e.preventDefault(); leave(); }} onClick={(e) => { if (e.target === box.current) leave(); }}>
      <form onSubmit={(e) => { e.preventDefault(); onYes(); }}>
        <h2 id="ask-title">{title}</h2>
        <p>{text}</p>
        {children}
        {error && <p role="alert" className={s.problem}>{error}</p>}
        <div className={s.answers}>
          <button type="button" onClick={leave} disabled={busy} className="btn btn-secondary">{no}</button>
          <button type="submit" disabled={busy} className={`btn ${danger ? s.danger : 'btn-primary'}`}>{busy ? wait : yes}</button>
        </div>
      </form>
    </dialog>
  );
}

/** Confirm and Cancel of one booking, each with its question. */
export function Decide({ b, only }: { b: AdminB2BBooking; only?: 'confirm' }) {
  const { data } = useDesk();
  const { busy, error, setError, act } = useAct();
  const [open, setOpen] = useState<'' | 'confirm' | 'cancel'>('');
  const [reason, setReason] = useState('');
  const seller = data.sellers.find((x) => x.id === b.account_id);
  const show = (what: 'confirm' | 'cancel') => { setError(''); setReason(''); setOpen(what); };
  const status = async (body: Record<string, unknown>) => {
    if (await act(() => send('POST', `/api/admin/bookings/${b.id}/manage`, { action: 'set_status', ...body }))) setOpen('');
  };
  return (
    <>
      {b.status === 'waiting' && <button type="button" onClick={() => show('confirm')} className={`btn btn-primary ${only ? 'btn-sm' : ''}`}>Confirm</button>}
      {!only && (b.status === 'waiting' || b.status === 'confirmed') && <button type="button" onClick={() => show('cancel')} className={`btn btn-secondary ${s.red}`}>Cancel booking</button>}
      {open === 'confirm' && (
        <Ask title={`Confirm ${b.travellers[0].name}’s booking?`} yes="Confirm booking" wait="Confirming…" busy={busy} error={error} onNo={() => setOpen('')} onYes={() => status({ status: 'confirmed' })}
          text={`${b.due > 0 ? `${b.company} still owes you ${rupees(b.due)}. ` : ''}${seller?.send_tickets ? 'The traveller gets the ticket on WhatsApp and email.' : `${b.company} sends the ticket.`}`} />
      )}
      {open === 'cancel' && (
        <Ask title={`Cancel ${b.travellers[0].name}’s booking?`} yes="Cancel booking" wait="Cancelling…" no="Keep it" danger busy={busy} error={error} onNo={() => setOpen('')}
          onYes={() => status({ status: 'cancelled', confirm: true, reason: reason.trim() || undefined })} text={`The seats are free again, and ${b.company} gets an email.`}>
          <label className="field-label mt-4" htmlFor="cancel-reason">Reason for the seller (optional)</label>
          <input id="cancel-reason" className="field" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Ask>
      )}
    </>
  );
}

export function BookingRows({ bookings, seller = true }: { bookings: AdminB2BBooking[]; seller?: boolean }) {
  const today = toDateString(todayInIndia());
  return (
    <ul className={`${s.rows} ${seller ? s.withSeller : ''}`}>
      {bookings.map((b) => (
        <li key={b.id} className={b.status === 'cancelled' ? s.gone : undefined}>
          <span className={s.photo}>{b.image && <SafeImage src={IMG.cardThumb(b.image)} alt="" hideParent={false} />}</span>
          <Link href={`/admin/b2b/bookings/${b.id}`} className={s.name}>{people(b)}</Link>
          <span className={s.what}>{b.trip.title}{b.departure_date && <small>{formatDeparture(b.departure_date)}</small>}</span>
          {seller && <span className={s.who}>{b.company}</span>}
          <Status status={b.status} />
          <span className={s.sum}>
            <b>{rupees(b.total)}</b>
            <small className={b.due > 0 ? s.owed : undefined}>{b.due > 0 ? `${rupees(b.due)} ${nextPayment(b, today)?.late ? 'late' : 'to collect'}` : b.status === 'cancelled' ? (b.paid > 0 ? `${rupees(b.paid)} was paid` : 'Nothing paid') : 'Paid'}</small>
          </span>
          <span className={s.next}>{b.status === 'waiting' ? <Decide b={b} only="confirm" /> : <ChevronRight aria-hidden />}</span>
        </li>
      ))}
    </ul>
  );
}
