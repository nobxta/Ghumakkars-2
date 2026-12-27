'use client';

import { useState } from 'react';
import { Banknote, Check, Copy, ExternalLink, Loader2, Mail, MessageCircle, Phone, Trash2, X } from 'lucide-react';
import Link from 'next/link';
import { motion } from 'motion/react';
import {
  type Booking, bookingStatus, commissionAmount, customerName, departureDate, fmtDate, fmtMoney, hasPendingTransaction, isReferralBooking, methodLabel,
  optionLabel, partnerLabel, partnerMoney, paymentState, pickup, rejectionReasons, statusLabel, titleCase,
} from '@/lib/admin-bookings';
import { moneyOf } from '@/lib/booking-money';
import { useAdminLive } from '@/components/admin/live/AdminLiveProvider';
import { V2 } from './nav';
import { EXPO, Avatar, Field, Sheet, Tag, type Tone, plural } from './ui';

export const toneOf = (status: string): Tone =>
  ['paid', 'confirmed', 'verified'].includes(status) ? 'good'
    : ['partial', 'seat_locked', 'remaining_submitted', 'pending', 'pending_verification', 'unpaid'].includes(status) ? 'warn'
      : ['failed', 'rejected', 'cancelled', 'refunded', 'partially_refunded'].includes(status) ? 'bad'
        : ['on_trip', 'completed', 'referred'].includes(status) ? 'info' : undefined;

/** What is left to collect. Nothing is due on a cancelled or rejected booking. */
export const dueOn = (b: Booking) => { const r = moneyOf(b).remaining; return r > 0.5 && !['cancelled', 'rejected'].includes(b.booking_status) ? r : 0; };
export const isCashPending = (b: Booking) => b.payment_mode === 'cash' && ['cash_pending', 'pending_cash'].includes(String(b.payment_status));
export const phoneOf = (b: Booking) => String(b.primary_passenger_phone || b.profiles?.phone || '').replace(/[^\d+]/g, '');
export const whatsapp = (phone: string) => { const d = phone.replace(/\D/g, ''); return 'https://wa.me/' + (d.length === 10 ? '91' + d : d); };

/** What happened when an admin action finished. Errors stay in the dialog, so nothing typed is lost. */
function useAction(done: (message: string) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (work: () => Promise<string | void>) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try { const message = await work(); if (message) done(message); } catch (e: any) { setError(e.message || 'Something went wrong. Try again.'); } finally { setBusy(false); }
  };
  return { busy, error, run };
}
const post = async (url: string, body: unknown) => {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'The change could not be saved');
};
const Problem = ({ text }: { text: string }) => (text ? <p role="alert" className="v2-note" data-tone="bad">{text}</p> : null);

function Money({ b }: { b: Booking }) {
  const m = moneyOf(b);
  return (
    <div className="v2-well rounded-[16px] p-4">
      <div className="grid grid-cols-3 gap-2">
        {([['Total', m.owed], ['Paid', m.paid], ['Due', dueOn(b)]] as const).map(([k, v]) => (
          <div key={k} className="min-w-0"><span className="v2-muted block text-[12px] font-semibold">{k}</span><b className="block truncate text-[17px] font-semibold tracking-[-.02em]" style={k === 'Due' && v > 0 ? { color: 'var(--v-warn)' } : undefined}>{fmtMoney(v)}</b></div>
        ))}
      </div>
      <span className="v2-meter mt-3"><i style={{ width: `${m.owed > 0 ? Math.min(100, (m.paid / m.owed) * 100) : 0}%` }} /></span>
    </div>
  );
}

type DialogProps = { booking: Booking; onClose: () => void; onDone: (message: string) => void };

