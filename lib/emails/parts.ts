import { BRAND } from '@/lib/email-templates';
import { ART } from '@/lib/mailbox/art';
import { PICTURES } from './pictures';
import type { MailContent } from './types';

/**
 * Building blocks for the mail designs in ./themes. Tables and inline styles only,
 * because Gmail and Outlook ignore most other things.
 */

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const MONO = "Consolas,Menlo,'Courier New',monospace";

export interface Look {
  page: string;
  card: string;
  /** Titles and values. */
  ink: string;
  text: string;
  /** Labels and small print. Must stay readable on the card. */
  soft: string;
  rule: string;
  btn: string;
  btnText: string;
  link: string;
  /** Boxes inside the mail. */
  tint: string;
  side: number;
  radius: number;
  center: boolean;
  width: number;
  /** Corner of the whole card. */
  corner: number;
  /** No card: the parts stand on the page. */
  bare: boolean;
}

export interface Theme {
  name: string;
  about: string;
  draw: (c: MailContent) => { look: Look; inner: string };
}

const BASE: Look = {
  page: '#f3f1f8', card: '#ffffff', ink: '#1b1036', text: '#4a4160', soft: '#6a637c', rule: '#e6e1f0', btn: '#6d28d9', btnText: '#ffffff', link: '#6d28d9',
  tint: '#f7f4fd', side: 36, radius: 12, center: false, width: 600, corner: 16, bare: false,
};

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const rich = (s: string) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
// Plain colour only. A gradient here keeps the background in Gmail's dark mode while the text on it still changes,
// which gave pale text on white cards.
const fill = (c: string) => `background-color:${c};`;
const table = (inner: string, style = '') => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;${style}">${inner}</table>`;

export type Picture = keyof typeof PICTURES | 'airmail' | 'airStamp' | `data:${string}`;
const source = (name: Picture) => (name === 'airmail' ? ART.airmail : name === 'airStamp' ? ART.stamp : name in PICTURES ? PICTURES[name as keyof typeof PICTURES] : name);

export type Facts = 'lines' | 'panel' | 'slip' | 'plain' | 'tiles' | 'grid' | 'stacked';
type Row = { label: string; value: string; strong?: boolean };

