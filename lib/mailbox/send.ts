import MailComposer from 'nodemailer/lib/mail-composer';
import { randomUUID } from 'node:crypto';
import { ADMIN_SENDER_NAMES, isAllowedAdminSender, smtpErrorHint, transporter } from '@/lib/email';
import { logError } from '@/lib/error-log';
import { renderDesign } from './designs';
import { folderPath, inFolder, MailboxError, withMailbox } from './connection';
import { DESIGN_HEADER, DRAFT_HEADER, readFile, readParsed } from './read';
import { MAX_MAIL_BYTES, type ComposeMode, type MailDesign, type MailFileRef, type MailFolder } from './types';

export interface OutgoingMail {
  fromEmail: string;
  fromName: string;
  to: string;
  cc: string;
  bcc: string;
  subject: string;
  html: string;
  text: string;
  files: { filename: string; contentType: string; content: Buffer }[];
  /** Files already on the server: forwarded ones, or those of a reopened draft. */
  keep: MailFileRef[];
  design: MailDesign;
  /** The mail being answered or forwarded. */
  source: { mode: ComposeMode; folder: MailFolder; uid: number } | null;
  /** The draft this replaces, if it was saved before. */
  draftUid: number | null;
}

const bad = (message: string) => new MailboxError(message, 400);
const oneLine = (v: string, max: number) => String(v || '').replace(/[\r\n\0]+/g, ' ').trim().slice(0, max);
const escapeHtml = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const ADDRESS = /^[^\s@<>()",:;]+@[^\s@<>()",:;]+\.[^\s@<>()",:;]+$/;

/**
 * Reads "a@x.com, Name <b@y.com>". Anything unclear is refused, never guessed:
 * a forgotten comma must not send the mail to only one of two people.
 */
function parseAddresses(value: string, label: string, strict: boolean) {
  const entries = oneLine(value, 5000).match(/(?:"[^"]*"|[^",;])+/g) || [];
  const people: { name: string; address: string }[] = [];
  for (const entry of entries.map((e) => e.trim()).filter(Boolean)) {
    const named = entry.match(/^(?:"([^"]*)"|([^"<>@]*?))\s*<([^<>]+)>$/);
    const address = (named ? named[3] : entry).trim();
    if (ADDRESS.test(address)) people.push({ name: (named?.[1] ?? named?.[2] ?? '').trim(), address });
    else if (strict) throw bad(`"${entry.slice(0, 80)}" in ${label} is not a valid email address. Put a comma between two addresses.`);
  }
  return people;
}

function cleanHtml(value: string) {
  return String(value || '')
    .replace(/\0/g, '')
    .replace(/<(script|style|iframe|object|title)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\/?(?:script|style|iframe|object|embed|form|input|button|textarea|select|meta|link|base|html|head|body|title)\b[^>]*>/gi, '')
    .replace(/<!doctype[^>]*>/gi, '')
    .replace(/\son\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(?:javascript|vbscript):/gi, '');
}

const person = (a?: { name?: string; address?: string }) => (a ? (a.name ? `${a.name} <${a.address}>` : a.address || '') : '');
const longDate = (d: Date | null) => d ? d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) : '';

/** The original mail as it appears under a reply or forward, plus the ids that keep the conversation together. */
async function quoteOf(source: NonNullable<OutgoingMail['source']>) {
  const { mail, date } = await readParsed(source.folder, source.uid);
  const from = person(mail.from?.value?.[0]);
  const plain = mail.text || '';
  const inner = mail.html ? cleanHtml(mail.html) : `<div style="white-space:pre-wrap">${escapeHtml(plain)}</div>`;
  const refs = [...(Array.isArray(mail.references) ? mail.references : mail.references ? [mail.references] : []), ...(mail.messageId ? [mail.messageId] : [])];
  if (source.mode === 'forward') {
    const to = Array.isArray(mail.to) ? mail.to.map((t) => t.text).join(', ') : mail.to?.text || '';
    const lines = [`From: ${from}`, `Date: ${longDate(date)}`, `Subject: ${mail.subject || ''}`, `To: ${to}`];
    return {
      html: `<br><div>---------- Forwarded message ----------<br>${lines.map(escapeHtml).join('<br>')}</div><br>${inner}`,
      text: `\n\n---------- Forwarded message ----------\n${lines.join('\n')}\n\n${plain}`,
      inReplyTo: undefined, references: undefined,
    };
  }
  const intro = `On ${longDate(date)}, ${from} wrote:`;
  return {
    html: `<br><div>${escapeHtml(intro)}</div><blockquote style="margin:8px 0 0;padding-left:12px;border-left:2px solid #ccc">${inner}</blockquote>`,
    text: `\n\n${intro}\n${plain.split('\n').map((l) => `> ${l}`).join('\n')}`,
    inReplyTo: mail.messageId, references: refs.length ? refs : undefined,
  };
}

/** The written text in the chosen design, with the original mail below it. */
const layout = (mail: OutgoingMail, quoteHtml: string) =>
  renderDesign(mail.design, { html: cleanHtml(mail.html), text: oneLine(mail.text, 200), subject: oneLine(mail.subject, 300), quoteHtml });

/** The HTML exactly as it would be sent, for the preview. */
export async function previewMail(mail: OutgoingMail): Promise<{ html: string }> {
  const quote = mail.source ? await quoteOf(mail.source) : null;
  return { html: layout(mail, quote?.html || '') };
}

