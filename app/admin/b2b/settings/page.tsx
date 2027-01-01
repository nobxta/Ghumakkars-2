'use client';

import Link from 'next/link';
import { useState } from 'react';
import CopyButton from '@/components/b2b/CopyButton';
import { useAct } from '@/components/admin/b2b/parts';
import { Head, useDesk } from '@/components/admin/b2b/Shell';
import TermsForm from '@/components/admin/b2b/Terms';
import { send } from '@/components/admin/b2b/types';
import s from '@/components/admin/b2b/desk.module.css';
import type { B2BSettings as Settings } from '@/lib/b2b/settings';

const DAYS = [0, 1, 2, 3, 5, 7, 10, 15, 30];

export default function B2BSettings() {
  const { data: { settings, pay_to, sellers } } = useDesk();
  const own = sellers.filter((x) => x.terms).length;
  const { busy, error, act } = useAct();
  const [saved, setSaved] = useState(false);
  const save = async (change: Partial<Settings>) => {
    setSaved(false);
    if (await act(() => send('PATCH', '/api/admin/b2b/settings', change))) setSaved(true);
  };
  const site = typeof window === 'undefined' ? '' : window.location.origin;
  const flip = (key: 'bookings_open' | 'auto_confirm', title: string, on: string, off: string) => (
    <li>
      <div><b id={key}>{title}</b><small>{settings[key] ? on : off}</small></div>
      <button type="button" role="switch" aria-checked={settings[key]} aria-labelledby={key} disabled={busy} onClick={() => save({ [key]: !settings[key] })} className="switch"><span /></button>
    </li>
  );
  return (
    <>
      <Head title="Settings" />
      <div className={s.section}>
        <div><h2>Bookings</h2><p>These count for all sellers, in their panel and in the API.</p></div>
        <div className={s.card}>
          <ul className={s.lines}>
            {flip('bookings_open', 'Take new seller bookings', 'Sellers can book your trips.', 'Paused. Sellers can log in and look, but not book.')}
            {flip('auto_confirm', 'Confirm bookings automatically', 'A new booking is confirmed at once and the ticket goes out. When a seller has to pay first, it still waits for you.', 'A new booking waits until you press Confirm.')}
            <li>
              <div><label htmlFor="close-days"><b>Stop booking before a trip leaves</b></label><small>Later dates stay open.</small></div>
              <select id="close-days" className="field" disabled={busy} value={settings.close_days} onChange={(e) => save({ close_days: Number(e.target.value) })}>
                {DAYS.map((d) => <option key={d} value={d}>{d === 0 ? 'On the day' : d === 1 ? '1 day before' : `${d} days before`}</option>)}
              </select>
            </li>
          </ul>
          <div aria-live="polite">{error ? <p className={s.problem}>{error}</p> : saved && !busy && <p className={s.fine}>Saved.</p>}</div>
        </div>
      </div>
      <div className={s.section}>
        <div><h2>When sellers pay you</h2><p>A change counts for new bookings. You can give one seller their own terms on their page{own ? `. ${own} ${own === 1 ? 'seller has' : 'sellers have'} their own` : ''}.</p></div>
        <div className={s.card}><TermsForm terms={settings} save={(terms) => send('PATCH', '/api/admin/b2b/settings', { terms })} /></div>
      </div>
      <div className={s.section}>
        <div><h2>How sellers pay you</h2><p>Sellers see this on every booking that isn’t paid.</p></div>
        <div className={s.card}>
          <ul className={s.lines}>
            <li>
              <div><b>{pay_to ? pay_to.upi_id : 'No UPI yet'}</b><small>{pay_to ? `UPI, in the name of ${pay_to.name}. The code has the amount filled in.` : 'Sellers can’t see where to pay. Add a UPI in the main admin.'}</small></div>
              <Link href="/admin/settings?tab=payment" className="btn btn-secondary">{pay_to ? 'Change' : 'Add UPI'}</Link>
            </li>
          </ul>
          <TextForm name="pay_note" label="Bank details or a note (optional)" value={settings.pay_note} hint="Shown under the UPI code." />
        </div>
      </div>
      <div className={s.section}>
        <div><h2>Your own rules</h2><p>They come at the end of the <a href="/b2b/rules" target="_blank" rel="noopener" className={s.inline}>seller rules</a>. Every seller agrees to those when they join.</p></div>
        <div className={s.card}><TextForm name="extra_rules" label="One rule on each line (optional)" value={settings.extra_rules} /></div>
      </div>
      <div className={s.section}>
        <div><h2>Links for sellers</h2><p>To join, a seller needs an invite link from you. These are for sellers who have joined.</p></div>
        <div className={s.card}>
          <ul className={s.lines}>
            {[['Seller login', '/b2b/login'], ['API guide for their developer', '/b2b/docs'], ['Seller rules', '/b2b/rules']].map(([title, path]) => (
              <li key={path}>
                <div><b>{title}</b><small><a href={path} target="_blank" rel="noopener">{site.replace(/^https?:\/\//, '')}{path}</a></small></div>
                <CopyButton text={site + path} />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}

function TextForm({ name, label, value, hint }: { name: 'pay_note' | 'extra_rules'; label: string; value: string | null; hint?: string }) {
  const { busy, error, act } = useAct();
  const [text, setText] = useState(value || '');
  const [saved, setSaved] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await act(() => send('PATCH', '/api/admin/b2b/settings', { [name]: text }))) setSaved(true);
  };
  return (
    <form onSubmit={submit} className={s.text}>
      <label className="field-label" htmlFor={name}>{label}</label>
      <textarea id={name} className="field" rows={4} maxLength={2000} value={text} onChange={(e) => { setSaved(false); setText(e.target.value); }} />
      {hint && <p className="field-hint">{hint}</p>}
      {error && <p role="alert" className={s.problem}>{error}</p>}
      <div className={s.buttons}>
        <button type="submit" disabled={busy || text.trim() === (value || '')} className="btn btn-primary">{busy ? 'Saving…' : 'Save'}</button>
        {saved && !busy && <p role="status" className={s.fine}>Saved.</p>}
      </div>
    </form>
  );
}
