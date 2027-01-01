'use client';

import { Loader2, Pause, Play, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { LoadError, PanelSkeleton, btn } from '@/components/admin/settings/ui';
import type { Campaign } from '@/lib/newsletter/types';
import { message, news, people as count } from './api';

const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const WHO = { subscribers: 'Subscribers', users: 'Registered users', everyone: 'Everyone', birthday: 'Birthdays', selected: 'Chosen people' };

/** Every mail that was started, with live progress. */
export function SentTab() {
  const [list, setList] = useState<Campaign[] | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try { setList((await news<{ campaigns: Campaign[] }>('campaigns')).campaigns); setError(''); } catch (e) { setError(message(e)); }
  }, []);
  useEffect(() => void load(), [load]);
  const active = !!list?.some((c) => c.status === 'sending');
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => { if (!document.hidden) void load(); }, 3000);
    return () => clearInterval(timer);
  }, [active, load]);

  if (!list) return error ? <LoadError what="the sent mails" error={error} onRetry={load} /> : <PanelSkeleton />;
  if (!list.length) return <p className="rounded-2xl border border-slate-200 bg-white px-6 py-14 text-center text-sm text-slate-500">Nothing sent yet. Mails you send from here show up in this list.</p>;
  return (
    <>
      {error && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      <ul className="space-y-3">{list.map((c) => <Row key={c.id} c={c} reload={load} />)}</ul>
    </>
  );
}

function Row({ c, reload }: { c: Campaign; reload: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [failed, setFailed] = useState<{ email: string; error: string | null }[] | null>(null);
  const act = async (action: 'pause' | 'resume' | 'retry') => {
    setBusy(true);
    setError('');
    try { await news('campaigns', { method: 'PATCH', body: { id: c.id, action } }); setFailed(null); await reload(); } catch (e) { setError(message(e)); } finally { setBusy(false); }
  };
  const showFailed = async () => {
    if (failed) return setFailed(null);
    try { setFailed((await news<{ failed: { email: string; error: string | null }[] }>(`campaigns?failed=${c.id}`)).failed); } catch (e) { setError(message(e)); }
  };
  const over = c.total - c.waiting;
  return (
    <li className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="break-words text-[15px] font-semibold text-slate-950">{c.subject.replace(/,?\s*\{name\}/g, '')}</p>
          <p className="mt-0.5 text-[13px] text-slate-500">{when(c.created_at)}, {WHO[c.audience.group]}, from {c.from_email}</p>
        </div>
        <div className="flex shrink-0 gap-2">
          {c.status === 'sending' && <button type="button" disabled={busy} onClick={() => act('pause')} className={btn.secondary}><Pause className="h-4 w-4" aria-hidden /> Pause</button>}
          {c.status === 'paused' && <button type="button" disabled={busy} onClick={() => act('resume')} className={btn.primary}><Play className="h-4 w-4" aria-hidden /> Go on</button>}
          {c.status === 'done' && c.failed > 0 && <button type="button" disabled={busy} onClick={() => act('retry')} className={btn.secondary}><RotateCcw className="h-4 w-4" aria-hidden /> Try failed again</button>}
        </div>
      </div>
      {c.status !== 'done' && (
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={c.total} aria-valuenow={over} aria-label="Progress">
          <div className="h-full w-full origin-left rounded-full bg-purple-600 transition-transform duration-500" style={{ transform: `scaleX(${c.total ? over / c.total : 0})` }} />
        </div>
      )}
      <p role="status" className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-700">
        {c.status === 'sending' && <span className="inline-flex items-center gap-1.5 font-semibold text-purple-700"><Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden /> Sending</span>}
        {c.status === 'paused' && <span className="font-semibold text-amber-800">Paused</span>}
        <span>{c.status === 'done' ? `Sent to ${count(c.sent)}` : `${c.sent} of ${c.total} sent`}</span>
        {c.failed > 0 && <button type="button" onClick={showFailed} aria-expanded={!!failed} className="font-semibold text-red-700 underline underline-offset-2">{c.failed} not sent</button>}
        {c.skipped > 0 && <span className="text-slate-500">{c.skipped} unsubscribed in between</span>}
      </p>
      {c.problem && <p role="alert" className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm leading-relaxed text-amber-800">It stopped by itself: {c.problem.replace(/\.$/, '')}. Nobody gets it twice when you go on.</p>}
      {failed && <ul className="mt-3 max-h-64 space-y-2 overflow-y-auto rounded-xl bg-slate-50 p-3.5 text-sm">{failed.map((f) => <li key={f.email} className="break-words"><span className="font-semibold text-slate-900">{f.email}</span><span className="block text-[13px] text-slate-600">{f.error}</span></li>)}</ul>}
      {error && <p role="alert" className="mt-3 text-sm font-medium text-red-700">{error}</p>}
    </li>
  );
}
