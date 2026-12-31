'use client';

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Check, Users, X } from 'lucide-react';
import type { MailPerson } from '@/lib/mailbox/types';
import { mailApi } from './shared';
import { Avatar } from './ui';

// The same rule as the server, so a red address here is one that would be refused there.
const ADDRESS = /^[^\s@<>()",:;]+@[^\s@<>()",:;]+\.[^\s@<>()",:;]+$/;
const TYPOS: Record<string, string> = {
  'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gmal.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gmail.co': 'gmail.com', 'gmail.con': 'gmail.com', 'gmail.in': 'gmail.com', 'gnail.com': 'gmail.com',
  'yaho.com': 'yahoo.com', 'yahoo.con': 'yahoo.com', 'hotmial.com': 'hotmail.com', 'hotmai.com': 'hotmail.com', 'outlok.com': 'outlook.com', 'outlook.con': 'outlook.com', 'redifmail.com': 'rediffmail.com',
};

// Names we have seen, so a chip can show "Amit Sharma" instead of only the address.
const known = new Map<string, string>();
export const rememberNames = (people: { name: string; address: string }[]) => people.forEach((p) => { if (p.name) known.set(p.address.toLowerCase(), p.name); });

/** Cuts at commas and semicolons, but not inside "Sharma, Amit". The last part is what is being typed. */
function cut(value: string) {
  const parts: string[] = [];
  let quoted = false, part = '';
  for (const c of value) {
    if (c === '"') quoted = !quoted;
    if (!quoted && (c === ',' || c === ';')) { parts.push(part.trim()); part = ''; } else part += c;
  }
  return { done: parts.filter(Boolean), typing: part.trimStart() };
}
const join = (done: string[], typing = '') => `${done.map((d) => `${d}, `).join('')}${typing}`;

/** Address and name of one entry; address is empty when it is not a valid one. */
export function readEntry(entry: string) {
  const named = entry.trim().match(/^(?:"([^"]*)"|([^"<>@]*?))\s*<([^<>]+)>$/);
  const address = (named ? named[3] : entry).trim();
  return { name: (named?.[1] ?? named?.[2] ?? '').trim(), address: ADDRESS.test(address) ? address.toLowerCase() : '' };
}
export const entriesOf = (value: string) => { const { done, typing } = cut(value); return [...done, typing.trim()].filter(Boolean).map(readEntry); };

/** Wrong for sure, however it goes on: not only unfinished. */
const hopeless = (t: string) => /@.*@|@.*[\s()<>:]|\.\.|@\.|\s@/.test(t) && !/^[^@]*<[^<>@\s]*@?[^<>@\s]*$/.test(t);

export interface RecipientHandle { focus: () => void }

/**
 * An address line with chips: type any email address, or pick registered users.
 * The value stays one plain text, exactly what is sent to the server.
 */