/** Everything a design can place, bound to one mail and one look. */
export function kit(c: MailContent, over: Partial<Look> = {}) {
  const L: Look = { ...BASE, ...over };
  const al = L.center ? 'text-align:center;' : '';
  const row = (inner: string, pad = `0 ${L.side}px`, more = '') => `<tr><td class="pad" style="padding:${pad};${more}">${inner}</td></tr>`;
  const gap = (h: number, colour = '') => `<tr><td style="height:${h}px;line-height:${h}px;font-size:0;${colour ? fill(colour) : ''}">&nbsp;</td></tr>`;
  const p = (html: string, more = '') => `<p style="margin:0 0 12px;font-size:16px;line-height:1.6;color:${L.text};${more}">${html}</p>`;

  const image = (name: Picture, w: number, h: number, more = '') => `<img src="${source(name)}" width="${w}" height="${h}" alt="" style="display:block;border:0;width:${w}px;max-width:100%;height:auto;${more}">`;
  /** Full-width picture. The colour behind it hides hair lines between two rows. */
  const pic = (name: Picture, h: number, behind = '') =>
    `<tr><td style="font-size:0;line-height:0;${behind ? `background-color:${behind};` : ''}"><img src="${source(name)}" width="${L.width}" height="${h}" alt="" style="display:block;border:0;width:100%;height:auto;"></td></tr>`;
  /** Where pictures are blocked, the name shows as text in the same place. */
  const logo = (white = false, width = 170, center = L.center) =>
    `${center ? '<div align="center" style="text-align:center;">' : ''}<a href="${BRAND.url}" style="display:inline-block;text-decoration:none;"><img src="${white ? ART.logoWhite : ART.logo}" width="${width}" height="${Math.round(width * 0.14)}" alt="${BRAND.name}" style="display:block;border:0;width:${width}px;height:auto;${center ? 'margin:0 auto;' : ''}font-family:${FONT};font-size:22px;font-weight:800;color:${white ? '#ffffff' : '#6d28d9'};"></a>${center ? '</div>' : ''}`;
  /** A row in one colour, for logos and titles on colour. */
  const band = (colour: string, inner: string, pad = `26px ${L.side}px`, more = al) => `<tr><td class="pad" bgcolor="${colour}" style="${fill(colour)}padding:${pad};${more}">${inner}</td></tr>`;
  const pair = (left: string, right: string) => table(`<tr><td valign="middle">${left}</td><td align="right" valign="middle" style="padding-left:12px;">${right}</td></tr>`);

  const h1 = (text = c.title, size = 28, colour = L.ink, more = '') => `<h1 class="${size > 34 ? 'huge' : 'title'}" style="margin:0;font-size:${size}px;line-height:${size > 34 ? 1.1 : 1.22};font-weight:800;letter-spacing:${size > 34 ? -1 : -.4}px;color:${colour};${more}">${esc(text)}</h1>`;
  const title = (text?: string, size?: number, colour?: string) => row(h1(text, size, colour), `0 ${L.side}px 12px`, al);
  const label = (colour = L.soft, text = c.status) => (text ? `<span style="font-size:14px;line-height:1.4;font-weight:700;color:${colour};">${esc(text)}</span>` : '');
  const chip = (bg: string, colour: string, text = c.status) => (text ? `<span style="display:inline-block;padding:5px 12px;border-radius:7px;background:${bg};font-size:13px;line-height:1.3;font-weight:700;color:${colour};">${esc(text)}</span>` : '');

  const intro = (hello = true) => (c.intro || c.bodyHtml || (hello && c.greeting)
    ? row((hello && c.greeting ? p(esc(c.greeting), `font-weight:600;color:${L.ink};`) : '') + (c.intro ? p(rich(c.intro)) : '') + (c.bodyHtml || ''), `0 ${L.side}px 8px`, c.bodyHtml ? '' : al) : '');
  const say = (text: string, more = '') => row(p(rich(text), more), `0 ${L.side}px 4px`, al);
  const outro = () => (c.outro ? row(`<p style="margin:0;font-size:15px;line-height:1.6;color:${L.soft};">${rich(c.outro)}</p>`, `2px ${L.side}px 10px`, al) : '');

  // The code stays one piece of text, so it can be copied with one long press.
  const digits = (size: number, colour: string, font = MONO) => `<p class="${size > 40 ? 'code-xl' : 'code'}" style="margin:0;font-family:${font};font-size:${size}px;line-height:1.15;font-weight:700;letter-spacing:${(c.code?.value.length || 0) > 7 ? 2 : Math.round(size / 5)}px;color:${colour};word-break:break-all;">${esc(c.code?.value)}</p>`;
  const small = (text?: string, colour = L.soft) => (text ? `<p style="margin:0;font-size:14px;line-height:1.5;color:${colour};">${esc(text)}</p>` : '');
  const code = (o: { bg?: string; border?: string; colour?: string; size?: number; radius?: number; pad?: string } = {}) => (c.code
    ? row(table(`<tr><td align="center" style="padding:${o.pad || '20px 12px'};${fill(o.bg || L.tint)}border:${o.border || `1px solid ${L.rule}`};border-radius:${o.radius ?? L.radius}px;">${small(c.code.label)}<div style="padding:4px 0 6px;">${digits(o.size || 36, o.colour || L.ink)}</div>${small(c.code.note)}</td></tr>`, 'border-collapse:separate;'), `8px ${L.side}px 20px`) : '');

  const tripRows = (): Row[] => (c.trip ? [
    { label: 'Trip', value: c.trip.title },
    ...(c.trip.place ? [{ label: 'Going to', value: c.trip.place }] : []),
    ...(c.trip.dates ? [{ label: 'Dates', value: c.trip.dates }] : []),
    ...(c.trip.pickup ? [{ label: 'Pickup', value: c.trip.pickup }] : []),
  ] : []);
  const all = () => [...tripRows(), ...(c.rows || [])];
  const list = (rows: Row[], style: Facts, o: { colour?: string; label?: string; line?: string } = {}) => {
    const ink = o.colour || L.ink, soft = o.label || L.soft;
    const line = `1px ${style === 'slip' ? 'dashed' : 'solid'} ${o.line || L.rule}`;
    const one = (r: Row, size = 15) => `<p style="margin:0;font-size:13px;line-height:1.45;color:${soft};">${esc(r.label)}</p><p style="margin:1px 0 0;font-size:${r.strong ? size + 3 : size}px;line-height:1.4;font-weight:700;color:${ink};word-break:break-word;">${esc(r.value)}</p>`;
    if (style === 'plain') return rows.map((r) => `<p style="margin:0 0 5px;font-size:16px;line-height:1.5;color:${ink};"><span style="color:${soft};">${esc(r.label)}:</span> <strong style="font-weight:600;">${esc(r.value)}</strong></p>`).join('');
    if (style === 'stacked') return table(rows.map((r, i) => `<tr><td style="padding:9px 0;${i ? `border-top:${line};` : ''}">${one(r, 16)}</td></tr>`).join(''));
    if (style === 'tiles' || style === 'grid') {
      let out = '';
      for (let i = 0; i < rows.length; i += 2) {
        const last = i + 1 >= rows.length;
        const cell = (r: Row, left: boolean) => `<td ${last ? 'colspan="2"' : 'width="50%"'} valign="top" style="${style === 'grid' ? `padding:11px 14px;${i ? `border-top:${line};` : ''}${left ? '' : `border-left:${line};`}` : `padding:4px ${left && !last ? 4 : 0}px 4px ${left ? 0 : 4}px;`}">${style === 'grid' ? one(r) : table(`<tr><td style="padding:12px 14px;background:${L.tint};border-radius:${L.radius}px;">${one(r)}</td></tr>`, 'border-collapse:separate;height:100%;')}</td>`;
        out += `<tr>${cell(rows[i], true)}${last ? '' : cell(rows[i + 1], false)}</tr>`;
      }
      return table(out, style === 'grid' ? `border:${line};border-radius:${L.radius}px;border-collapse:separate;` : '');
    }
    const cells = rows.map((r, i) => `<tr><td style="padding:10px 12px 10px 0;width:30%;font-size:14px;line-height:1.45;color:${soft};vertical-align:top;${i ? `border-top:${line};` : ''}">${esc(r.label)}</td><td align="right" style="padding:10px 0;font-size:${r.strong ? 17 : 15}px;line-height:1.45;font-weight:${r.strong ? 800 : 600};color:${ink};vertical-align:top;word-break:break-word;${i ? `border-top:${line};` : ''}">${esc(r.value)}</td></tr>`).join('');
    return style === 'panel' ? table(`<tr><td style="padding:6px 18px;background:${L.tint};border-radius:${L.radius}px;">${table(cells)}</td></tr>`, 'border-collapse:separate;') : table(cells, `border-top:${line};border-bottom:${line};`);
  };
  const facts = (style: Facts, rows = all()) => (rows.length ? row(list(rows, style), `8px ${L.side}px 20px`) : '');

  const amount = (o: { size?: number; bg?: string; colour?: string; center?: boolean } = {}) => {
    if (!c.amount) return '';
    const inner = `<p style="margin:0;font-size:14px;line-height:1.45;color:${L.soft};">${esc(c.amount.label)}</p><p style="margin:2px 0 0;font-size:${o.size || 32}px;line-height:1.15;font-weight:800;letter-spacing:-.8px;color:${o.colour || L.ink};">${esc(c.amount.value)}</p>${c.amount.note ? `<p style="margin:6px 0 0;font-size:15px;line-height:1.5;color:${L.text};">${rich(c.amount.note)}</p>` : ''}`;
    const mid = o.center ?? L.center;
    return row(o.bg ? table(`<tr><td ${mid ? 'align="center"' : ''} style="padding:17px 18px;background:${o.bg};border-radius:${L.radius}px;">${inner}</td></tr>`, 'border-collapse:separate;') : `<div ${mid ? 'align="center"' : ''}>${inner}</div>`, `6px ${L.side}px 20px`);
  };
  const box = (o: { bg?: string; bar?: string; numbers?: boolean } = {}) => {
    if (!c.box) return '';
    const inner = `<p style="margin:0 0 5px;font-size:15px;line-height:1.45;font-weight:700;color:${L.ink};">${esc(c.box.label)}</p>${c.box.lines.map((l, i) => `<p style="margin:0 0 4px;font-size:15px;line-height:1.55;color:${L.text};">${o.numbers ? `${i + 1}. ` : ''}${rich(l)}</p>`).join('')}`;
    return row(table(`<tr><td style="${o.bg ? `padding:14px 18px;background:${o.bg};border-radius:${L.radius}px;` : `padding:2px 0 2px 16px;border-left:4px solid ${o.bar || L.rule};`}">${inner}</td></tr>`, 'border-collapse:separate;'), `4px ${L.side}px 20px`);
  };

  const button = (text: string, url: string, o: { bg?: string; colour?: string; outline?: boolean; full?: boolean; radius?: number } = {}) => {
    const bg = o.bg || L.btn;
    return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" ${o.full ? 'width="100%"' : ''} style="border-collapse:separate;${o.full ? 'width:100%;' : ''}${L.center && !o.full ? 'margin:0 auto;' : ''}"><tr><td align="center" style="border-radius:${o.radius ?? 11}px;${o.outline ? `border:2px solid ${bg};` : fill(bg)}"><a href="${esc(url)}" style="display:block;padding:${o.outline ? '12px 24px' : '15px 30px'};font-size:16px;line-height:1.25;font-weight:700;color:${o.outline ? bg : o.colour || L.btnText};text-decoration:none;">${esc(text)}</a></td></tr></table>`;
  };
  const cta = (o: Parameters<typeof button>[2] = {}) => (c.cta ? row(button(c.cta.label, c.cta.url, o), `4px ${L.side}px 20px`) : '');
  /** The WhatsApp group. */
  const link = (colour = '#157f46') => (c.link ? row(`${p(rich(c.link.text), 'margin-bottom:10px;')}${button(c.link.label, c.link.url, { outline: true, bg: colour })}`, `2px ${L.side}px 20px`, al) : '');

  const why = () => esc(c.why || `You got this email because you booked or signed up at ${BRAND.domain}.`);
  const foot = (style: 'center' | 'left' | 'band' | 'line' = 'center', colour = '#1b1036') => {
    const ink = style === 'band' ? '#ffffff' : L.link, soft = style === 'band' ? '#ffffff' : L.soft;
    const a = (href: string, text: string) => `<a href="${href}" style="display:inline-block;margin:0 ${style === 'left' || style === 'line' ? '16px 0 0' : '9px'};padding:5px 0;font-size:14px;font-weight:600;color:${ink};text-decoration:none;">${text}</a>`;
    const links = `${a(BRAND.whatsappLink, 'WhatsApp')} ${a(`mailto:${BRAND.supportEmail}`, 'Email')} ${a(BRAND.instagram, 'Instagram')} ${a(BRAND.url, 'Website')}`;
    const print = `<p style="margin:8px 0 0;font-size:12px;line-height:1.55;color:${soft};">${why()}${c.unsubscribe ? ` <a href="${esc(c.unsubscribe)}" style="color:${soft};text-decoration:underline;">Unsubscribe</a>` : ''}<br>&copy; ${new Date().getFullYear()} ${BRAND.name}. ${BRAND.tagline}.</p>`;
    const help = `<p style="margin:0 0 3px;font-size:14px;line-height:1.5;color:${soft};">Need help? Reply to this email or message us.</p>`;
    if (style === 'band') return `${gap(14)}<tr><td class="pad" align="center" bgcolor="${colour}" style="${fill(colour)}padding:22px ${L.side}px 24px;">${help}${links}${print}</td></tr>`;
    if (style === 'line') return row(`${links}${print}`, `16px ${L.side}px 28px`);
    return row(table(`<tr><td ${style === 'left' ? '' : 'align="center"'} style="padding-top:18px;border-top:1px solid ${L.rule};">${help}${links}${print}</td></tr>`), `16px ${L.side}px 28px`);
  };

  return { L, row, gap, p, image, pic, logo, band, pair, h1, title, label, chip, intro, say, outro, digits, small, code, tripRows, list, facts, amount, box, button, cta, link, foot, esc, rich, table, fill,
    done: (...parts: string[]) => ({ look: L, inner: parts.join('') }) };
}

