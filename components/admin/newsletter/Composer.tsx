'use client';

import { ArrowLeft, Check, Eye, Loader2, Monitor, RotateCcw, Send, Smartphone } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Field, Section, Sheet, btn, inputCls, textareaCls } from '@/components/admin/settings/ui';
import { choosePeople, GMAIL_LIMIT_KB, MAX_TRIPS, SENDERS, type Audience, type TemplateInfo, type Words } from '@/lib/newsletter/types';
import { message, news, people as count, type Drawn, type Setup } from './api';
import { AudiencePicker } from './AudiencePicker';
import { DesignPicture, MailFrame } from './MailPicture';

interface Draft { design: string; words: Words; tripIds: string[]; audience: Audience; from: string }

// Unsent work survives a reload. Ticked people are left out: an old list must not be sent by mistake.
const KEY = 'ghumakkars-newsletter-';
const recall = (id: string): Partial<Draft> => { try { return JSON.parse(sessionStorage.getItem(KEY + id) || '{}'); } catch { return {}; } };
const keep = (id: string, d: Draft | null) => { try { if (d) sessionStorage.setItem(KEY + id, JSON.stringify({ ...d, audience: undefined })); else sessionStorage.removeItem(KEY + id); } catch { /* private window */ } };

const LAST_TO = 'ghumakkars-test-email-to';
const lastTo = () => { try { return localStorage.getItem(LAST_TO) || ''; } catch { return ''; } };

