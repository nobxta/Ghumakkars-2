import type { FetchMessageObject, MessageStructureObject, SearchObject } from 'imapflow';
import { simpleParser, type AddressObject, type Attachment, type ParsedMail } from 'mailparser';
import { folderPath, inFolder, mailboxAccount, MailboxError, withMailbox } from './connection';
import type { ComposeMode, MailAction, MailAddress, MailDetail, MailFileRef, MailFolder, MailFolderCount, MailList, MailSummary } from './types';
import { isMailDesign, isMailFolder, MAIL_FOLDERS } from './types';

const MAX_READ_BYTES = 40 * 1024 * 1024;

// ───────────────────────── Folder counts ─────────────────────────

export async function folderCounts(): Promise<MailFolderCount[]> {
  return withMailbox(async (s) => {
    // One question for all folders instead of one each.
    const list = await s.client.list({ statusQuery: { messages: true, unseen: true } });
    return MAIL_FOLDERS.flatMap((folder) => {
      const st = list.find((l) => l.path === s.paths[folder])?.status;
      return s.paths[folder] ? [{ folder, total: st?.messages || 0, unseen: st?.unseen || 0 }] : [];
    });
  });
}

let unread: { value: number; expires: number } | null = null;
export const forgetUnread = () => { unread = null; };

/** Unread mails in the inbox, for the menu badge. Asked on every page change, so kept for a minute. */
export async function unreadCount(): Promise<number> {
  if (unread && unread.expires > Date.now()) return unread.value;
  const value = await withMailbox(async (s) => {
    const st = await s.client.status(folderPath(s, 'inbox'), { unseen: true });
    return (st && st.unseen) || 0;
  });
  unread = { value, expires: Date.now() + 60_000 };
  return value;
}

// ───────────────────────── List and search ─────────────────────────

const OWN_FOLDERS: MailFolder[] = ['sent', 'drafts'];

export async function listMail(opts: {
  folder: MailFolder; limit: number; query?: string; address?: string; filter?: 'unread' | 'starred';
}): Promise<MailList> {
  const { folder, limit, query, address, filter } = opts;
  const folders = await folderCounts();
  return inFolder(folder, false, async (client) => {
    // Each search returns one list of ids; a mail must be in all of them.
    const searches: SearchObject[] = [{
      all: true,
      ...(filter === 'unread' ? { seen: false } : {}),
      ...(filter === 'starred' ? { flagged: true } : {}),
    }];
    if (address) {
      searches.push(OWN_FOLDERS.includes(folder)
        ? { from: address }
        // "Received … for <address>" also finds mails where the address was in Bcc.
        : { or: [{ to: address }, { cc: address }, { header: { received: `for <${address}>` } }] });
    }
    if (query) searches.push({ or: [{ from: query }, { to: query }, { subject: query }, { body: query }] });

    let uids: number[] | null = null;
    for (const q of searches) {
      const found = (await client.search(q, { uid: true })) || [];
      const keep = new Set(found);
      uids = uids ? uids.filter((u) => keep.has(u)) : found;
    }
    const all = await newestFirst(client, uids || []);
    const page = all.slice(0, limit);
    const messages = page.length ? await fetchSummaries(client, folder, page) : [];
    return { account: mailboxAccount(), folders, messages, total: all.length };
  });
}

/**
 * Sorts by arrival time. Ids alone are nearly the same order, but a mail that
 * was moved back into a folder gets a new id and would jump to the top.
 * Very large folders use the ids, so opening them stays fast.
 */
async function newestFirst(client: import('imapflow').ImapFlow, uids: number[]): Promise<number[]> {
  const byId = [...uids].sort((a, b) => b - a);
  if (byId.length < 2 || byId.length > 3000) return byId;
  const rows = await client.fetchAll(byId.join(','), { uid: true, internalDate: true }, { uid: true });
  const at = new Map(rows.map((r) => [r.uid, r.internalDate ? new Date(r.internalDate).getTime() : 0]));
  return byId.sort((a, b) => (at.get(b) || 0) - (at.get(a) || 0) || b - a);
}

async function fetchSummaries(client: import('imapflow').ImapFlow, folder: MailFolder, uids: number[]): Promise<MailSummary[]> {
  const rows = await client.fetchAll(uids.join(','), {
    uid: true, flags: true, envelope: true, internalDate: true, bodyStructure: true,
    // The text is nearly always the first part; its start is enough for a preview line.
    bodyParts: [{ key: '1', maxLength: 3000 }, { key: '1.1', maxLength: 3000 }],
  }, { uid: true });
  const place = new Map(uids.map((u, i) => [u, i]));
  return rows.map((m) => summary(folder, m)).sort((a, b) => place.get(a.uid)! - place.get(b.uid)!);
}

