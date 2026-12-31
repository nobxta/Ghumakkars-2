import { BRAND } from '@/lib/email-templates';
import { ART } from './art';

/**
 * Draws a written mail: header with the logo, the text, and the contact lines.
 * Tables and inline styles only, because Gmail and Outlook ignore most other things.
 */
export interface Look {
  /** scene = colour, logo and a drawn landscape; logo = white with the logo; postcard = paper with a stamp; band = slim colour line; hero = colour with the title in it. */
  header: 'scene' | 'logo' | 'postcard' | 'band' | 'hero';
  art?: 'ridge' | 'night';
  /** Colour behind the logo. */
  band?: string;
  /** Small text on that colour. */
  tint?: string;
  /** Links and buttons. */
  accent: string;
  label?: string;
  /** Like a letter: no heading. */
  letter?: boolean;
}

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
// A gradient of one colour: Gmail turns plain dark backgrounds around in its dark mode, but leaves pictures.
const fill = (c: string) => `background-color:${c};background-image:linear-gradient(${c},${c});`;

/** Where pictures are blocked, the name shows as text in the same place. */
const logo = (white: boolean, width: number, extra = '') =>
  `<img src="${white ? ART.logoWhite : ART.logo}" width="${width}" height="${Math.round(width * 0.14)}" alt="${BRAND.name}" ${extra || 'style="'}display:block;border:0;width:${width}px;height:auto;font-family:${FONT};font-size:22px;font-weight:800;color:${white ? '#ffffff' : '#6d3fd6'};">`;
/** On white the violet logo; mail apps in dark mode show the white one. */
const logoOnCard = (width: number) => logo(false, width, 'class="on-light" style="')
  + `<!--[if !mso]><!--><span class="on-dark" style="display:none;font-size:0;line-height:0;max-height:0;overflow:hidden;">${logo(true, width)}</span><!--<![endif]-->`;
const home = (inner: string) => `<a href="${BRAND.url}" style="display:inline-block;text-decoration:none;">${inner}</a>`;
const table = (inner: string, more = '') => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"${more}>${inner}</table>`;
const picture = (src: string, height: number) => `<img src="${src}" width="600" height="${height}" alt="" style="display:block;border:0;width:100%;height:auto;">`;

function headerOf(look: Look, title: string) {
  const band = look.band || '#5b30c4';
  const label = look.label ? esc(look.label) : '';
  if (look.header === 'scene') {
    // The colour goes on behind the top of the picture, so no hair line shows between the two rows.
    return `<tr><td class="band" align="center" bgcolor="${band}" style="${fill(band)}padding:34px 24px 6px;">
        ${home(logo(true, 230))}
        <p class="on-band" style="margin:12px 0 0;font-size:14px;line-height:1.4;color:${look.tint || '#ffffff'};">${BRAND.tagline}</p>
      </td></tr>
      <tr><td style="font-size:0;line-height:0;background-image:linear-gradient(${band},${band});background-repeat:no-repeat;background-size:100% 30%;">${picture(ART[look.art || 'ridge'], 100)}</td></tr>`;
  }
  if (look.header === 'postcard') {
    return `<tr><td style="font-size:0;line-height:0;">${picture(ART.airmail, 10)}</td></tr>
      <tr><td class="pad" style="padding:22px 24px 0 36px;">${table(`<tr>
        <td valign="middle">${home(logo(false, 190))}<p class="soft" style="margin:10px 0 0;font-size:13px;line-height:1.4;color:#6b6459;">${BRAND.tagline}</p></td>
        <td class="stamp" width="150" align="right" valign="top" style="width:150px;"><img src="${ART.stamp}" width="150" height="120" alt="" style="display:block;border:0;width:100%;max-width:150px;height:auto;"></td>
      </tr>`)}</td></tr>`;
  }
  if (look.header === 'logo') {
    return `<tr><td class="pad" style="padding:30px 36px 0;">${table(`<tr>
        <td class="line" valign="middle" style="padding-bottom:22px;border-bottom:1px solid #e8e5ef;">${home(logoOnCard(180))}</td>
        <td class="line soft" align="right" valign="middle" style="padding-bottom:22px;border-bottom:1px solid #e8e5ef;font-size:13px;color:#64748b;">${label || `<a class="quiet" href="${BRAND.url}" style="color:#64748b;text-decoration:none;">${BRAND.domain}</a>`}</td>
      </tr>`)}</td></tr>`;
  }
  const line = `${table(`<tr><td valign="middle">${home(logo(true, look.header === 'hero' ? 150 : 170))}</td><td class="on-band" align="right" valign="middle" style="font-size:13px;font-weight:700;color:#ffffff;">${look.header === 'band' ? `<span style="display:inline-block;padding:5px 13px;border:1px solid #ffffff;border-radius:99px;">${label}</span>` : ''}</td></tr>`)}`;
  if (look.header === 'band') return `<tr><td class="pad band" bgcolor="${band}" style="${fill(band)}padding:24px 36px;">${line}</td></tr>`;
  return `<tr><td class="pad band" bgcolor="${band}" style="${fill(band)}padding:28px 36px 36px;">${line}
        <p class="on-band" style="margin:38px 0 8px;font-size:14px;line-height:1.4;font-weight:700;color:#ffffff;">${label}</p>
        <h1 class="on-band title" style="margin:0;font-size:31px;line-height:1.2;font-weight:800;letter-spacing:-.4px;color:#ffffff;">${esc(title)}</h1>
      </td></tr>`;
}