export function ReviewPayment({ booking, onClose, onDone }: DialogProps) {
  const txns: any[] = booking.payment_transactions || [];
  const waiting = txns.filter((t) => t.payment_status === 'pending');
  const [id, setId] = useState(waiting[0]?.id);
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('fake_payment');
  const { busy, error, run } = useAction(onDone);
  const decide = (status: 'verified' | 'rejected') => run(async () => {
    await post('/api/admin/bookings/review-payment-transaction', {
      transactionId: id, status, reviewNotes: note || null,
      rejectionReason: status === 'rejected' ? rejectionReasons.find((r) => r.value === reason)?.label || reason : null,
    });
    return status === 'verified' ? 'Payment verified.' : 'Payment rejected.';
  });
  return (
    <Sheet open dialog width={520} busy={busy} title="Review payment" sub={`${customerName(booking)} · #${booking.id.slice(0, 8)}`} onClose={onClose} footer={
      <>
        <button type="button" className="v2-btn" disabled={busy || !id} onClick={() => decide('rejected')} style={{ color: 'var(--v-down)' }}><X size={16} />Reject</button>
        <button type="button" className="v2-btn good" disabled={busy || !id} onClick={() => decide('verified')}>{busy ? <Loader2 size={16} className="v2-spin" /> : <Check size={16} />}Verify payment</button>
      </>
    }>
      <Money b={booking} />
      <div className="grid gap-2" role="radiogroup" aria-label="Payment to review">
        {waiting.map((t) => (
          <button key={t.id} type="button" role="radio" aria-checked={t.id === id} onClick={() => setId(t.id)} className="flex items-start justify-between gap-3 rounded-[16px] p-3.5 text-left" style={{ boxShadow: `inset 0 0 0 ${t.id === id ? '1.5px var(--v-text)' : '1px var(--v-line-2)'}` }}>
            <span className="min-w-0"><b className="block truncate font-semibold">{t.transaction_id || 'No transaction ID'}</b><span className="v2-faint block text-[12.5px]">{methodLabel({ payment_mode: t.payment_mode })} · {titleCase(t.payment_type || 'payment')} · {fmtDate(t.created_at, true)}</span></span>
            <b className="font-semibold">{fmtMoney(t.amount)}</b>
          </button>
        ))}
        {!waiting.length && <p className="v2-muted">No payment is waiting for review.</p>}
      </div>
      <Field label="Note (optional)"><textarea className="v2-input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <Field label="Reason, if you reject"><select className="v2-input" value={reason} onChange={(e) => setReason(e.target.value)}>{rejectionReasons.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</select></Field>
      <Problem text={error} />
    </Sheet>
  );
}

export function RecordCash({ booking, onClose, onDone }: DialogProps) {
  const due = moneyOf(booking).remaining;
  const [amount, setAmount] = useState(due > 0 ? String(due) : '');
  const [note, setNote] = useState('');
  const { busy, error, run } = useAction(onDone);
  const save = () => run(async () => {
    if (!(parseFloat(amount) > 0)) throw new Error('Enter the amount you received.');
    await post('/api/admin/bookings/approve-cash-payment', { bookingId: booking.id, amountPaid: parseFloat(amount), notes: note || null });
    return 'Cash payment recorded.';
  });
  return (
    <Sheet open dialog busy={busy} title="Record cash payment" sub={`${customerName(booking)} · #${booking.id.slice(0, 8)}`} onClose={onClose}
      footer={<button type="button" className="v2-btn good" disabled={busy} onClick={save}>{busy ? <Loader2 size={16} className="v2-spin" /> : <Banknote size={16} />}Record payment</button>}>
      <Money b={booking} />
      <Field label="Amount received (₹)"><input className="v2-input" type="number" inputMode="decimal" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
      <Field label="Note (optional)"><textarea className="v2-input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Who collected it" /></Field>
      <Problem text={error} />
    </Sheet>
  );
}

