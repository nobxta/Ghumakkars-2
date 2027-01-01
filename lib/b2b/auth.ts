import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { b2bDb } from '@/lib/b2b/db';
import type { PayTerms } from '@/lib/b2b/terms';

/**
 * Login for B2B sellers. Kept apart from customer accounts on purpose: a seller
 * is a row in b2b_accounts with its own password and its own session cookie.
 *
 * Passwords are stored with scrypt. Session tokens, one-time links and API keys
 * are long random values, so only their SHA-256 is stored.
 */

export interface Seller {
  id: string;
  company: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  gst_number: string | null;
  status: 'active' | 'paused';
  /** We send the ticket to the traveller. False: the seller sends their own. */
  send_tickets: boolean;
  /** Their own payment terms. Null: the same as everyone. */
  terms: PayTerms | null;
  /** When they agreed to the seller rules. */
  rules_accepted_at: string | null;
}
const SELLER_COLUMNS = 'id, company, first_name, last_name, email, phone, gst_number, status, send_tickets, terms, rules_accepted_at';

const COOKIE = 'gk_b2b';
const SESSION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');
const randomToken = () => randomBytes(32).toString('base64url');

/* ---------- Passwords ---------- */

const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) => scrypt(password, salt, 64, (e, key) => (e ? reject(e) : resolve(key))));

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString('base64')}$${(await derive(password, salt)).toString('base64')}`;
}

// Checked when the email is unknown, so both answers take the same time.
const NO_ACCOUNT = `scrypt$${randomBytes(16).toString('base64')}$${randomBytes(64).toString('base64')}`;

export async function checkPassword(password: string, stored: string = NO_ACCOUNT): Promise<boolean> {
  const [, salt, hash] = stored.split('$');
  const expected = Buffer.from(hash, 'base64');
  const actual = await derive(password, Buffer.from(salt, 'base64'));
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/* ---------- Sessions ---------- */

export async function startSession(accountId: string): Promise<void> {
  const token = randomToken();
  const expires = new Date(Date.now() + SESSION_DAYS * DAY_MS);
  const admin = b2bDb();
  const { error } = await admin.from('b2b_sessions').insert({
    token_hash: sha256(token), account_id: accountId, expires_at: expires.toISOString(),
  });
  if (error) throw error;
  // Old sessions of this seller have no other clean-up.
  await admin.from('b2b_sessions').delete().eq('account_id', accountId).lt('expires_at', new Date().toISOString());
  cookies().set(COOKIE, token, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', expires,
  });
}

export async function endSession(): Promise<void> {
  const token = cookies().get(COOKIE)?.value;
  cookies().delete(COOKIE);
  if (!token) return;
  const { error } = await b2bDb().from('b2b_sessions').delete().eq('token_hash', sha256(token));
  if (error) throw error;
}

/** Signs the seller out everywhere except here, after a new password. */
export async function endOtherSessions(accountId: string): Promise<void> {
  const { error } = await b2bDb().from('b2b_sessions').delete()
    .eq('account_id', accountId).neq('token_hash', sha256(cookies().get(COOKIE)?.value || ''));
  if (error) throw error;
}

/** The signed-in seller, or null. A paused seller counts as signed out. */
export const getSeller = cache(async (): Promise<Seller | null> => {
  const token = cookies().get(COOKIE)?.value;
  if (!token) return null;
  const admin = b2bDb();
  const { data: session, error } = await admin
    .from('b2b_sessions').select('account_id')
    .eq('token_hash', sha256(token)).gt('expires_at', new Date().toISOString()).maybeSingle();
  if (error) throw error;
  if (!session) return null;
  const { data: seller, error: sellerError } = await admin
    .from('b2b_accounts').select(SELLER_COLUMNS).eq('id', session.account_id).eq('status', 'active').maybeSingle();
  if (sellerError) throw sellerError;
  return seller as Seller | null;
});

/* ---------- One-time links (invite, new password) ---------- */

export type LinkKind = 'invite' | 'reset';
export const LINK_DAYS: Record<LinkKind, number> = { invite: 7, reset: 1 };

export async function createLink(kind: LinkKind, by: string, { accountId = null as string | null, note = null as string | null } = {}) {
  const token = randomToken();
  const { data, error } = await b2bDb().from('b2b_links').insert({
    kind, token_hash: sha256(token), account_id: accountId, note, created_by: by,
    expires_at: new Date(Date.now() + LINK_DAYS[kind] * DAY_MS).toISOString(),
  }).select('id').single();
  if (error) throw error;
  return { id: data.id as string, path: `/b2b/${kind === 'invite' ? 'join' : 'reset'}/${token}` };
}

/** Does this link still work? Doesn't use it up. */
export async function linkWorks(kind: LinkKind, token: string): Promise<boolean> {
  const { data, error } = await b2bDb().from('b2b_links').select('id')
    .eq('kind', kind).eq('token_hash', sha256(token)).is('used_at', null).gt('expires_at', new Date().toISOString()).maybeSingle();
  if (error) throw error;
  return !!data;
}

/** Uses the link up, in one step so it can't be used twice. Null when it is used, expired or wrong. */
export async function claimLink(kind: LinkKind, token: string): Promise<{ id: string; account_id: string | null; note: string | null } | null> {
  const now = new Date().toISOString();
  const { data, error } = await b2bDb().from('b2b_links').update({ used_at: now })
    .eq('kind', kind).eq('token_hash', sha256(token)).is('used_at', null).gt('expires_at', now)
    .select('id, account_id, note').maybeSingle();
  if (error) throw error;
  return data;
}

/** Gives a claimed link back when what it was for didn't work out. */
export async function releaseLink(id: string): Promise<void> {
  await b2bDb().from('b2b_links').update({ used_at: null }).eq('id', id);
}
