'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import CodeStep from './CodeStep';
import { useSave } from './useSave';
import s from './b2b.module.css';

/** The email a seller logs in with. A new one counts only after the code we send there. */
export default function EmailForm({ now }: { now: string }) {
  const router = useRouter();
  const { busy, error, save } = useSave();
  const [asked, setAsked] = useState<{ email: string; current: string } | null>(null);
  const [step, setStep] = useState<'' | 'form' | 'code' | 'saved'>('');
  const ask = async (values: { email: string; current: string }) => {
    const made = await save('email', 'POST', '/api/b2b/email', values);
    if (made) { setAsked({ email: made.sent, current: values.current }); setStep('code'); }
    return !!made;
  };
  const check = async (code: string) => {
    if (!(await save('email', 'POST', '/api/b2b/email', { email: asked!.email, code }))) return;
    setStep('saved');
    router.refresh();
  };
  if (step === 'code' && asked) {
    return (
      <div className={s.card}><div className="max-w-[420px]">
        <CodeStep email={asked.email} busy={!!busy} error={error} button="Change email" wait="Checking…" onCode={check} onAgain={() => ask(asked)} onBack={() => setStep('form')} />
      </div></div>
    );
  }
  if (step !== 'form') {
    return (
      <div className={s.card}>
        <div className={s.row}>
          <p className={s.fixed}>{now}</p>
          <button type="button" onClick={() => setStep('form')} className="btn btn-secondary">Change</button>
        </div>
        {step === 'saved' && <p role="status" className={s.fine}>Saved. Log in with this email from now on.</p>}
      </div>
    );
  }
  return (
    <form className={s.card} onSubmit={(e) => { e.preventDefault(); ask(Object.fromEntries(new FormData(e.currentTarget)) as any); }}>
      <div className={s.fields}>
        <div>
          <label className="field-label" htmlFor="new-email">New email</label>
          <input id="new-email" name="email" type="email" className="field" required maxLength={200} autoComplete="email" defaultValue={asked?.email} autoFocus />
        </div>
        <div>
          <label className="field-label" htmlFor="email-password">Your password</label>
          <input id="email-password" name="current" type="password" className="field" required autoComplete="current-password" />
        </div>
      </div>
      {error && <p role="alert" className={s.problem}>{error}</p>}
      <div className="mt-6 flex gap-2.5">
        <button type="submit" disabled={!!busy} className="btn btn-primary">{busy ? 'Sending…' : 'Send code'}</button>
        <button type="button" disabled={!!busy} onClick={() => setStep('')} className="btn btn-secondary">Not now</button>
      </div>
    </form>
  );
}
