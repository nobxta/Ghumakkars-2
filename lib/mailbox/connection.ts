import { ImapFlow } from 'imapflow';
import type { MailFolder } from './types';

/**
 * One shared IMAP connection to the Hostinger mailbox (the same login that
 * sends mail). Logging in takes about a second, so the connection is kept for
 * a few minutes; imapflow queues the work of parallel requests by itself.
 */

const IDLE_MS = 3 * 60_000;

interface Session { client: ImapFlow; paths: Record<MailFolder, string> }
interface Store { session?: Promise<Session>; client?: ImapFlow; timer?: NodeJS.Timeout }

// On globalThis so dev reloads and separate route bundles share one connection.
const store: Store = ((globalThis as any).__gkMailbox ??= {});

export class MailboxError extends Error {
  constructor(message: string, readonly status = 502) { super(message); }
}

export const mailboxAccount = () => process.env.SMTP_USER || '';

function settings() {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!user || !pass) throw new MailboxError('The email login (SMTP_USER / SMTP_PASS) is not set on this server.', 503);
  const smtp = process.env.SMTP_HOST || 'smtp.hostinger.com';
  const host = process.env.IMAP_HOST || smtp.replace(/^smtp\./, 'imap.');
  const port = parseInt(process.env.IMAP_PORT || '993');
  return { host, port, secure: port === 993, auth: { user, pass } };
}

const FLAG: Record<Exclude<MailFolder, 'inbox'>, { use: string; name: RegExp }> = {
  sent: { use: '\\Sent', name: /(^|[./])sent( items| mail)?$/i },
  drafts: { use: '\\Drafts', name: /(^|[./])drafts?$/i },
  junk: { use: '\\Junk', name: /(^|[./])(junk|spam)$/i },
  trash: { use: '\\Trash', name: /(^|[./])(trash|deleted items)$/i },
};

async function open(): Promise<Session> {
  const client = new ImapFlow({
    ...settings(),
    logger: false,
    connectionTimeout: 15_000,
    greetingTimeout: 10_000,
    socketTimeout: 60_000,
  });
  store.client = client;
  // Only the newest connection may clear the shared one; an old one can close late.
  const forget = () => { if (store.client === client) store.session = undefined; };
  // Without a listener a dropped connection would crash the whole server.
  client.on('error', forget);
  client.on('close', forget);
  try {
    await client.connect();
  } catch (error: any) {
    if (error?.authenticationFailed) throw new MailboxError('The mail server refused the login. Check SMTP_USER / SMTP_PASS.');
    throw new MailboxError('Could not reach the mail server. Try again in a minute.');
  }
  const list = await client.list();
  const paths = { inbox: 'INBOX' } as Record<MailFolder, string>;
  for (const [folder, rule] of Object.entries(FLAG)) {
    const hit = list.find((l) => l.specialUse === rule.use) || list.find((l) => rule.name.test(l.path));
    if (hit) paths[folder as MailFolder] = hit.path;
  }
  return { client, paths };
}

async function session(): Promise<Session> {
  const held = store.session;
  const current = held && (await held.catch(() => null));
  if (current?.client.usable) return current;
  // Parallel requests share the same new login instead of opening one each.
  if (!store.session || store.session === held) {
    const next = open();
    store.session = next;
    next.catch(() => { if (store.session === next) store.session = undefined; });
  }
  return store.session!;
}

/** Runs `work` on the shared connection and closes it after a few quiet minutes. */
export async function withMailbox<T>(work: (s: Session) => Promise<T>): Promise<T> {
  const s = await session();
  clearTimeout(store.timer);
  try {
    return await work(s);
  } finally {
    clearTimeout(store.timer);
    store.timer = setTimeout(() => {
      if (store.client === s.client) store.session = undefined;
      s.client.logout().catch(() => {});
    }, IDLE_MS);
    store.timer.unref?.();
  }
}

export function folderPath(s: Session, folder: MailFolder): string {
  const path = s.paths[folder];
  if (!path) throw new MailboxError(`This mailbox has no ${folder} folder.`, 404);
  return path;
}

/** Runs `work` with one folder selected. Read-only unless `write` is set. */
export async function inFolder<T>(folder: MailFolder, write: boolean, work: (client: ImapFlow, s: Session) => Promise<T>): Promise<T> {
  return withMailbox(async (s) => {
    const lock = await s.client.getMailboxLock(folderPath(s, folder), { readOnly: !write });
    try {
      return await work(s.client, s);
    } finally {
      lock.release();
    }
  });
}