/** Pictures pasted into the text become attached pictures: Gmail does not show "data:" ones. */
function extractPictures(html: string) {
  const pictures: { cid: string; content: Buffer; contentType: string; filename: string }[] = [];
  const out = html.replace(/(<img\b[^>]*?\bsrc\s*=\s*)(["'])data:(image\/[\w.+-]+);base64,([^"']+)\2/gi, (_, head, quote, type, data) => {
    const cid = `${randomUUID()}@ghumakkars.in`;
    pictures.push({ cid, content: Buffer.from(data, 'base64'), contentType: type, filename: `picture-${pictures.length + 1}.${type.split('/')[1].replace(/\W.*$/, '')}` });
    return `${head}${quote}cid:${cid}${quote}`;
  });
  return { html: out, pictures };
}

async function compose(mail: OutgoingMail, draft: boolean) {
  if (!isAllowedAdminSender(mail.fromEmail)) throw bad('This sender address is not allowed.');
  const to = parseAddresses(mail.to, 'To', !draft);
  const cc = parseAddresses(mail.cc, 'Cc', !draft);
  const bcc = parseAddresses(mail.bcc, 'Bcc', !draft);
  const people = to.length + cc.length + bcc.length;
  if (!draft && !people) throw bad('Add at least one email address in To.');
  if (people > 50) throw bad('A mail can go to at most 50 people. Use the newsletter for more.');

  const kept = await Promise.all(mail.keep.slice(0, 30).map(readFile));
  const files = [...kept.map((f) => ({ filename: f.name, contentType: f.type, content: f.content })), ...mail.files];
  if (files.reduce((n, f) => n + f.content.length, 0) > MAX_MAIL_BYTES) throw bad('The attached files are bigger than 20 MB together.');

  // A draft only remembers which mail it answers; the original is added when it is sent.
  const quote = mail.source && !draft ? await quoteOf(mail.source) : null;
  const { html, pictures } = extractPictures(draft ? cleanHtml(mail.html) : layout(mail, quote?.html || ''));

  const name = (ADMIN_SENDER_NAMES as readonly string[]).includes(mail.fromName) ? mail.fromName : ADMIN_SENDER_NAMES[0];
  const node = new MailComposer({
    from: { name, address: mail.fromEmail },
    to, cc,
    // The no-reply address is not for answers, so replies to it go to support.
    replyTo: mail.fromEmail.startsWith('no-reply@') ? 'support@ghumakkars.in' : undefined,
    subject: oneLine(mail.subject, 300),
    text: (mail.text || '') + (quote?.text || ''),
    html,
    inReplyTo: quote?.inReplyTo,
    references: quote?.references,
    messageId: `<${randomUUID()}@ghumakkars.in>`,
    headers: draft ? {
      [DESIGN_HEADER]: mail.design,
      ...(mail.source ? { [DRAFT_HEADER]: `${mail.source.mode}:${mail.source.folder}:${mail.source.uid}` } : {}),
    } : undefined,
    attachments: [...pictures.map((p) => ({ ...p, contentDisposition: 'inline' as const })), ...files],
  }).compile();
  const raw = await node.build();
  // Bcc must not reach the others, but our own copy should show it.
  const own = bcc.length ? Buffer.concat([Buffer.from(`Bcc: ${bcc.map((b) => b.address).join(', ')}\r\n`), raw]) : raw;
  return { raw, own, envelope: { from: mail.fromEmail, to: [...to, ...cc, ...bcc].map((a) => a.address) } };
}

async function removeDraft(uid: number | null) {
  if (!uid) return;
  await inFolder('drafts', true, (client) => client.messageDelete(String(uid), { uid: true }));
}

/** Sends the mail, keeps a copy in Sent and marks the original as answered. */
export async function sendMail(mail: OutgoingMail): Promise<{ warning: string | null }> {
  const { raw, own, envelope } = await compose(mail, false);
  let rejected: string[] = [];
  try {
    const info = await transporter.sendMail({ envelope, raw });
    rejected = (info.rejected || []).map((r: any) => (typeof r === 'string' ? r : r.address));
  } catch (error: any) {
    const hint = smtpErrorHint(error);
    await logError({ category: 'email', process: 'Mailbox: send mail', error, details: { hint, from: mail.fromEmail, to: envelope.to.join(', '), smtpCommand: error?.command, smtpResponse: error?.response } });
    throw new MailboxError(`The mail was not sent. ${hint}.`);
  }

  // The mail is out. A problem from here on must not look like a failed send, or it would be sent twice.
  const warnings = rejected.length ? [`Not delivered to ${rejected.join(', ')}.`] : [];
  try {
    await withMailbox((s) => s.client.append(folderPath(s, 'sent'), own, ['\\Seen']));
  } catch (error) {
    console.error('[Mailbox] Sent, but no copy saved:', error);
    warnings.push('The mail was sent, but its copy could not be saved in Sent.');
  }
  if (mail.source?.mode === 'reply') {
    const { folder, uid } = mail.source;
    await inFolder(folder, true, (client) => client.messageFlagsAdd(String(uid), ['\\Answered', '\\Seen'], { uid: true })).catch(() => {});
  }
  await removeDraft(mail.draftUid).catch(() => {});
  return { warning: warnings.join(' ') || null };
}

/** Saves (or replaces) a draft and returns its new id. */
export async function saveDraft(mail: OutgoingMail): Promise<{ uid: number | null }> {
  const { own } = await compose(mail, true);
  const saved = await withMailbox((s) => s.client.append(folderPath(s, 'drafts'), own, ['\\Draft', '\\Seen']));
  if (!saved) throw new MailboxError('The draft could not be saved.');
  await removeDraft(mail.draftUid).catch(() => {});
  return { uid: saved.uid || null };
}