export function Composer({ template, setup, onBack, onSent, onListChanged }: {
  template: TemplateInfo; setup: Setup; onBack: () => void; onSent: () => void; onListChanged: () => void;
}) {
  const fresh = useMemo<Draft>(() => ({
    design: template.designs[0].id, words: template.words, tripIds: [],
    audience: { group: template.id === 'birthday' ? 'birthday' : 'users', birthday: 'today', emails: [], repeat: false },
    from: SENDERS[template.id === 'offer' ? 1 : 0].email,
  }), [template]);
  const [draft, setDraft] = useState<Draft>(() => {
    const old = recall(template.id);
    return {
      ...fresh, ...old, audience: fresh.audience,
      design: template.designs.find((d) => d.id === old.design)?.id || fresh.design,
      words: { ...fresh.words, ...old.words },
      tripIds: (old.tripIds || []).filter((id) => setup.trips.some((t) => t.id === id)),
    };
  });
  const change = (part: Partial<Draft>) => setDraft((d) => ({ ...d, ...part }));
  const word = (key: keyof Words) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft((d) => ({ ...d, words: { ...d.words, [key]: e.target.value } }));
  const w = draft.words;
  const edited = JSON.stringify(w) !== JSON.stringify(template.words) || draft.tripIds.length > 0;
  useEffect(() => keep(template.id, edited || draft.design !== fresh.design ? draft : null), [draft, edited, fresh.design, template.id]);

  const { send } = useMemo(() => choosePeople(setup.people, draft.audience, template.id, setup.today), [setup, draft.audience, template.id]);
  const first = (send.length ? send : setup.people).find((p) => p.first)?.first || 'traveller';

  // The preview is drawn by the server with the same code that sends the mail.
  const [drawn, setDrawn] = useState<Drawn | null>(null);
  const [drawError, setDrawError] = useState('');
  const mail = useMemo(() => ({ template: template.id, design: draft.design, words: draft.words, tripIds: draft.tripIds, from: draft.from, first }), [template.id, draft.design, draft.words, draft.tripIds, draft.from, first]);
  const quick = useRef(true);
  useEffect(() => {
    const stop = new AbortController();
    const timer = setTimeout(async () => {
      quick.current = false;
      try {
        setDrawn(await news<Drawn>('preview', { method: 'POST', body: mail, signal: stop.signal }));
        setDrawError('');
      } catch (e) {
        if (!stop.signal.aborted) setDrawError(message(e));
      }
    }, quick.current ? 0 : 300);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [mail]);

  const [phone, setPhone] = useState(false);
  const [sheet, setSheet] = useState<null | 'preview' | 'send'>(null);
  const close = useCallback(() => setSheet(null), []);

  const [to, setTo] = useState(() => lastTo() || setup.me);
  const [testing, setTesting] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const test = async (e: React.FormEvent) => {
    e.preventDefault();
    setTesting(true);
    setNote(null);
    try {
      const r = await news<{ to: string }>('test', { method: 'POST', body: { ...mail, to, first: setup.people.find((p) => p.email === to.trim().toLowerCase())?.first || first } });
      try { localStorage.setItem(LAST_TO, r.to); } catch { /* private window */ }
      setNote({ text: `Test sent to ${r.to}. Look in the spam folder too.` });
    } catch (e) {
      setNote({ text: message(e), bad: true });
    } finally {
      setTesting(false);
    }
  };

  const [starting, setStarting] = useState(false);
  const [refused, setRefused] = useState('');
  const start = async () => {
    setStarting(true);
    setRefused('');
    try {
      await news('campaigns', { method: 'POST', body: { ...mail, audience: draft.audience, expected: send.length } });
      keep(template.id, null);
      onSent();
    } catch (e) {
      setRefused(message(e));
      setStarting(false);
      onListChanged();
    }
  };

  const view = (is: boolean, label: string, Icon: React.ElementType) => (
    <button type="button" aria-pressed={phone === is} onClick={() => setPhone(is)}
      className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-purple-100 ${phone === is ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}>
      <Icon className="h-4 w-4" aria-hidden /> {label}
    </button>
  );
  const preview = (frame: string) => (
    <>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-900">{drawn?.subject || 'No subject yet'}</p>
          <p className="truncate text-[13px] text-slate-500">{w.preheader.replaceAll('{name}', first) || 'No line next to the subject'}</p>
        </div>
        <div className="flex shrink-0 rounded-xl bg-slate-100 p-1">{view(false, 'Computer', Monitor)}{view(true, 'Phone', Smartphone)}</div>
      </div>
      {drawError && <p role="alert" className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{drawError}</p>}
      {drawn ? <MailFrame key={String(phone)} html={drawn.html} width={phone ? 375 : 640} title="Preview of the mail" className={`${frame} rounded-xl border border-slate-200 ${phone ? 'mx-auto w-[375px] max-w-full' : 'w-full'}`} />
        : <div className={`${frame} w-full animate-pulse rounded-xl bg-slate-100`} />}
    </>
  );

  const group = { subscribers: 'your subscribers', users: 'all registered users', everyone: 'all registered users and subscribers', birthday: 'people with a birthday', selected: 'the people you ticked' }[draft.audience.group];
  const problem = drawn?.problem || null;
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <button type="button" onClick={onBack} className="-ml-2 inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-purple-100">
            <ArrowLeft className="h-4 w-4" aria-hidden /> All mails
          </button>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950">{template.name}</h1>
        </div>
        <button type="button" onClick={() => setSheet('preview')} className={`${btn.secondary} xl:hidden`}><Eye className="h-4 w-4" aria-hidden /> Preview</button>
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-5">
          {template.designs.length > 1 && (
            <Section title="Design">
              <div role="radiogroup" aria-label="Design" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {template.designs.map((d) => {
                  const on = draft.design === d.id;
                  return (
                    <button key={d.id} type="button" role="radio" aria-checked={on} onClick={() => change({ design: d.id })} title={d.about}
                      className={`min-w-0 overflow-hidden rounded-xl border bg-white text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-purple-200 ${on ? 'border-purple-600 ring-1 ring-purple-600' : 'border-slate-200 hover:border-slate-300'}`}>
                      <DesignPicture template={template.id} design={d.id} className="aspect-[5/4] w-full" />
                      <span className="flex items-center justify-between gap-2 border-t border-slate-100 px-3 py-2 text-sm font-semibold text-slate-900">{d.name}{on && <Check className="h-4 w-4 shrink-0 text-purple-700" strokeWidth={3} aria-hidden />}</span>
                    </button>
                  );
                })}
              </div>
            </Section>
          )}

          <Section title="Words" description="{name} becomes the first name of each person. Put **two stars** around words to make them bold."
            action={edited && <button type="button" onClick={() => { if (confirm('Put the standard words back? Your changes here are lost.')) change({ words: template.words, tripIds: [] }); }} className={btn.secondary}><RotateCcw className="h-4 w-4" aria-hidden /> Start again</button>}>
            <div className="space-y-4">
              <Field label="Subject" htmlFor="n-subject" hint="Phones show about the first 40 letters."><input id="n-subject" value={w.subject} onChange={word('subject')} maxLength={150} className={inputCls} /></Field>
              <Field label="Line next to the subject" htmlFor="n-pre" hint="The grey text people see in their inbox before they open the mail."><input id="n-pre" value={w.preheader} onChange={word('preheader')} maxLength={200} className={inputCls} /></Field>
              <Field label="Heading" htmlFor="n-title"><input id="n-title" value={w.title} onChange={word('title')} maxLength={120} className={inputCls} /></Field>
              <Field label="Message" htmlFor="n-body" hint="An empty line starts a new paragraph."><textarea id="n-body" value={w.body} onChange={word('body')} maxLength={6000} rows={8} className={textareaCls} /></Field>
              {template.id === 'offer' && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Offer code" htmlFor="n-code" hint="Must already exist in Coupon Studio."><input id="n-code" value={w.code} onChange={word('code')} maxLength={40} autoComplete="off" className={inputCls} /></Field>
                  <Field label="Line under the code" htmlFor="n-note" hint="For example until when it works."><input id="n-note" value={w.codeNote} onChange={word('codeNote')} maxLength={120} className={inputCls} /></Field>
                </div>
              )}
              <Field label="Heading of the box" htmlFor="n-box"><input id="n-box" value={w.boxTitle} onChange={word('boxTitle')} maxLength={120} className={inputCls} /></Field>
              <Field label="Points in the box" htmlFor="n-lines" hint="One per line. Leave it empty and the box is not shown."><textarea id="n-lines" value={w.boxLines} onChange={word('boxLines')} maxLength={2000} rows={4} className={textareaCls} /></Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Button" htmlFor="n-btn" hint="Empty means no button."><input id="n-btn" value={w.button} onChange={word('button')} maxLength={40} className={inputCls} /></Field>
                <Field label="Button opens" htmlFor="n-url"><input id="n-url" type="url" value={w.buttonUrl} onChange={word('buttonUrl')} maxLength={500} placeholder="https://www.ghumakkars.in/trips" className={inputCls} /></Field>
              </div>
              <Field label="Signed by" htmlFor="n-sign"><input id="n-sign" value={w.sign} onChange={word('sign')} maxLength={200} className={inputCls} /></Field>
            </div>
          </Section>

          {setup.trips.length > 0 && (
            <Section title="Trips in this mail" description={`Optional, up to ${MAX_TRIPS}. Shown with photo, price and a link.`}>
              <ul className="grid gap-2 sm:grid-cols-2">
                {setup.trips.map((t) => {
                  const at = draft.tripIds.indexOf(t.id), full = at < 0 && draft.tripIds.length >= MAX_TRIPS;
                  return (
                    <li key={t.id} className="min-w-0">
                      <button type="button" role="checkbox" aria-checked={at >= 0} disabled={full} onClick={() => change({ tripIds: at >= 0 ? draft.tripIds.filter((id) => id !== t.id) : [...draft.tripIds, t.id] })}
                        className={`flex min-h-[56px] w-full items-center gap-3 rounded-xl border px-3 py-2 text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-purple-200 disabled:opacity-45 ${at >= 0 ? 'border-purple-600 bg-purple-50/60' : 'border-slate-200 bg-white hover:border-slate-300'}`}>
                        <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${at >= 0 ? 'border-purple-600 bg-purple-600 text-white' : 'border-slate-300 bg-white'}`}>{at >= 0 && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />}</span>
                        <span className="min-w-0"><span className="block truncate text-sm font-semibold text-slate-900">{t.title}</span><span className="block truncate text-[13px] text-slate-500">{[t.days, t.price > 0 && `₹${t.price.toLocaleString('en-IN')}`].filter(Boolean).join(', ')}</span></span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </Section>
          )}

          <Section title="Who gets it">
            <AudiencePicker people={setup.people} template={template.id} today={setup.today} value={draft.audience} onChange={(audience) => change({ audience })} />
          </Section>

          <Section title="Check and send">
            <div className="space-y-4">
              <Field label="Sent from" htmlFor="n-from" hint="Answers go to support@ghumakkars.in.">
                <select id="n-from" value={draft.from} onChange={(e) => change({ from: e.target.value })} className={inputCls}>{SENDERS.map((s) => <option key={s.email} value={s.email}>{s.label}</option>)}</select>
              </Field>
              <form onSubmit={test}>
                <Field label="Send yourself a test first" htmlFor="n-test">
                  <div className="flex gap-2">
                    <input id="n-test" type="email" required value={to} onChange={(e) => setTo(e.target.value)} autoComplete="off" className={`${inputCls} min-w-0 flex-1`} />
                    <button type="submit" disabled={testing} className={`${btn.secondary} !h-11 shrink-0`}>{testing && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Send test</button>
                  </div>
                </Field>
                {note && <p role="status" className={`mt-2 text-sm font-medium ${note.bad ? 'text-red-700' : 'text-emerald-700'}`}>{note.text}</p>}
              </form>
              {drawn && (drawn.kb > GMAIL_LIMIT_KB
                ? <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">This mail is {drawn.kb} KB. Gmail cuts mails at {GMAIL_LIMIT_KB} KB, so make the message shorter.</p>
                : <p className="text-sm leading-relaxed text-slate-500">Ready for Gmail: {drawn.kb} KB of the {GMAIL_LIMIT_KB} KB it shows, with an unsubscribe link and a plain text copy.</p>)}
              {problem && <p className="text-sm font-medium text-amber-800">{problem}</p>}
              <button type="button" disabled={!send.length || !drawn || !!problem} onClick={() => { setRefused(''); setSheet('send'); }} className={`${btn.primary} !h-12 w-full !text-base`}>
                <Send className="h-4 w-4" aria-hidden /> {send.length ? `Send to ${count(send.length)}` : 'Nobody to send to yet'}
              </button>
            </div>
          </Section>
        </div>

        <div className="sticky top-20 hidden min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 xl:block">{preview('h-[calc(100svh-12.5rem)] min-h-[420px]')}</div>
      </div>

      {sheet === 'preview' && <Sheet open wide title="Preview" onClose={close}>{preview('h-[64svh]')}</Sheet>}
      {sheet === 'send' && (
        <Sheet open title={`Send to ${count(send.length)}?`} onClose={starting ? () => {} : close}
          footer={<div className="flex justify-end gap-2"><button type="button" onClick={close} disabled={starting} className={btn.secondary}>Not yet</button><button type="button" onClick={start} disabled={starting || !send.length} className={btn.primary}>{starting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} {starting ? 'Starting' : `Send to ${count(send.length)}`}</button></div>}>
          <dl className="space-y-3 text-sm">
            {[['Subject', drawn?.subject], ['Goes to', `${count(send.length)}, ${group}`], ['Sent from', draft.from], ['Takes about', send.length * 4 < 90 ? 'A minute or two' : `${Math.ceil(send.length * 4 / 60)} minutes, one mail after the other`]].map(([k, v]) => (
              <div key={k} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3"><dt className="text-slate-500">{k}</dt><dd className="break-words font-semibold text-slate-900">{v}</dd></div>
            ))}
          </dl>
          <p className="mt-4 text-sm leading-relaxed text-slate-600">It starts right away and goes on when you close this page. You can pause it under Sent, but mails that are out cannot be taken back.</p>
          {refused && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{refused}</p>}
        </Sheet>
      )}
    </>
  );
}
