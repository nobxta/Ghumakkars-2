'use client';

import { useId, useState } from 'react';
import { payText, readTerms, type PayTerms } from '@/lib/b2b/terms';
import { useAct } from './parts';
import s from './desk.module.css';

/** When a seller pays you, the seat lock and the limit. For everyone, or for one seller. */
export default function TermsForm({ terms, save, button = 'Save', onSaved, onCancel }: {
  terms: PayTerms; save: (terms: PayTerms) => Promise<unknown>; button?: string; onSaved?: () => void; onCancel?: () => void;
}) {
  const id = useId();
  const { busy, error, setError, act } = useAct();
  const [saved, setSaved] = useState(false);
  const [v, setV] = useState({
    when: terms.pay_when, days: String(terms.pay_days),
    lock: terms.seat_lock === null ? 'trip' : terms.seat_lock === 0 ? 'none' : 'own', lockAmount: terms.seat_lock ? String(terms.seat_lock) : '',
    limited: terms.unpaid_limit !== null, limit: terms.unpaid_limit === null ? '' : String(terms.unpaid_limit),
  });
  const set = (change: Partial<typeof v>) => { setSaved(false); setError(''); setV({ ...v, ...change }); };
  const read = readTerms({
    pay_when: v.when, pay_days: v.days, unpaid_limit: v.limited ? v.limit || NaN : null,
    seat_lock: v.lock === 'trip' ? null : v.lock === 'none' ? 0 : v.lockAmount || NaN,
  });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if ('error' in read) { setError(read.error); return; }
    if (await act(() => save(read.value))) { setSaved(true); onSaved?.(); }
  };
  return (
    <form onSubmit={submit} className={s.terms}>
      <div>
        <label className="field-label" htmlFor={`${id}when`}>Sellers pay you</label>
        <select id={`${id}when`} className="field" value={v.when} onChange={(e) => set({ when: e.target.value as PayTerms['pay_when'] })}>
          <option value="first">First, then you confirm</option>
          <option value="before_trip">Some days before the trip</option>
          <option value="after_booking">Some days after booking</option>
        </select>
      </div>
      {v.when !== 'first' && (
        <div>
          <label className="field-label" htmlFor={`${id}days`}>{v.when === 'before_trip' ? 'Days before the trip' : 'Days after booking'}</label>
          <input id={`${id}days`} className="field" type="number" inputMode="numeric" min={1} max={90} required value={v.days} onChange={(e) => set({ days: e.target.value })} />
        </div>
      )}
      <div data-start>
        <label className="field-label" htmlFor={`${id}lock`}>Seat lock, never returned</label>
        <select id={`${id}lock`} className="field" value={v.lock} onChange={(e) => set({ lock: e.target.value })}>
          <option value="trip">Seat lock price of each trip</option>
          <option value="own">My own amount</option>
          <option value="none">No seat lock</option>
        </select>
      </div>
      {v.lock === 'own' && (
        <div>
          <label className="field-label" htmlFor={`${id}amount`}>For each traveller (₹)</label>
          <input id={`${id}amount`} className="field" type="number" inputMode="decimal" min={1} step="any" required value={v.lockAmount} onChange={(e) => set({ lockAmount: e.target.value })} />
        </div>
      )}
      <div data-start>
        <label className="field-label" htmlFor={`${id}limited`}>A seller may owe you</label>
        <select id={`${id}limited`} className="field" value={v.limited ? 'yes' : 'no'} onChange={(e) => set({ limited: e.target.value === 'yes' })}>
          <option value="yes">Up to an amount</option>
          <option value="no">Any amount</option>
        </select>
      </div>
      {v.limited && (
        <div>
          <label className="field-label" htmlFor={`${id}limit`}>The most (₹)</label>
          <input id={`${id}limit`} className="field" type="number" inputMode="decimal" min={1} step="any" required value={v.limit} onChange={(e) => set({ limit: e.target.value })} />
        </div>
      )}
      {!('error' in read) && <p className={s.reads}>Sellers read: “{payText(read.value)}”</p>}
      {error && <p role="alert" className={`${s.problem} ${s.whole}`}>{error}</p>}
      <div className={s.buttons}>
        <button type="submit" disabled={busy} className="btn btn-primary">{busy ? 'Saving…' : button}</button>
        {onCancel && <button type="button" disabled={busy} onClick={onCancel} className="btn btn-secondary">Not now</button>}
        {saved && !busy && <p role="status" className={s.fine}>Saved.</p>}
      </div>
    </form>
  );
}
