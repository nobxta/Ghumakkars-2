'use client';

import Link from 'next/link';
import { useState } from 'react';
import { CONTACT } from '@/lib/contact';
import { MIN_PASSWORD } from '@/lib/b2b/validate';
import CodeStep from './CodeStep';
import { useSave } from './useSave';

/** The three forms a signed-out seller sees: log in, register, new password. */

const askLink = (text: string) => `${CONTACT.whatsappLink}?text=${encodeURIComponent(text)}`;
const linkStyle = 'font-semibold text-[#6d28d9] hover:underline underline-offset-4';

function useForm(url: string, extra: Record<string, string>, done: () => void) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const values = { ...Object.fromEntries(new FormData(e.currentTarget)), ...extra };
    setBusy(true);
    setError('');
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values) });
      if (res.ok) return done(); // stays busy until the next page is there
      setError((await res.json().catch(() => ({}))).error || 'Something went wrong. Please try again.');
    } catch {
      setError('No connection. Check your internet and try again.');
    }
    setBusy(false);
  };
  return { error, busy, onSubmit };
}

const Title = ({ children, text }: { children: React.ReactNode; text: string }) => (
  <>
    <h1 className="text-[28px] font-bold leading-tight tracking-[-0.03em] text-[#1b1036]">{children}</h1>
    <p className="mb-6 mt-1.5 text-[15px] text-[#625a75]">{text}</p>
  </>
);

const Problem = ({ text }: { text: string }) =>
  text ? <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-3 text-sm text-red-700">{text}</p> : null;

function Field({ label, hint, ...input }: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label className="field-label" htmlFor={input.name}>{label}</label>
      <input id={input.name} required className="field" {...input} />
      {hint && <p className="field-hint">{hint}</p>}
    </div>
  );
}

function PasswordField({ isNew = false }: { isNew?: boolean }) {
  const [shown, setShown] = useState(false);
  return (
    <div>
      <label className="field-label" htmlFor="password">{isNew ? 'Choose a password' : 'Password'}</label>
      <div className="relative">
        <input id="password" name="password" type={shown ? 'text' : 'password'} required minLength={isNew ? MIN_PASSWORD : undefined}
          autoComplete={isNew ? 'new-password' : 'current-password'} className="field !pr-16" />
        <button type="button" onClick={() => setShown(!shown)} aria-label={shown ? 'Hide password' : 'Show password'}
          className="absolute inset-y-0 right-0 px-3.5 text-sm font-semibold text-[#6d28d9]">{shown ? 'Hide' : 'Show'}</button>
      </div>
      {isNew && <p className="field-hint">At least {MIN_PASSWORD} characters.</p>}
    </div>
  );
}

const Submit = ({ busy, children, wait }: { busy: boolean; children: string; wait: string }) => (
  <button type="submit" disabled={busy} className="btn btn-primary btn-lg w-full">{busy ? wait : children}</button>
);

export function LoginForm({ passwordChanged }: { passwordChanged: boolean }) {
  const { error, busy, onSubmit } = useForm('/api/b2b/login', {}, () => { window.location.href = '/b2b'; });
  return (
    <>
      <Title text="See your bookings, prices and dates.">Seller login</Title>
      <form onSubmit={onSubmit} className="space-y-4">
        {passwordChanged && !error && <p className="rounded-xl bg-green-50 px-3.5 py-3 text-sm text-green-800">Your new password is saved. Log in with it now.</p>}
        <Problem text={error} />
        <Field label="Email" name="email" type="email" autoComplete="username" />
        <PasswordField />
        <Submit busy={busy} wait="Logging in…">Log in</Submit>
      </form>
      <p className="mt-6 text-sm leading-6 text-[#625a75]">
        Forgot your password? <a className={linkStyle} target="_blank" rel="noopener noreferrer" href={askLink('Hi Ghumakkars, I forgot my seller password. Please send me a new link.')}>Ask us for a new one</a><br />
        Want to sell our trips? <a className={linkStyle} target="_blank" rel="noopener noreferrer" href={askLink('Hi Ghumakkars, I want to sell your trips. Please send me a seller invite.')}>Ask for an invite</a>
      </p>
    </>
  );
}

