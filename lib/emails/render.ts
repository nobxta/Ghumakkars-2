import { BRAND } from '@/lib/email-templates';
import { KINDS, validDesigns } from './catalog';
import { page } from './parts';
import type { DesignId, MailContent, MailKind } from './types';

/** Draws one mail. An unknown design falls back to the first one of that mail. */
export function renderMail(kind: MailKind, design: DesignId, content: MailContent): string {
  return page(content, KINDS[kind].themes[validDesigns(kind, [design])[0]].draw(content));
}

const unstar = (s: string) => s.replace(/\*\*(.+?)\*\*/g, '$1');
const untag = (s: string) => s.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|h\d|li|div)>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&').replace(/\n{3,}/g, '\n\n').trim();

/** The same mail as plain text, for mail apps that ask for it and for spam filters. */
export function plainMail(c: MailContent): string {
  const facts = [
    ...(c.trip ? [['Trip', c.trip.title], ['Going to', c.trip.place], ['Dates', c.trip.dates], ['Pickup', c.trip.pickup]] : []).filter(([, value]) => value).map(([label, value]) => ({ label, value })),
    ...(c.rows || []),
  ];
  const parts = [
    c.title,
    [c.greeting, c.intro && unstar(c.intro), c.bodyHtml && untag(c.bodyHtml)].filter(Boolean).join('\n'),
    c.code && `${c.code.label}: ${c.code.value}${c.code.note ? `\n${c.code.note}` : ''}`,
    facts.map((f) => `${f.label}: ${f.value}`).join('\n'),
    c.amount && `${c.amount.label}: ${c.amount.value}${c.amount.note ? `\n${unstar(c.amount.note)}` : ''}`,
    c.box && [c.box.label, ...c.box.lines.map(unstar)].join('\n'),
    c.cta && `${c.cta.label}: ${c.cta.url}`,
    c.link && `${unstar(c.link.text)}\n${c.link.url}`,
    c.outro && unstar(c.outro),
    c.unsubscribe && `Unsubscribe: ${c.unsubscribe}`,
    `${BRAND.name}, ${BRAND.tagline}\nEmail: ${BRAND.supportEmail}\nWhatsApp: ${BRAND.whatsapp}`,
  ];
  return parts.filter(Boolean).join('\n\n');
}