export function renderLook(look: Look, mail: { title: string; showTitle: boolean; preheader: string; body: string }): string {
  const paper = look.header === 'postcard';
  const card = paper ? '#fffdf7' : '#ffffff', page = paper ? '#efe9dc' : '#f3f2f7', rule = paper ? '#e6dcc6' : '#e8e5ef';
  const link = (href: string, text: string) => `<a href="${href}" style="display:inline-block;margin:0 9px;padding:4px 0;font-size:14px;font-weight:700;color:${look.accent};text-decoration:none;">${text}</a>`;
  const heading = mail.showTitle && look.header !== 'hero'
    ? `<h1 class="title ink" style="margin:0 0 16px;font-size:25px;line-height:1.28;font-weight:800;letter-spacing:-.3px;color:#161222;">${esc(mail.title)}</h1>` : '';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="${paper ? 'light' : 'light dark'}">
<meta name="supported-color-schemes" content="${paper ? 'light' : 'light dark'}">
<title>${esc(mail.title)}</title>
<style>
  body, table, td, p, a { -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%; }
  table, td { mso-table-lspace:0pt; mso-table-rspace:0pt; }
  .written img { max-width:100%; height:auto; }
  .written p:last-child, .written ul:last-child, .written ol:last-child { margin-bottom:0 !important; }
  @media only screen and (max-width: 620px) {
    .outer { padding:0 !important; }
    .card { border-radius:0 !important; border-left:0 !important; border-right:0 !important; }
    .pad { padding-left:20px !important; padding-right:20px !important; }
    .title { font-size:23px !important; }
    .stamp, .stamp img { width:112px !important; }
  }${paper ? '' : `
  @media (prefers-color-scheme: dark) {
    body, .page { background:#101218 !important; }
    .card { background:#191c25 !important; border-color:#2b303d !important; }
    .ink, .written h1, .written h2, .written h3 { color:#f1f3f8 !important; }
    .written, .written p, .written li, .written ul, .written ol { color:#d3d8e3 !important; }
    .soft, .quiet { color:#a5adbd !important; }
    .line { border-color:#2b303d !important; }
    .gk-details { background:#222632 !important; border-color:#333949 !important; }
    .gk-details td { color:#d3d8e3 !important; }
    .gk-details td + td { color:#ffffff !important; }
    .written a:not(.gk-button), .foot a { color:#bda6ff !important; }
    .on-light { display:none !important; }
    .on-dark { display:block !important; max-height:none !important; overflow:visible !important; line-height:1.3 !important; }
  }`}
</style>
<!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->
</head>
<body style="margin:0;padding:0;background:${page};font-family:${FONT};color:#161222;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;visibility:hidden;mso-hide:all;">${esc(mail.preheader)} ${'&zwnj;&nbsp;'.repeat(32)}</div>
${table(`<tr><td class="outer" align="center" style="padding:28px 12px;">
    <table class="card" role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;width:100%;background:${card};border:1px solid ${rule};border-radius:16px;border-collapse:separate;overflow:hidden;">
      ${headerOf(look, mail.title)}
      <tr><td class="pad" style="padding:${look.header === 'scene' ? 22 : 28}px 36px 34px;">${heading}${mail.body}</td></tr>
      <tr><td class="pad foot" align="center" style="padding:0 36px ${paper ? 22 : 28}px;">${table(`<tr><td class="line" align="center" style="padding-top:22px;border-top:1px solid ${rule};">
        <p class="soft" style="margin:0 0 6px;font-size:14px;line-height:1.5;color:#5f6472;">Need help? We are one message away.</p>
        ${link(`mailto:${BRAND.supportEmail}`, BRAND.supportEmail)}<br>${link(BRAND.whatsappLink, 'WhatsApp')} ${link(BRAND.instagram, 'Instagram')} ${link(BRAND.url, 'Website')}
        <p class="soft" style="margin:12px 0 0;font-size:12px;line-height:1.5;color:#6b7080;">&copy; ${new Date().getFullYear()} ${BRAND.name}. ${BRAND.tagline}.</p>
      </td></tr>`)}</td></tr>
      ${paper ? `<tr><td style="font-size:0;line-height:0;">${picture(ART.airmail, 10)}</td></tr>` : ''}
    </table>
  </td></tr>`, ` class="page" style="background:${page};"`)}
</body>
</html>`;
}
