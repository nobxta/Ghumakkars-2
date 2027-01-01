import { page } from '@/lib/emails/parts';
import { plainMail } from '@/lib/emails/render';
import type { MailContent } from '@/lib/emails/types';
import { designOf } from './templates';
import type { TemplateId, TripCard, Words } from './types';

const LIMITS: Record<keyof Words, number> = { subject: 150, preheader: 200, title: 120, body: 6000, boxTitle: 120, boxLines: 2000, code: 40, codeNote: 120, button: 40, buttonUrl: 500, sign: 200 };
const ONE_LINE = new Set<keyof Words>(['subject', 'preheader', 'title', 'boxTitle', 'code', 'codeNote', 'button', 'buttonUrl']);

/** Cleans what the page sent: known fields only, as text, not too long. */
export function readWords(input: any): Words {
  return Object.fromEntries((Object.keys(LIMITS) as (keyof Words)[]).map((key) => {
    const text = String(input?.[key] ?? '').replace(/\r\n?/g, '\n').slice(0, LIMITS[key]).trim();
    return [key, ONE_LINE.has(key) ? text.replace(/\s+/g, ' ') : text];
  })) as unknown as Words;
}

/** What is missing before this mail can go out, in words for the admin. */
export function wordsProblem(template: TemplateId, w: Words): string | null {
  if (!w.subject) return 'Write a subject first.';
  if (!w.title && !w.body) return 'The mail is empty.';
  if (template === 'message' && w.body === 'Write your message here.') return 'Write your message first.';
  if (template === 'offer' && !w.code) return 'Enter the offer code first.';
  if (w.button && !/^https:\/\/[^\s]+\.[^\s]+/.test(w.buttonUrl)) return 'The button needs a link that starts with https://';
  const typo = [...Object.values(w).join(' ').matchAll(/\{[^{}]*\}/g)].find((m) => m[0] !== '{name}');
  return typo ? `"${typo[0]}" would be sent as it is. Only {name} works.` : null;
}

export interface Receiver { first: string; unsubscribe: string; why: string }

/** One mail for one person. */
export function drawNewsletter(template: TemplateId, design: string, words: Words, trips: TripCard[], to: Receiver) {
  const first = to.first || 'traveller';
  const fill = (s: string) => s.replace(/\{name\}/g, () => first);
  const lines = fill(words.boxLines).split('\n').map((l) => l.trim()).filter(Boolean);
  const c: MailContent = {
    preheader: fill(words.preheader),
    title: fill(words.title),
    intro: fill(words.body),
    ...(lines.length ? { box: { label: fill(words.boxTitle), lines } } : {}),
    ...(template === 'offer' && words.code ? { code: { label: 'Your code', value: words.code, note: words.codeNote } } : {}),
    ...(words.button && words.buttonUrl ? { cta: { label: words.button, url: words.buttonUrl } } : {}),
    why: to.why,
    unsubscribe: to.unsubscribe,
  };
  const sign = fill(words.sign);
  const list = trips.map((t) => `${t.title}${t.price > 0 ? `, ₹${t.price.toLocaleString('en-IN')} per person` : ''}\n${t.url}`);
  return {
    subject: fill(words.subject),
    html: page(c, designOf(template, design).draw(c, { trips, sign })),
    text: plainMail({ ...c, outro: [...list, sign].filter(Boolean).join('\n\n') }),
  };
}