export function DeleteBooking({ booking, onClose, onDone }: DialogProps) {
  // Set once the server says money was paid; deleting then needs the word DELETE.
  const [held, setHeld] = useState<number | null>(null);
  const [typed, setTyped] = useState('');
  const { busy, error, run } = useAction(onDone);
  const sure = held === null || typed.trim().toUpperCase() === 'DELETE';
  const remove = () => run(async () => {
    if (!sure) return;
    const res = await fetch(`/api/admin/bookings/${booking.id}${held === null ? '' : '?confirm=paid'}`, { method: 'DELETE' });
    const json = await res.json().catch(() => ({}));
    if (res.status === 409 && json.code === 'HAS_PAYMENTS' && held === null) { setHeld(Number(json.held) || 0); return; }
    if (!res.ok) throw new Error(json.error || 'The booking could not be deleted');
    return held === null ? 'Booking deleted.' : 'Booking deleted. A copy of its payments is kept in the activity log.';
  });
  return (
    <Sheet open dialog busy={busy} title="Delete this booking?" onClose={onClose} footer={
      <>
        <button type="button" className="v2-btn" disabled={busy} onClick={onClose}>Keep booking</button>
        <button type="button" className="v2-btn bad" disabled={busy || !sure} onClick={remove}>{busy ? <Loader2 size={16} className="v2-spin" /> : <Trash2 size={16} />}{held === null ? 'Delete' : 'Delete anyway'}</button>
      </>
    }>
      <p>Booking <b>#{booking.id.slice(0, 8)}</b> for <b>{customerName(booking)}</b> will be removed. This can&apos;t be undone.</p>
      {held !== null && (
        <>
          <p className="v2-note !block" data-tone="bad"><b className="block">This booking has {fmtMoney(held)} paid.</b><span className="font-medium">Deleting removes its payment records from the website. The money stays in your account, so refund it there if it should go back. Cancelling the booking is usually the better choice.</span></p>
          <Field label="Type DELETE to confirm"><input autoFocus className="v2-input" autoComplete="off" autoCapitalize="characters" value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') remove(); }} /></Field>
        </>
      )}
      <Problem text={error} />
    </Sheet>
  );
}

const STEPS = [['pending', 'Booked'], ['seat_locked', 'Seat locked'], ['confirmed', 'Confirmed'], ['on_trip', 'On trip'], ['completed', 'Completed']];

