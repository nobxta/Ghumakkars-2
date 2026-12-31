import { styleRichText } from '@/lib/email-templates';
import { renderLook, type Look } from './look';
import type { MailDesign } from './types';

/**
 * The designs a written mail can have. The drawing is in look.ts.
 * No server code here: the page draws its thumbnails with the same function
 * that builds the real mail.
 */

interface Design {
  id: MailDesign;
  name: string;
  use: string;
  /** Text to begin with, put in only when nothing is written yet or when asked. */
  starter?: string;
  look?: Look;
}

const row = (label: string, value: string) => `<tr><td>${label}</td><td>${value}</td></tr>`;
const details = (...rows: string[]) => `<table data-gk="details"><tbody>${rows.join('')}</tbody></table>`;

export const MAIL_DESIGNS: Design[] = [
  { id: 'brand', name: 'Ghumakkars design', use: 'Your logo and the mountains, for any mail', look: { header: 'scene', art: 'ridge', band: '#5b30c4', tint: '#e4dbff', accent: '#6d3fd6' } },
  { id: 'logo', name: 'Simple logo', use: 'White and quiet, like a letter', look: { header: 'logo', accent: '#6d3fd6', letter: true } },
  { id: 'postcard', name: 'Postcard', use: 'With a stamp, for warm words', look: { header: 'postcard', accent: '#6d3fd6' } },
  { id: 'night', name: 'Winter night', use: 'Dark sky and snow, for winter trips', look: { header: 'scene', art: 'night', band: '#12223e', tint: '#c9d6ee', accent: '#2f5597' } },
  { id: 'plain', name: 'Plain, like a normal mail', use: 'No design, best for personal replies' },
  {
    id: 'booking', name: 'Booking confirmation', use: 'Booking ID, trip and dates', look: { header: 'band', band: '#166b3a', accent: '#15803d', label: 'Booking' },
    starter: `<p>Hi {{name}},</p><p>Your booking is confirmed. Here are the details:</p>${details(row('Booking ID', '{{booking_id}}'), row('Trip', '{{trip_name}}'), row('Trip date', '{{trip_date}}'), row('Travellers', '{{travellers}}'), row('Paid', '{{amount_paid}}'), row('Still to pay', '{{amount_due}}'))}<p>Please carry a government photo ID. We will send the pickup details before the trip.</p><p>See you soon,<br>Team Ghumakkars</p>`,
  },
  {
    id: 'itinerary', name: 'Itinerary', use: 'Day-by-day plan', look: { header: 'hero', band: '#1f2f46', accent: '#6d3fd6', label: 'Your itinerary' },
    starter: `<p>Hi {{name}},</p><p>Here is the plan for {{trip_name}}, starting on {{trip_date}}.</p><h3>Day 1</h3><p>[What happens on this day]</p><h3>Day 2</h3><p>[What happens on this day]</p><h3>Day 3</h3><p>[What happens on this day]</p><p>Reply to this mail if you want to change something.</p><p>Team Ghumakkars</p>`,
  },
  {
    id: 'offer', name: 'Offer', use: 'A discount or a new trip', look: { header: 'hero', band: '#b3154f', accent: '#be185d', label: 'Special offer' },
    starter: `<p>Hi {{name}},</p><p>[What the offer is, and until when it is valid]</p><p><a data-gk="button" href="https://www.ghumakkars.in/trips">See the trips</a></p><p>Questions? Just reply to this mail.</p><p>Team Ghumakkars</p>`,
  },
  {
    id: 'support', name: 'Support reply', use: 'A letter with your header', look: { header: 'logo', accent: '#6d3fd6', letter: true, label: 'Support' },
    starter: `<p>Hi {{name}},</p><p>Thank you for writing to us.</p><p>[Your answer]</p><p>If anything is still open, just reply to this mail.</p><p>Ghumakkars Support</p>`,
  },
  {
    id: 'payment', name: 'Payment', use: 'Amounts paid and still open', look: { header: 'band', band: '#a8410b', accent: '#c2410c', label: 'Payment' },
    starter: `<p>Hi {{name}},</p><p>Here is the payment summary for your trip:</p>${details(row('Booking ID', '{{booking_id}}'), row('Trip', '{{trip_name}}'), row('Total', '{{amount_total}}'), row('Paid', '{{amount_paid}}'), row('Still to pay', '{{amount_due}}'))}<p>You can pay from your bookings page.</p><p><a data-gk="button" href="https://www.ghumakkars.in/bookings">Open my bookings</a></p><p>Ghumakkars Bookings</p>`,
  },
  {
    id: 'newsletter', name: 'Newsletter', use: 'News and several topics', look: { header: 'hero', band: '#5b30c4', accent: '#6d3fd6', label: 'News for travellers' },
    starter: `<p>Hi,</p><p>[One or two sentences about this month]</p><h3>[First topic]</h3><p>[Text]</p><h3>[Second topic]</h3><p>[Text]</p><p><a data-gk="button" href="https://www.ghumakkars.in/trips">See all trips</a></p><p>Team Ghumakkars</p>`,
  },
];

