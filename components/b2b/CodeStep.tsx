'use client';

import { useEffect, useState } from 'react';

const WAIT = 30;

/** Types the code we mailed. `onCode` checks it, `onAgain` sends a new one and says whether that worked. */
export default function CodeStep({ email, busy, error, button, wait, onCode, onAgain, onBack }: {
  email: string; busy: boolean; error: string; button: string; wait: string; onCode: (code: string) => void; onAgain: () => Promise<boolean>; onBack: () => void;
}) {
  const [code, setCode] = useState('');
  const [left, setLeft] = useState(WAIT);
  const [again, setAgain] = useState(false);
  useEffect(() => {
    if (!left) return;
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  const resend = async () => { if (await onAgain()) { setCode(''); setAgain(true); setLeft(WAIT); } };
  return (
    <form onSubmit={(e) => { e.preventDefault(); onCode(code); }}>
      <p className="mb-5 text-[15px] leading-6 text-[#625a75]">We sent a 6-digit code to <b className="break-words font-semibold text-[#1b1036]">{email}</b>. It works for 10 minutes.</p>
      <label className="field-label" htmlFor="code">Code</label>
      <input id="code" className="field !text-center !text-2xl font-bold !tracking-[0.35em] tabular-nums" required autoFocus inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" title="6 digits" maxLength={6}
        value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
      {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-3.5 py-3 text-sm text-red-700">{error}</p>}
      <button type="submit" disabled={busy || code.length < 6} className="btn btn-primary btn-lg mt-5 w-full">{busy ? wait : button}</button>
      <div className="mt-4 flex flex-wrap justify-between gap-x-4 text-sm">
        <button type="button" onClick={onBack} disabled={busy} className="min-h-[44px] font-semibold text-[#6d28d9] hover:underline">Change the email</button>
        <button type="button" onClick={resend} disabled={busy || left > 0} className="min-h-[44px] font-semibold text-[#6d28d9] hover:underline disabled:font-normal disabled:text-[#625a75] disabled:no-underline">
          {left > 0 ? `${again ? 'Sent again. ' : ''}New code in ${left} s` : 'Send a new code'}
        </button>
      </div>
    </form>
  );
}
