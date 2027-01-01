'use client';

import { Check, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { inputCls } from '@/components/admin/settings/ui';
import { choosePeople, hasBirthday, type Audience, type BirthdaySpan, type Group, type Person, type TemplateId } from '@/lib/newsletter/types';
import { people as count } from './api';

const SPANS: [BirthdaySpan, string][] = [['today', 'Today'], ['week', 'Next 7 days'], ['month', 'This month']];
const day = (b: string) => new Date(`2000-${b}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** Who gets the mail. The number behind each choice already leaves out people who unsubscribed. */
export function AudiencePicker({ people, template, today, value, onChange }: {
  people: Person[]; template: TemplateId; today: string; value: Audience; onChange: (a: Audience) => void;
}) {
  const [search, setSearch] = useState('');
  const set = (part: Partial<Audience>) => onChange({ ...value, ...part });
  const size = (group: Group, birthday = value.birthday) => choosePeople(people, { ...value, group, birthday, repeat: true }, template, today).send.length;
  const choice = choosePeople(people, value, template, today);
  const withBirthday = people.filter((p) => p.birthday).length;

  const found = useMemo(() => {
    const q = search.trim().toLowerCase();
    return people.filter((p) => !p.out && (!q || p.name.toLowerCase().includes(q) || p.email.includes(q)));
  }, [people, search]);
  const picked = useMemo(() => new Set(value.emails), [value.emails]);
  const toggle = (email: string) => set({ emails: picked.has(email) ? value.emails.filter((e) => e !== email) : [...value.emails, email] });
  const allFound = found.length > 0 && found.every((p) => picked.has(p.email));

  const groups: [Group, string, string][] = [
    ['subscribers', 'Only subscribers', 'People who signed up on the homepage'],
    ['users', 'All registered users', 'Everyone with an account'],
    ['everyone', 'Everyone', 'Registered users and subscribers, each person once'],
    ['birthday', 'People with a birthday', `${withBirthday} of your users have saved their date of birth`],
    ['selected', 'People I choose', 'Tick them in a list'],
  ];
  return (
    <div>
      <div role="radiogroup" aria-label="Who gets this mail" className="divide-y divide-slate-100 rounded-xl border border-slate-200">
        {groups.map(([id, label, about]) => {
          const on = value.group === id;
          return (
            <div key={id} className={on ? 'bg-purple-50/60' : ''}>
              <button type="button" role="radio" aria-checked={on} onClick={() => set({ group: id })}
                className="flex min-h-[56px] w-full items-center gap-3 px-3.5 py-2.5 text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-purple-200">
                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${on ? 'border-purple-600' : 'border-slate-300'}`}>{on && <span className="h-2.5 w-2.5 rounded-full bg-purple-600" />}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-slate-900">{label}</span>
                  <span className="block text-[13px] leading-snug text-slate-500">{about}</span>
                </span>
                <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-700">{size(id)}</span>
              </button>
              {on && id === 'birthday' && (
                <div className="px-3.5 pb-3.5 sm:pl-12">
                  <div role="radiogroup" aria-label="Which birthdays" className="flex flex-wrap gap-2">
                    {SPANS.map(([span, name]) => (
                      <button key={span} type="button" role="radio" aria-checked={value.birthday === span} onClick={() => set({ birthday: span })}
                        className={`h-9 rounded-lg border px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-purple-200 ${value.birthday === span ? 'border-purple-600 bg-purple-600 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'}`}>
                        {name} ({size('birthday', span)})
                      </button>
                    ))}
                  </div>
                  <ul className="mt-2.5 max-h-44 space-y-1 overflow-y-auto text-sm text-slate-700">
                    {people.filter((p) => !p.out && hasBirthday(p, value.birthday, today)).map((p) => <li key={p.email} className="flex justify-between gap-3"><span className="truncate">{p.name || p.email}</span><span className="shrink-0 text-slate-500">{day(p.birthday!)}</span></li>)}
                  </ul>
                </div>
              )}
              {on && id === 'selected' && (
                <div className="px-3.5 pb-3.5">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
                    <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or email" aria-label="Search people" className={`${inputCls} !pl-9`} />
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-3 text-[13px]">
                    <span className="text-slate-500">{picked.size ? `${picked.size} ticked` : 'Nobody ticked yet'}</span>
                    {found.length > 0 && (
                      <button type="button" className="h-9 font-semibold text-purple-700 hover:underline"
                        onClick={() => { const these = new Set(found.map((p) => p.email)); set({ emails: allFound ? value.emails.filter((e) => !these.has(e)) : [...new Set([...value.emails, ...these])] }); }}>
                        {allFound ? 'Untick' : 'Tick'} {search.trim() ? `these ${found.length}` : `all ${found.length}`}
                      </button>
                    )}
                  </div>
                  <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white">
                    {found.slice(0, 300).map((p) => (
                      <li key={p.email}>
                        <button type="button" role="checkbox" aria-checked={picked.has(p.email)} onClick={() => toggle(p.email)}
                          className="flex min-h-[48px] w-full items-center gap-3 px-3 py-1.5 text-left hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-purple-200">
                          <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${picked.has(p.email) ? 'border-purple-600 bg-purple-600 text-white' : 'border-slate-300 bg-white'}`}>{picked.has(p.email) && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />}</span>
                          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-slate-900">{p.name || p.email}</span>{p.name && <span className="block truncate text-[13px] text-slate-500">{p.email}</span>}</span>
                          {!p.user && <span className="shrink-0 text-[13px] text-slate-500">Subscriber</span>}
                        </button>
                      </li>
                    ))}
                    {!found.length && <li className="px-3 py-6 text-center text-sm text-slate-500">Nobody found</li>}
                    {found.length > 300 && <li className="px-3 py-3 text-center text-[13px] text-slate-500">Search to see the other {found.length - 300}</li>}
                  </ul>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {choice.already > 0 && (
        <label className="mt-3 flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-slate-700">
          <input type="checkbox" checked={value.repeat} onChange={(e) => set({ repeat: e.target.checked })} className="mt-0.5 h-5 w-5 shrink-0 accent-purple-600" />
          <span>{count(choice.already)} already got this mail in the last 60 days. Send it to them again.</span>
        </label>
      )}
      {choice.unsubscribed > 0 && <p className="mt-3 text-sm text-slate-500">{count(choice.unsubscribed)} unsubscribed and will not get it.</p>}
    </div>
  );
}
