'use client';

import { useState } from 'react';
import { useSave } from './useSave';
import s from './b2b.module.css';

export default function TicketChoice({ initial, company }: { initial: boolean; company: string }) {
  const [choice, setChoice] = useState(initial);
  const [saved, setSaved] = useState(false);
  const { busy, error, save } = useSave();
  const pick = async (value: boolean) => {
    if (value === choice) return;
    setChoice(value);
    setSaved(false);
    if (await save('tickets', 'PATCH', '/api/b2b/profile', { send_tickets: value })) setSaved(true);
    else setChoice(!value);
  };
  const option = (value: boolean, title: string, text: string, sample: React.ReactNode) => (
    <label className={s.choice}>
      <div className={s.sample} aria-hidden><div>{sample}</div></div>
      <span>
        <input type="radio" name="send_tickets" checked={choice === value} onChange={() => pick(value)} />
        <span><b>{title}</b>{text}</span>
      </span>
    </label>
  );
  return (
    <fieldset disabled={!!busy} className="min-w-0">
      <legend className="sr-only">Who sends the ticket?</legend>
      <div className={s.choices}>
        {option(true, 'Ghumakkars sends it', 'The lead traveller gets it from us on WhatsApp and email. It shows your company name and what they paid you.',
          <><i>Trip ticket <small>PDF</small></i><p>You booked with {company}. Your ticket is attached.</p></>)}
        {option(false, 'I send my own', 'We never message your customer. You get an email when a booking is confirmed, and can download our ticket on its page.',
          <><p style={{ padding: '4px 6px 10px' }}>To {company}: the booking is confirmed.</p><i className={s.plain}>Download ticket</i></>)}
      </div>
      <div aria-live="polite">{error ? <p className={s.problem}>{error}</p> : saved && <p className={s.fine}>Saved. It counts for every booking we confirm from now on.</p>}</div>
    </fieldset>
  );
}