const toAddress = (a: { name?: string; address?: string }): MailAddress => ({ name: (a.name || '').trim(), address: (a.address || '').toLowerCase() });

function summary(folder: MailFolder, m: FetchMessageObject): MailSummary {
  const env = m.envelope;
  const date = m.internalDate || env?.date;
  return {
    folder,
    uid: m.uid,
    subject: env?.subject || '',
    from: env?.from?.[0] ? toAddress(env.from[0]) : null,
    to: (env?.to || []).map(toAddress),
    date: date ? new Date(date).toISOString() : null,
    seen: !!m.flags?.has('\\Seen'),
    starred: !!m.flags?.has('\\Flagged'),
    answered: !!m.flags?.has('\\Answered'),
    hasAttachments: parts(m.bodyStructure).some((p) => p.disposition === 'attachment'),
    snippet: snippet(m),
  };
}

function parts(node?: MessageStructureObject): MessageStructureObject[] {
  return node ? [node, ...(node.childNodes || []).flatMap(parts)] : [];
}

function snippet(m: FetchMessageObject): string {
  const texts = parts(m.bodyStructure).filter((p) => /^text\/(plain|html)$/i.test(p.type || ''));
  const part = texts.find((p) => /plain/i.test(p.type)) || texts[0];
  const raw = part && m.bodyParts?.get(part.part || '1');
  if (!raw) return '';
  let bytes: Buffer = raw;
  const encoding = (part.encoding || '').toLowerCase();
  if (encoding === 'base64') bytes = Buffer.from(raw.toString('ascii').replace(/[^A-Za-z0-9+/]/g, ''), 'base64');
  if (encoding === 'quoted-printable') {
    bytes = Buffer.from(raw.toString('latin1').replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))), 'latin1');
  }
  let text: string;
  try { text = new TextDecoder((part.parameters?.charset as string) || 'utf-8').decode(bytes); } catch { text = bytes.toString('utf8'); }
  if (/html/i.test(part.type)) {
    text = text.replace(/<!--[\s\S]*?(-->|$)/g, ' ').replace(/<(style|script|head|title)[\s\S]*?(<\/\1>|$)/gi, ' ').replace(/<[^>]*(>|$)/g, ' ');
  }
  return text
    .replace(/&(nbsp|zwnj|shy|#847|#8199);/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&#0?39;/g, "'")
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[\u00ad\u034f\u200b-\u200f\u2007\u2060\ufeff\ufffd]/g, '')
    .replace(/\s+/g, ' ').trim().slice(0, 160);
}

// ───────────────────────── One mail ─────────────────────────

interface Loaded { mail: ParsedMail; flags: Set<string>; date: Date | null }

// Opening a mail, then its files, then replying would parse it three times.
const recent = new Map<string, { mail: ParsedMail; date: Date | null; at: number }>();
const RECENT_MS = 5 * 60_000;

async function load(folder: MailFolder, uid: number): Promise<Loaded> {
  return inFolder(folder, false, async (client) => {
    const key = `${folder}:${client.mailbox ? client.mailbox.uidValidity : ''}:${uid}`;
    const head = await client.fetchOne(String(uid), { uid: true, flags: true, size: true, internalDate: true }, { uid: true });
    if (!head) throw new MailboxError('This mail is no longer in this folder.', 404);
    const flags = head.flags || new Set<string>();
    for (const [k, v] of recent) if (Date.now() - v.at > RECENT_MS) recent.delete(k);
    const hit = recent.get(key);
    if (hit) return { ...hit, flags };
    if ((head.size || 0) > MAX_READ_BYTES) throw new MailboxError('This mail is too big to open here. Open it in Hostinger webmail.', 413);
    // Reading the source does not mark the mail as read; the page does that itself.
    const full = await client.fetchOne(String(uid), { uid: true, source: true }, { uid: true });
    if (!full || !full.source) throw new MailboxError('This mail is no longer in this folder.', 404);
    const mail = await simpleParser(full.source, { skipTextToHtml: true });
    const date = mail.date || (head.internalDate ? new Date(head.internalDate) : null);
    if ((head.size || 0) < 10 * 1024 * 1024) {
      recent.set(key, { mail, date, at: Date.now() });
      if (recent.size > 5) recent.delete(recent.keys().next().value!);
    }
    return { mail, flags, date };
  });
}

function addresses(value?: AddressObject | AddressObject[]): MailAddress[] {
  return (Array.isArray(value) ? value : value ? [value] : [])
    .flatMap((v) => v.value.flatMap((a) => (a.group ? a.group : [a])))
    .filter((a) => a.address)
    .map(toAddress);
}

/** Pictures placed inside the text are already shown there, so they are not listed as files. */
const isInline = (a: Attachment) => !!a.related && /^image\//.test(a.contentType || '');

export const DRAFT_HEADER = 'x-gk-draft-of';
export const DESIGN_HEADER = 'x-gk-design';
const toDesign = (v: unknown) => (isMailDesign(v) ? v : 'brand');

