'use client';

import Link from 'next/link';
import { useState } from 'react';

/** One button, because mail scanners open links by themselves and must not unsubscribe anyone. */
export default function Unsubscribe({ token }: { token: string }) {
  const [step, setStep] = useState<'ask' | 'off' | 'on'>('ask');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const go = async (undo: boolean) => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/newsletter/unsubscribe?t=${encodeURIComponent(token)}${undo ? '&undo=1' : ''}`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'That did not work. Please try again.');
      setStep(undo ? 'on' : 'off');
    } catch (e) {
      setError(e instanceof Error && e.message !== 'Failed to fetch' ? e.message : 'You seem to be offline. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const text = {
    ask: ['Stop our newsletter?', 'You will not get wishes, news or offers from us by email. Mails about your own bookings will still reach you.'],
    off: ['You are unsubscribed', 'We will not send you wishes, news or offers any more. Mails about your own bookings will still reach you.'],
    on: ['You are back on the list', 'Good to have you back. We only write when there is something to say.'],
  }[step];

  return (
    <main className="flex min-h-[70svh] items-center justify-center bg-[#f4f2f8] px-4 py-24">
      <div className="w-full max-w-md rounded-[18px] bg-white p-7 text-center shadow-[0_0_0_1px_rgba(27,16,54,0.06),0_12px_32px_-18px_rgba(27,16,54,0.35)] sm:p-9">
        <h1 className="text-2xl font-bold tracking-tight text-[#1b1036]">{text[0]}</h1>
        <p role="status" className="mt-3 text-base leading-relaxed text-[#4a3d68]">{text[1]}</p>
        {error && <p role="alert" className="mt-4 text-sm font-medium text-red-700">{error}</p>}
        <div className="mt-6 flex flex-col items-center gap-3">
          {step === 'ask' && <button type="button" disabled={busy} onClick={() => go(false)} className="btn btn-primary min-h-[46px] w-full">{busy ? 'One moment' : 'Unsubscribe'}</button>}
          {step === 'off' && <button type="button" disabled={busy} onClick={() => go(true)} className="min-h-[44px] px-4 text-base font-semibold text-[#6d28d9] hover:underline">{busy ? 'One moment' : 'That was a mistake, subscribe me again'}</button>}
          <Link href="/trips" className="flex min-h-[44px] items-center px-4 text-base font-semibold text-[#6d28d9] hover:underline">See our trips</Link>
        </div>
      </div>
    </main>
  );
}