export function BookingSheet({ booking: b, onClose, onReview, onCash, onDelete }: { booking: Booking | null; onClose: () => void; onReview: () => void; onCash: () => void; onDelete: () => void }) {
  const { toast } = useAdminLive();
  if (!b) return <Sheet open={false} onClose={onClose} title="">{null}</Sheet>;
  const status = bookingStatus(b), pay = paymentState(b), phone = phoneOf(b), email = b.primary_passenger_email || b.profiles?.email;
  const at = STEPS.findIndex(([s]) => s === (status === 'remaining_submitted' ? 'seat_locked' : status));
  const partner = isReferralBooking(b) ? partnerMoney(b) : null;
  const margin = partner ? commissionAmount(b) : null;
  const facts: [string, React.ReactNode][] = [
    ['Trip', b.trip_id ? <Link className="v2-link !text-[13.5px]" href={'/admin/trips/' + b.trip_id}>{b.trips?.title || b.trips?.destination || 'Trip'}</Link> : 'Not set'],
    ['Departure', fmtDate(departureDate(b))], ['Travellers', plural(Number(b.number_of_participants) || 1, 'person', 'people')],
    ...(pickup(b) ? [['Pickup', pickup(b)] as [string, React.ReactNode]] : []), ['Payment option', optionLabel(b)], ['Paid by', methodLabel(b)],
    ...(b.coupon_code ? [['Coupon', b.coupon_code] as [string, React.ReactNode]] : []), ['Booked', fmtDate(b.created_at, true)],
  ];
  const txns = [...(b.payment_transactions || [])].sort((x: any, y: any) => Date.parse(y.created_at || 0) - Date.parse(x.created_at || 0));
  const copy = () => navigator.clipboard.writeText(b.id).then(() => toast('Booking ID copied'), () => toast('Could not copy the booking ID', 'error'));
  return (
    <Sheet open onClose={onClose} title={customerName(b)} sub={<button type="button" className="inline-flex items-center gap-1.5 hover:underline" onClick={copy}>#{b.id.slice(0, 8)}<Copy size={12} /></button>} footer={
      <>
        <button type="button" className="v2-btn ghost icon mr-auto" onClick={onDelete} aria-label="Delete booking" title="Delete booking"><Trash2 size={17} /></button>
        <Link href={'/admin/bookings/' + b.id} className="v2-btn">Full booking<ExternalLink size={15} /></Link>
        {hasPendingTransaction(b) ? <button type="button" className="v2-btn ink" onClick={onReview}>Review payment</button> : isCashPending(b) && <button type="button" className="v2-btn ink" onClick={onCash}>Record cash</button>}
      </>
    }>
      <div className="flex flex-wrap gap-2"><Tag tone={toneOf(status)}>{statusLabel(status, 'booking')}</Tag><Tag tone={toneOf(pay)}>{statusLabel(pay)}</Tag>{partner && <Tag tone="info">{partnerLabel(b)}</Tag>}{b.is_offline_booking && <Tag>Offline</Tag>}</div>
      {at >= 0 && (
        <ol className="relative grid grid-cols-5" aria-label={`Progress: ${STEPS[at][1]}`}>
          <span className="v2-well absolute left-[10%] right-[10%] top-[13px] h-[3px] rounded-full" aria-hidden="true"><motion.span className="block h-full origin-left rounded-full" style={{ background: 'var(--v-primary)' }} initial={{ scaleX: 0 }} animate={{ scaleX: at / 4 }} transition={{ duration: 0.8, ease: EXPO, delay: 0.25 }} /></span>
          {STEPS.map(([s, label], i) => (
            <li key={s} aria-current={i === at ? 'step' : undefined} className="relative grid justify-items-center gap-1.5 text-center text-[11px]">
              <span className="grid h-7 w-7 place-items-center rounded-full text-[11px] font-bold" style={i <= at ? { background: 'var(--v-pill)', color: 'var(--v-on-pill)' } : { background: 'var(--v-float)', boxShadow: 'inset 0 0 0 1.5px var(--v-line-2)', color: 'var(--v-faint)' }}>{i <= at ? <Check size={14} strokeWidth={2.6} /> : i + 1}</span>
              <span className={i === at ? 'font-semibold' : 'v2-faint'}>{label}</span>
            </li>
          ))}
        </ol>
      )}
      <Money b={b} />
      <div className="flex items-center gap-3">
        <Avatar name={customerName(b)} size={42} />
        <div className="min-w-0 flex-1"><p className="truncate font-semibold">{phone || 'No phone number'}</p><p className="v2-faint truncate text-[12.5px]">{email || 'No email'}</p></div>
        {phone && <><a className="v2-btn icon sm" href={'tel:' + phone} aria-label="Call" title="Call"><Phone size={15} /></a><a className="v2-btn icon sm" href={whatsapp(phone)} target="_blank" rel="noreferrer" aria-label="WhatsApp" title="WhatsApp"><MessageCircle size={15} /></a></>}
        {email && <a className="v2-btn icon sm" href={'mailto:' + email} aria-label="Email" title="Email"><Mail size={15} /></a>}
      </div>
      <dl className="v2-dl">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {partner && (
        <section><h3 className="v2-h mb-2">Partner</h3>
          <dl className="v2-dl">
            <div><dt>Your margin</dt><dd>{margin === null ? 'Not recorded' : fmtMoney(margin)}</dd></div>
            <div><dt>Settlement</dt><dd>{partner.state === 'untracked' ? 'Not tracked' : partner.state === 'they_owe' ? `Partner owes you ${fmtMoney(-partner.balance)}` : partner.state === 'we_owe' ? `You owe partner ${fmtMoney(partner.balance)}` : 'Settled'}</dd></div>
          </dl>
        </section>
      )}
      <section><h3 className="v2-h mb-1">Payments</h3>
        {!txns.length && <p className="v2-muted text-[13px]">No payments recorded yet.</p>}
        <ul className="v2-list">
          {txns.map((t: any) => (
            <li key={t.id} className="flex items-start justify-between gap-3 py-2.5">
              <span className="min-w-0"><b className="block font-semibold">{fmtMoney(t.amount)}</b><span className="v2-faint block truncate text-[12.5px]">{methodLabel({ payment_mode: t.payment_mode })} · {fmtDate(t.created_at, true)}</span>{t.transaction_id && <span className="v2-faint block break-all text-[12px]">{t.transaction_id}</span>}{t.rejection_reason && <span className="block text-[12.5px]" style={{ color: 'var(--v-down)' }}>{t.rejection_reason}</span>}</span>
              <Tag tone={toneOf(t.payment_status)}>{statusLabel(t.payment_status)}</Tag>
            </li>
          ))}
        </ul>
      </section>
      {b.user_id && <Link className="v2-link justify-self-start" href={`${V2}/users?open=${b.user_id}`}>See this customer</Link>}
    </Sheet>
  );
}
