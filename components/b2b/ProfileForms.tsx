'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Seller } from '@/lib/b2b/auth';
import { MIN_PASSWORD } from '@/lib/b2b/validate';
import { useSave } from './useSave';
import s from './b2b.module.css';

function Field({ label, hint, id, ...input }: { label: string; hint?: string; id: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label className="field-label" htmlFor={id}>{label}</label>
      <input id={id} name={id} required className="field" {...input} />
      {hint && <p className="field-hint">{hint}</p>}
    </div>
  );
}

const Result = ({ error, saved, text }: { error: string; saved: boolean; text: string }) => (
  <div aria-live="polite">{error ? <p className={s.problem}>{error}</p> : saved && <p className={s.fine}>{text}</p>}</div>
);

export function DetailsForm({ seller }: { seller: Seller }) {
  const router = useRouter();
  const { busy, error, save } = useSave();
  const [saved, setSaved] = useState(false);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaved(false);
    if (!(await save('details', 'PATCH', '/api/b2b/profile', Object.fromEntries(new FormData(e.currentTarget))))) return;
    setSaved(true);
    router.refresh(); // the company name is in the top bar too
  };
  return (
    <form onSubmit={submit} onChange={() => setSaved(false)} className={s.card}>
      <div className={s.fields}>
        <Field label="First name" id="first_name" defaultValue={seller.first_name} autoComplete="given-name" maxLength={60} />
        <Field label="Last name" id="last_name" defaultValue={seller.last_name} autoComplete="family-name" maxLength={60} />
        <Field label="Company name" id="company" defaultValue={seller.company} autoComplete="organization" maxLength={120} hint="Travellers see this on their ticket." />
        <Field label="Mobile number" id="phone" defaultValue={seller.phone} type="tel" inputMode="tel" autoComplete="tel" maxLength={20} />
        <Field label="GST number (optional)" id="gst_number" defaultValue={seller.gst_number ?? ''} required={false} autoCapitalize="characters" maxLength={20} />
      </div>
      <Result error={error} saved={saved} text="Your details are saved." />
      <button type="submit" disabled={!!busy} className="btn btn-primary mt-6">{busy ? 'Saving…' : 'Save details'}</button>
    </form>
  );
}

export function PasswordForm() {
  const { busy, error, save } = useSave();
  const [saved, setSaved] = useState(false);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    setSaved(false);
    if (!(await save('password', 'POST', '/api/b2b/password', Object.fromEntries(new FormData(form))))) return;
    form.reset();
    setSaved(true);
  };
  return (
    <form onSubmit={submit} className={s.card}>
      <div className={s.fields}>
        <Field label="Current password" id="current" type="password" autoComplete="current-password" />
        <Field label="New password" id="password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD} hint={`At least ${MIN_PASSWORD} characters.`} />
      </div>
      <Result error={error} saved={saved} text="Your new password is saved. Other devices are logged out." />
      <button type="submit" disabled={!!busy} className="btn btn-secondary mt-6">{busy ? 'Saving…' : 'Change password'}</button>
    </form>
  );
}