export const RecipientField = forwardRef<RecipientHandle, {
  id: string; label: string; value: string; onChange: (value: string) => void; children?: React.ReactNode;
  /** The list of users is about to open. */
  onList?: () => void;
}>(function RecipientField({ id, label, value, onChange, children, onList }, ref) {
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const chips = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<false | 'typing' | 'list'>(false);
  const [search, setSearch] = useState('');
  const [people, setPeople] = useState<MailPerson[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('ready');
  const [active, setActive] = useState(-1);
  const [paused, setPaused] = useState(false);
  useImperativeHandle(ref, () => ({ focus: () => input.current?.focus() }));

  const { done, typing } = cut(value);
  const typed = typing.trim();
  // Many people scroll inside the line, so the writing area stays; a new one is always in view.
  const count = done.length, before = useRef(count);
  useEffect(() => { if (count > before.current) chips.current?.scrollTo({ top: chips.current.scrollHeight }); before.current = count; }, [count]);
  const query = open === 'list' ? search.trim() : typed;
  const wanted = open === 'list' || (open === 'typing' && typed.length >= 2);

  useEffect(() => {
    if (!wanted) return;
    let live = true;
    setState('loading');
    const t = setTimeout(() => {
      mailApi<{ people: MailPerson[] }>(`/api/admin/mail/people?q=${encodeURIComponent(query)}`)
        .then((d) => { if (!live) return; d.people.forEach((p) => { if (p.name) known.set(p.email.toLowerCase(), p.name); }); setPeople(d.people); setActive(-1); setState('ready'); })
        .catch(() => { if (live) { setPeople([]); setState('error'); } });
    }, query ? 250 : 0);
    return () => { live = false; clearTimeout(t); };
  }, [query, wanted]);

  // An unfinished address turns red only after a short pause; an impossible one at once.
  useEffect(() => { setPaused(false); const t = setTimeout(() => setPaused(true), 900); return () => clearTimeout(t); }, [typed]);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  const has = (email: string) => entriesOf(value).some((e) => e.address === email.toLowerCase());
  const commit = () => { if (typed) onChange(join([...done, typed])); };
  const pick = (p: MailPerson) => {
    if (has(p.email)) {
      if (open === 'list') onChange(join(done.filter((d) => readEntry(d).address !== p.email.toLowerCase()), typed && readEntry(typed).address !== p.email.toLowerCase() ? typed : ''));
      return;
    }
    // A half-typed name is replaced; a finished address stays.
    onChange(join([...done, ...(open === 'list' && typed.includes('@') ? [typed] : []), p.email]));
    if (open !== 'list') setOpen(false);
  };

  // While typing, the menu stays away until there is something to offer.
  const show = open === 'list' || (wanted && people.length > 0 && !people.every((p) => p.email === typed.toLowerCase()));
  const listId = `${id}-people`;
  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Escape' && show) { e.stopPropagation(); setOpen(false); return; }
    if (show && people.length) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setActive((active + (e.key === 'ArrowDown' ? 1 : -1) + people.length) % people.length); return; }
      if (e.key === 'Enter' && active >= 0 && !e.ctrlKey && !e.metaKey) { e.preventDefault(); pick(people[active]); return; }
    }
    if (open === 'list') return;
    if ((e.key === 'Enter' && !e.ctrlKey && !e.metaKey) || (e.key === ' ' && readEntry(typed).address)) { e.preventDefault(); commit(); setOpen(false); }
    if (e.key === 'Backspace' && !typing && done.length) { e.preventDefault(); onChange(join(done.slice(0, -1))); }
  };
  const combo = { role: 'combobox', 'aria-expanded': show, 'aria-controls': listId, 'aria-activedescendant': show && active >= 0 ? `${listId}-${active}` : undefined } as const;

  const wrong = typed.includes('@') && !readEntry(typed).address && (paused || hopeless(typed));
  const brokenChip = done.find((d) => !readEntry(d).address);
  // "gmial.com" is a valid address, so it is only asked about.
  const typo = [...done, typed].map((d) => ({ entry: d, address: readEntry(d).address })).find((x) => x.address && TYPOS[x.address.split('@')[1]]);
  const fixed = typo && `${typo.address.split('@')[0]}@${TYPOS[typo.address.split('@')[1]]}`;
  const note = 'pb-2 pl-[60px] text-[12.5px]';

  return (
    <div ref={box} className="relative border-b border-mail-line px-4">
      <div className="flex min-h-[44px] items-start gap-2">
        <label htmlFor={id} className="w-[52px] shrink-0 pt-3 text-[13px] text-mail-mute">{label}</label>
        <div ref={chips} className="m-scroll flex max-h-[138px] min-w-0 flex-1 flex-wrap items-center gap-1.5 overflow-y-auto py-1.5" onClick={(e) => { if (e.target === e.currentTarget) input.current?.focus(); }}>
          {done.map((d, i) => {
            const { name, address } = readEntry(d);
            const title = name || known.get(address) || address || d;
            return (
              <span key={`${d}-${i}`} title={address || d} className={`inline-flex h-8 max-w-[calc(100%-36px)] items-center gap-1.5 rounded-full border pl-1 text-[13px] ${address ? 'border-mail-line bg-mail-sunk text-mail-ink' : 'border-mail-bad bg-mail-bad-bg text-mail-bad'}`}>
                <button type="button" onClick={() => { onChange(join(done.filter((_, n) => n !== i), d)); input.current?.focus(); }} aria-label={`Change ${address || d}`} className="no-min-touch flex min-w-0 items-center gap-1.5 rounded-full">
                  <Avatar name={title} id={address || d} className="h-6 w-6 text-[9.5px]" /><span className="truncate">{title}</span>
                </button>
                <button type="button" onClick={() => onChange(join(done.filter((_, n) => n !== i), typing))} aria-label={`Remove ${address || d}`} className="no-min-touch flex h-7 w-7 shrink-0 items-center justify-center rounded-full opacity-60 hover:opacity-100"><X className="h-3.5 w-3.5" /></button>
              </span>
            );
          })}
          <input ref={input} id={id} type="text" inputMode="email" autoComplete="off" autoCapitalize="none" spellCheck={false} {...combo} aria-invalid={wrong || !!brokenChip} data-bare
            value={typing} placeholder={id === 'mail-to' && !done.length ? 'Name or email address' : undefined}
            onChange={(e) => { onChange(join(done, e.target.value)); setOpen('typing'); }} onKeyDown={onKeyDown}
            onBlur={() => { if (open !== 'list') commit(); }}
            onPaste={(e) => {
              // A copied column of addresses comes in with line breaks.
              const text = e.clipboardData.getData('text/plain').trim();
              const parts = text.split(/\s+/);
              if (!/\n|\t/.test(text) && !(parts.length > 1 && parts.every((p) => readEntry(p.replace(/[,;]$/, '')).address))) return;
              e.preventDefault();
              onChange(`${join([...done, ...(typed ? [typed] : [])])}${(parts.every((p) => p.includes('@')) ? parts.map((p) => p.replace(/[,;]$/, '')) : text.split(/[\n\t]+/).map((p) => p.trim())).filter(Boolean).join(', ')}, `);
            }}
            className={`h-8 ${done.length ? 'min-w-[28px]' : 'min-w-[130px]'} flex-1 bg-transparent text-base outline-none placeholder:text-mail-mute md:text-sm ${wrong ? 'text-mail-bad' : 'text-mail-ink'}`} />
        </div>
        <div className="flex shrink-0 items-center gap-0.5 pt-1.5 max-md:pt-0">
          {children}
          <button type="button" onClick={() => { setSearch(''); if (open !== 'list') onList?.(); setOpen(open === 'list' ? false : 'list'); }} aria-expanded={open === 'list'} data-tip="Choose registered users"
            className={`flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium transition-colors ${open === 'list' ? 'bg-mail-tint text-mail-tint-ink' : 'text-mail-soft hover:bg-mail-hover hover:text-mail-ink'}`}><Users className="h-4 w-4" /><span className="max-sm:sr-only">Pick users</span></button>
        </div>
      </div>
      {wrong || brokenChip ? <p role="alert" className={`${note} text-mail-bad`}>{wrong ? 'This address is not complete or not valid.' : `"${brokenChip}" is not a valid email address.`}</p>
        : typo && fixed && <p className={`${note} text-mail-warn`}>Did you mean <button type="button" onClick={() => onChange(join([...done, ...(typed ? [typed] : [])].map((d) => (d === typo.entry ? fixed : d))))} className="font-semibold underline underline-offset-2">{fixed}</button>?</p>}
      {count > 5 && <p className={`${note} pt-1 text-mail-mute`}>{count} addresses in {label}</p>}
      {show && (
        <div className="m-in absolute inset-x-3 top-full z-20 -mt-0.5 overflow-hidden rounded-2xl border border-mail-line bg-mail-card" style={{ boxShadow: 'var(--m-float)' }}>
          {open === 'list' && (
            <div className="flex items-center gap-2 border-b border-mail-line p-2">
              <input autoFocus type="text" aria-label="Search registered users" placeholder="Search name, email or phone" {...combo} value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={onKeyDown} className="h-10 min-w-0 flex-1 rounded-xl border border-transparent bg-mail-sunk px-3 text-base text-mail-ink outline-none placeholder:text-mail-mute focus:border-mail-accent md:text-sm" />
              <button type="button" onClick={() => setOpen(false)} className="h-10 rounded-xl bg-mail-solid px-4 text-[13px] font-semibold text-mail-solid-ink">Done</button>
            </div>
          )}
          <ul id={listId} role="listbox" aria-label="Registered users" aria-multiselectable={open === 'list'} className="m-scroll max-h-[280px] overflow-y-auto p-1.5">
            {people.map((p, i) => {
              const added = has(p.email);
              return (
                <li key={p.id} id={`${listId}-${i}`} role="option" aria-selected={added} onPointerDown={(e) => e.preventDefault()} onClick={() => pick(p)}
                  className={`flex cursor-pointer items-center gap-3 rounded-[10px] px-2 py-2 ${added ? 'bg-mail-tint' : i === active ? 'bg-mail-select' : 'hover:bg-mail-hover'}`}>
                  <Avatar name={p.name || p.email} id={p.email.toLowerCase()} className="h-8 w-8 text-[11px]" />
                  <span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] font-medium text-mail-ink">{p.name || p.email}</span><span className="block truncate text-xs text-mail-mute">{p.email}{p.phone ? `, ${p.phone}` : ''}</span></span>
                  {added && <><Check className="h-4 w-4 shrink-0 text-mail-tint-ink" /><span className="sr-only">Added</span></>}
                </li>
              );
            })}
            {people.length === 0 && <li className="px-3 py-7 text-center text-[13px] text-mail-mute">{state === 'loading' ? 'Loading users…' : state === 'error' ? 'Users could not be loaded. Close this and try again.' : 'No registered user found. You can still type any email address.'}</li>}
          </ul>
        </div>
      )}
    </div>
  );
});
