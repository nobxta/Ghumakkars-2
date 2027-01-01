'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { rupees } from '@/lib/b2b/money';
import { readCustomerPayment } from '@/lib/b2b/validate';
import { useSave } from './useSave';
import s from './b2b.module.css';

/** What the customer pays the seller, and what the ticket will say about it. */
export function PaymentFields({ price, paid, onPrice, onPaid }: { price: string; paid: string; onPrice: (v: string) => void; onPaid: (v: string) => void }) {
  const read = price && paid ? readCustomerPayment({ customer_price: price, customer_paid: paid }, true) : null;
  const value = read && 'value' in read ? read.value : null;
  const due = value ? value.customer_price! - value.customer_paid! : 0;
  return (
    <>
      <div className={s.fields}>
        <div>
          <label className="field-label" htmlFor="customer-price">Total price for the customer (₹)</label>
          <input id="customer-price" className="field" required inputMode="decimal" autoComplete="off" maxLength={14} value={price} onChange={(e) => onPrice(e.target.value)} />
        </div>
        <div>
          <label className="field-label" htmlFor="customer-paid">Paid so far (₹)</label>
          <input id="customer-paid" className="field" required inputMode="decimal" autoComplete="off" maxLength={14} value={paid} onChange={(e) => onPaid(e.target.value)} />
        </div>
      </div>
      <p className="field-hint" aria-live="polite">
        {read && 'error' in read ? read.error
          : !value ? 'Both amounts are printed on the ticket. What you pay us is never shown.'
            : due <= 0 ? 'The ticket will say: Paid in full.'
              : value.customer_paid ? `The ticket will say: Seat locked, balance ${rupees(due)}.` : `The ticket will say: Not paid yet, balance ${rupees(due)}.`}
      </p>
    </>
  );
}

/** On the page of a booking: the customer paid more, or the price changed. */
export default function CustomerPayment({ id, price, paid, hasTicket }: { id: string; price: number | null; paid: number | null; hasTicket: boolean }) {
  const router = useRouter();
  const [now, setNow] = useState({ price: price?.toString() ?? '', paid: paid?.toString() ?? '' });
  const [saved, setSaved] = useState(false);
  const { busy, error, save } = useSave();
  const change = (part: Partial<typeof now>) => { setNow((n) => ({ ...n, ...part })); setSaved(false); };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(await save('payment', 'PATCH', `/api/b2b/bookings/${id}`, { customer_price: now.price, customer_paid: now.paid }))) return;
    setSaved(true);
    router.refresh();
  };
  return (
    <form onSubmit={submit}>
      <PaymentFields price={now.price} paid={now.paid} onPrice={(v) => change({ price: v })} onPaid={(v) => change({ paid: v })} />
      {error && <p role="alert" className={s.problem}>{error}</p>}
      <button type="submit" disabled={!!busy} className="btn btn-secondary mt-4">{busy ? 'Saving…' : 'Save payment'}</button>
      <p role="status" className="field-hint">{saved && (hasTicket ? 'Saved. Download the ticket again and send it to your customer.' : 'Saved. It will be on the ticket.')}</p>
    </form>
  );
}