export const designOf = (id: MailDesign) => MAIL_DESIGNS.find((d) => d.id === id) || MAIL_DESIGNS[0];

/** Styles the details box and the button, which mail apps need inline. */
function styleBlocks(html: string, accent: string) {
  return html
    .replace(/<table\b[^>]*data-gk="?details"?[^>]*>([\s\S]*?)<\/table>/gi, (_, inner: string) => {
      const rows = inner.replace(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi, (_row, cells: string) => {
        let n = 0;
        return `<tr>${cells.replace(/<td\b[^>]*>/gi, () => (n++ === 0
          ? '<td style="padding:8px 0;font-size:13px;line-height:1.45;color:#64748b;vertical-align:top;width:42%;">'
          : '<td style="padding:8px 0;font-size:14px;line-height:1.45;font-weight:700;color:#111827;text-align:right;vertical-align:top;">'))}</tr>`;
      });
      return `<table role="presentation" class="gk-details" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 20px;background:#f8fafc;border:1px solid #e5e7eb;border-radius:14px;padding:10px 18px;">${rows}</table>`;
    })
    .replace(/<a\b([^>]*)data-gk="?button"?([^>]*)>/gi, (_, before: string, after: string) => {
      const rest = `${before}${after}`.replace(/\sstyle="[^"]*"/gi, '');
      return `<a class="gk-button" style="display:inline-block;margin:4px 0;padding:13px 26px;border-radius:12px;background:${accent};color:#ffffff;font-size:15px;font-weight:800;text-decoration:none;"${rest.startsWith(' ') ? '' : ' '}${rest}>`;
    });
}

export function renderDesign(id: MailDesign, mail: { html: string; text: string; subject: string; quoteHtml?: string }): string {
  const quote = mail.quoteHtml || '';
  const look = designOf(id).look;
  if (!look) return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6;color:#222222">${styleBlocks(mail.html, '#6d3fd6')}</div>${quote}`;
  // The heading is the subject. An answer has none: its subject only repeats what the other person wrote.
  const answer = /^\s*re\s*:/i.test(mail.subject);
  const title = mail.subject.replace(/^((re|fwd?|fw)\s*:\s*)+/i, '').trim();
  const written = `<div class="written" style="font-size:15px;line-height:1.65;color:#334155">${mail.html}</div>`;
  const page = renderLook(look, {
    title: title || 'A message from Ghumakkars',
    showTitle: !!title && !look.letter && (!answer || look.header === 'hero'),
    preheader: mail.text.slice(0, 120),
    body: styleBlocks(styleRichText(written).replace(/color:#7040dd/g, `color:${look.accent}`), look.accent),
  });
  // A function, because "$&" in a mail would otherwise be read as a replace pattern.
  return quote ? page.replace(/<\/body>/i, () => `<div class="written" style="max-width:560px;margin:0 auto;padding:0 20px 28px;font-size:14px;line-height:1.6;color:#475569">${quote}</div></body>`) : page;
}

/** What {{…}} can stand for. The values come from the receiver's booking. */
export const MAIL_VARIABLES = [
  { key: 'name', label: 'Name' },
  { key: 'booking_id', label: 'Booking ID' },
  { key: 'trip_name', label: 'Trip name' },
  { key: 'trip_date', label: 'Trip date' },
  { key: 'travellers', label: 'Number of travellers' },
  { key: 'amount_total', label: 'Total price' },
  { key: 'amount_paid', label: 'Amount paid' },
  { key: 'amount_due', label: 'Amount still to pay' },
] as const;

const TOKEN = /\{\{\s*([a-z_]+)\s*\}\}/gi;
export const variablesIn = (text: string) => Array.from(new Set(Array.from(text.matchAll(TOKEN), (m) => m[1].toLowerCase())));
const safe = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Unknown ones stay as they are, so they are noticed. */
export const fillVariables = (text: string, values: Record<string, string>, html = false) =>
  text.replace(TOKEN, (all, key: string) => { const v = values[key.toLowerCase()]; return v ? (html ? safe(v) : v) : all; });