/** First the form, then the code we mail to check the address. The form stays filled in underneath. */
export function JoinForm({ token }: { token: string }) {
  const { busy, error, save } = useSave();
  const [asked, setAsked] = useState<Record<string, FormDataEntryValue> | null>(null);
  const [code, setCode] = useState(false);
  const ask = async (values: Record<string, FormDataEntryValue>) => {
    const made = await save('join', 'POST', '/api/b2b/join', { ...values, token });
    if (made) { setAsked({ ...values, email: made.sent }); setCode(true); }
    return !!made;
  };
  const [opening, setOpening] = useState(false);
  const check = async (typed: string) => {
    if (!(await save('join', 'POST', '/api/b2b/join', { ...asked, token, code: typed }))) return;
    setOpening(true); // stays busy until the next page is there
    window.location.href = '/b2b';
  };
  return (
    <>
      <div hidden={code}>
        <Title text="Sell Ghumakkars trips at your own price.">Create your seller account</Title>
        <form onSubmit={(e) => { e.preventDefault(); ask(Object.fromEntries(new FormData(e.currentTarget))); }} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="First name" name="first_name" autoComplete="given-name" maxLength={60} />
            <Field label="Last name" name="last_name" autoComplete="family-name" maxLength={60} />
          </div>
          <Field label="Company name" name="company" autoComplete="organization" maxLength={120} />
          <Field label="Mobile number" name="phone" type="tel" inputMode="tel" autoComplete="tel" />
          <Field label="Email" name="email" type="email" autoComplete="email" hint="You will log in with this. We send a code to check it." />
          <Field label="GST number (optional)" name="gst_number" required={false} autoCapitalize="characters" maxLength={20} />
          <PasswordField isNew />
          <label className="flex cursor-pointer items-start gap-3 py-1 text-[15px] leading-6 text-[#3f3654]">
            <input type="checkbox" name="rules" value="yes" required className="mt-[3px] h-[18px] w-[18px] shrink-0 accent-[#6d28d9]" />
            <span>I agree to the <a className={linkStyle} href="/b2b/rules" target="_blank" rel="noopener">seller rules</a> and the <a className={linkStyle} href="/refund-policy" target="_blank" rel="noopener">refund policy</a>.</span>
          </label>
          <Problem text={code ? '' : error} />
          <Submit busy={!!busy} wait="Sending the code…">Continue</Submit>
        </form>
        <p className="mt-6 text-sm text-[#625a75]">Already have an account? <Link className={linkStyle} href="/b2b/login">Log in</Link></p>
      </div>
      {code && asked && (
        <>
          <h1 className="mb-1.5 text-[28px] font-bold leading-tight tracking-[-0.03em] text-[#1b1036]">Check your email</h1>
          <CodeStep email={String(asked.email)} busy={!!busy || opening} error={error} button="Create account" wait="Creating account…" onCode={check} onAgain={() => ask(asked)} onBack={() => setCode(false)} />
        </>
      )}
    </>
  );
}

export function ResetForm({ token }: { token: string }) {
  const { error, busy, onSubmit } = useForm('/api/b2b/reset', { token }, () => { window.location.href = '/b2b/login?changed=1'; });
  return (
    <>
      <Title text="This also logs you out on every device.">Set a new password</Title>
      <form onSubmit={onSubmit} className="space-y-4">
        <PasswordField isNew />
        <Problem text={error} />
        <Submit busy={busy} wait="Saving…">Save password</Submit>
      </form>
    </>
  );
}

/** An invite or password link that was used, has expired or was cancelled. */
export function DeadLink({ kind }: { kind: 'invite' | 'reset' }) {
  const what = kind === 'invite' ? 'invite' : 'password link';
  return (
    <>
      <Title text={`Each ${what} works once and only for a short time. Ask us and we’ll send a new one.`}>This link no longer works</Title>
      <a className="btn btn-primary btn-lg w-full" target="_blank" rel="noopener noreferrer" href={askLink(`Hi Ghumakkars, my seller ${what} no longer works. Please send me a new one.`)}>Ask on WhatsApp</a>
      <p className="mt-6 text-center text-sm"><Link className={linkStyle} href="/b2b/login">Go to login</Link></p>
    </>
  );
}