/** A photo that every mail app can show, cut to shape. */
export function photoUrl(url?: string | null, w = 1200, h = 620) {
  if (!url) return null;
  const full = url.startsWith('/') ? BRAND.url + url : url;
  if (!/^https:\/\//.test(full)) return null;
  return full.includes('res.cloudinary.com') ? full.replace('/upload/', `/upload/f_jpg,q_auto,c_fill,g_auto,w_${w},h_${h}/`) : full;
}

/** The whole mail around a design. */
export function page(c: MailContent, { look: L, inner }: { look: Look; inner: string }): string {
  const small = L.width < 560;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="x-apple-disable-message-reformatting">
${/* Must say "light only": with just "light" the Gmail app recolours the mail in dark mode. developers.google.com/workspace/gmail/design/css */ ''}<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>${esc(c.title)}</title>
<style>
  body, table, td, p, a { -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%; }
  table, td { mso-table-lspace:0pt; mso-table-rspace:0pt; }
  .pad img { max-width:100%; }
  @media only screen and (max-width: 620px) {
    .outer { padding:${small ? '16px 10px' : L.bare ? '22px 0 0' : '0'} !important; }
    ${small ? '' : '.card { border-radius:0 !important; border-left:0 !important; border-right:0 !important; }'}
    .pad { padding-left:20px !important; padding-right:20px !important; }
    .title { font-size:24px !important; }
    .huge { font-size:34px !important; }
    .giant { font-size:68px !important; }
    .code { font-size:30px !important; }
    .code-xl { font-size:44px !important; letter-spacing:6px !important; }
    .stack { display:block !important; width:auto !important; border-left:0 !important; }
    .flush { padding-left:0 !important; padding-right:0 !important; }
    .stamp, .stamp img { width:112px !important; }
  }
</style>
<!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->
</head>
<body style="margin:0;padding:0;background:${L.page};font-family:${FONT};color:${L.ink};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;visibility:hidden;mso-hide:all;">${esc(c.preheader)} ${'&zwnj;&nbsp;'.repeat(32)}</div>
${table(`<tr><td class="outer" align="center" style="padding:28px 12px;">
    <table class="card" role="presentation" width="${L.width}" cellpadding="0" cellspacing="0" border="0" style="max-width:${L.width}px;width:100%;${L.bare ? '' : `${fill(L.card)}border-radius:${L.corner}px;border-collapse:separate;overflow:hidden;`}">
      ${inner}
    </table>
  </td></tr>`, `background:${L.page};`)}
</body>
</html>`;
}