export async function readMail(folder: MailFolder, uid: number): Promise<MailDetail> {
  const { mail, flags, date } = await load(folder, uid);
  const [mode, ofFolder, ofUid] = String(mail.headers.get(DRAFT_HEADER) || '').split(':');
  return {
    folder,
    uid,
    subject: mail.subject || '',
    from: addresses(mail.from)[0] || null,
    to: addresses(mail.to),
    cc: addresses(mail.cc),
    bcc: addresses(mail.bcc),
    replyTo: addresses(mail.replyTo),
    date: date ? date.toISOString() : null,
    seen: flags.has('\\Seen'),
    starred: flags.has('\\Flagged'),
    answered: flags.has('\\Answered'),
    html: mail.html || null,
    text: mail.text || '',
    attachments: mail.attachments
      .map((a, index) => ({ index, name: a.filename || `file-${index + 1}`, type: a.contentType || 'application/octet-stream', size: a.size, inline: isInline(a) }))
      .filter((a) => !a.inline)
      .map(({ inline, ...a }) => a),
    draftOf: folder === 'drafts' && isMailFolder(ofFolder) && Number(ofUid) > 0
      ? { mode: mode as ComposeMode, folder: ofFolder, uid: Number(ofUid) }
      : null,
    draftDesign: folder === 'drafts' && mail.headers.has(DESIGN_HEADER) ? toDesign(mail.headers.get(DESIGN_HEADER)) : null,
  };
}

export async function readParsed(folder: MailFolder, uid: number): Promise<{ mail: ParsedMail; date: Date | null }> {
  return load(folder, uid);
}

export async function readFile(ref: MailFileRef): Promise<{ name: string; type: string; content: Buffer }> {
  const { mail } = await load(ref.folder, ref.uid);
  const file = mail.attachments[ref.index];
  if (!file) throw new MailboxError('This file is no longer in the mail.', 404);
  return { name: file.filename || `file-${ref.index + 1}`, type: file.contentType || 'application/octet-stream', content: file.content };
}

/** The other mails of the same conversation, oldest first (inbox and sent). */
export async function readConversation(folder: MailFolder, uid: number): Promise<MailSummary[]> {
  const { mail } = await load(folder, uid);
  const refs = Array.isArray(mail.references) ? mail.references : mail.references ? [mail.references] : [];
  const root = refs[0] || mail.inReplyTo || mail.messageId;
  if (!root) return [];
  const earlier = Array.from(new Set([root, ...refs.slice(-8), ...(mail.inReplyTo ? [mail.inReplyTo] : [])]));
  const query: SearchObject = {
    or: [
      ...earlier.map((id) => ({ header: { 'message-id': id } })),
      { header: { references: root } },
      { header: { 'in-reply-to': root } },
      ...(mail.messageId && mail.messageId !== root ? [{ header: { 'in-reply-to': mail.messageId } }] : []),
    ],
  };
  const out: MailSummary[] = [];
  for (const place of ['inbox', 'sent'] as MailFolder[]) {
    out.push(...await inFolder(place, false, async (client) => {
      const uids = ((await client.search(query, { uid: true })) || []).filter((u) => !(place === folder && u === uid)).slice(-30);
      return uids.length ? fetchSummaries(client, place, uids) : [];
    }).catch((e) => { if (e instanceof MailboxError && e.status === 404) return []; throw e; }));
  }
  return out.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
}

// ───────────────────────── Actions ─────────────────────────

/** Marks or moves mails. Nothing here deletes for good. Returns the new ids after a move, for Undo. */
export async function changeMail(folder: MailFolder, uids: number[], action: MailAction): Promise<{ moved: { folder: MailFolder; uids: number[] } | null }> {
  forgetUnread();
  return inFolder(folder, true, async (client, s) => {
    const range = uids.join(',');
    const done = (ok: unknown) => {
      if (!ok) throw new MailboxError('The mail server did not accept the change. Refresh and try again.');
    };
    switch (action) {
      case 'read': done(await client.messageFlagsAdd(range, ['\\Seen'], { uid: true })); return { moved: null };
      case 'unread': done(await client.messageFlagsRemove(range, ['\\Seen'], { uid: true })); return { moved: null };
      case 'star': done(await client.messageFlagsAdd(range, ['\\Flagged'], { uid: true })); return { moved: null };
      case 'unstar': done(await client.messageFlagsRemove(range, ['\\Flagged'], { uid: true })); return { moved: null };
      default: {
        if (action === folder) return { moved: null };
        const result = await client.messageMove(range, folderPath(s, action), { uid: true });
        done(result);
        const map = result && result.uidMap;
        return { moved: map ? { folder: action, uids: Array.from(map.values()) } : null };
      }
    }
  });
}
