import { MessageCircle } from 'lucide-react';
import { CONTACT } from '@/lib/contact';
import { rupees } from '@/lib/b2b/money';
import { upiLink, upiQr, type PayTo } from '@/lib/b2b/pay';
import type { NextPayment } from '@/lib/b2b/terms';
import { formatDeparture } from '@/lib/recurrence';
import CopyButton from './CopyButton';
import s from './b2b.module.css';

/** What to pay next for one booking, and how: a code with the amount and booking number filled in. */
export default async function PayUs({ next, due, payBy, bookingRef, company, waiting, to, note }: {
  next: NextPayment; due: number; payBy: string | null; bookingRef: string; company: string; waiting: boolean; to: PayTo | null; note: string | null;
}) {
  const link = to && upiLink(to, next.amount, `Ghumakkars ${bookingRef}`);
  const qr = link && await upiQr(link);
  const told = `${CONTACT.whatsappLink}?text=${encodeURIComponent(`Hi Ghumakkars, ${company} paid ${rupees(next.amount)} for booking ${bookingRef}. Payment reference: `)}`;
  const rest = due - next.amount;
  return (
    <div className={s.pay} id="pay">
      <p className={next.late ? s.owed : undefined}>{next.late ? 'This payment is late' : next.lock ? 'Pay the seat lock now' : next.by ? `Pay by ${formatDeparture(next.by)}` : 'Pay now'}</p>
      <strong>{rupees(next.amount)}</strong>
      <small>{next.lock ? `It is never returned. The other ${rupees(rest)} by ${formatDeparture(payBy!)}.` : waiting && !payBy ? 'We confirm the booking after your payment.' : ''}</small>
      {link && qr && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt={`UPI code to pay ${rupees(next.amount)}`} width={180} height={180} />
          <a href={link} className={`btn btn-primary w-full ${s.phone}`}>Pay in a UPI app</a>
          <div className={s.upi}><div><small>{to.name}</small><b>{to.upi_id}</b></div><CopyButton text={to.upi_id} /></div>
        </>
      )}
      {note && <p className={s.bank}>{note}</p>}
      <a href={told} target="_blank" rel="noopener noreferrer" className="btn btn-secondary w-full"><MessageCircle aria-hidden />{link || note ? 'Tell us you paid' : 'Ask us how to pay'}</a>
    </div>
  );
}
