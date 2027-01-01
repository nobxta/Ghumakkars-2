import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { b2bDb } from '@/lib/b2b/db';
import { logError } from '@/lib/error-log';
import { hitLimit } from '@/lib/rate-limit';
import { logB2B } from './log';
import { sha256 } from './auth';

/** API keys of B2B sellers, and the wrapper every /api/v1 route goes through. */

export interface ApiKey {
  id: string;
  name: string;
  last4: string;
  last_used_at: string | null;
  created_at: string;
}

/** What a route gets to know about the caller. */
export interface ApiSeller {
  id: string;
  company: string;
  send_tickets: boolean;
}

export const MAX_KEYS = 5;
export const CALLS_PER_MINUTE = 60;
const KEY = /^gk_live_[A-Za-z0-9_-]{32}$/;
const USED_EVERY_MS = 60_000;

export async function listKeys(accountId: string): Promise<ApiKey[]> {
  const { data, error } = await b2bDb().from('b2b_api_keys')
    .select('id, name, last4, last_used_at, created_at')
    .eq('account_id', accountId).is('revoked_at', null).order('created_at', { ascending: false });
  if (error) throw error;
  return data as ApiKey[];
}

/** The full key is returned here once and is never readable again. */
export async function createKey(accountId: string, name: string): Promise<{ key: string; row: ApiKey }> {
  const key = `gk_live_${randomBytes(24).toString('base64url')}`;
  const { data, error } = await b2bDb().from('b2b_api_keys')
    .insert({ account_id: accountId, name, key_hash: sha256(key), last4: key.slice(-4) })
    .select('id, name, last4, last_used_at, created_at').single();
  if (error) throw error;
  return { key, row: data as ApiKey };
}

export async function revokeKey(accountId: string, id: string): Promise<void> {
  const { error } = await b2bDb().from('b2b_api_keys')
    .update({ revoked_at: new Date().toISOString() }).eq('id', id).eq('account_id', accountId).is('revoked_at', null);
  if (error) throw error;
}

const NO_STORE = { 'Cache-Control': 'private, no-store' };

export const apiJson = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });

export const apiError = (status: number, code: string, message: string, headers: Record<string, string> = {}) =>
  NextResponse.json({ error: { code, message } }, { status, headers: { ...NO_STORE, ...headers } });

/** Whose key it is, also when the call is refused. */
interface Seen { account: string | null }

const READ_LOG_MS = 60 * 60_000;
const REPEAT_LOG_MS = 10 * 60_000;

/**
 * Every call that fails is in the log, but the same failure only once in ten minutes,
 * so a broken program can't fill it. Calls that only read: one line an hour.
 * New bookings and payments write their own line.
 */
async function logCall(request: NextRequest, answer: Response, account: string | null): Promise<void> {
  const path = request.nextUrl.pathname.replace(/^\/api\/v1/, '').replace(/([0-9a-f]{8})-[0-9a-f-]{27}/, '$1');
  const failed = answer.status >= 400;
  if (!failed && request.method !== 'GET') return;
  const what = failed ? (await answer.clone().json().catch(() => null))?.error : null;
  const who = account || request.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
  if (!hitLimit(`b2b-log:${who}:${what?.code || path.split('/')[1]}`, 1, failed ? REPEAT_LOG_MS : READ_LOG_MS).ok) return;
  await logB2B({
    kind: 'api', actor: 'api', account_id: account, failed,
    message: failed ? `${request.method} ${path} failed (${answer.status}): ${what?.message || 'no reason given'}` : `Their website read ${path.startsWith('/trips') ? 'the trips' : path.endsWith('/ticket') ? 'a ticket' : 'a booking'}`,
  });
}

/** The seller who is calling, or the answer to send when they may not. */
async function checkKey(request: NextRequest, seen: Seen): Promise<Response | ApiSeller> {
  const key = /^Bearer\s+(\S+)$/i.exec(request.headers.get('authorization') || '')?.[1];
  if (!key) return apiError(401, 'missing_api_key', 'Send your API key in the header "Authorization: Bearer YOUR_KEY".');
  const invalid = () => apiError(401, 'invalid_api_key', 'This API key is wrong or was deleted.');
  if (!KEY.test(key)) return invalid();

  const admin = b2bDb();
  const { data: row, error } = await admin.from('b2b_api_keys')
    .select('id, account_id, last_used_at').eq('key_hash', sha256(key)).is('revoked_at', null).maybeSingle();
  if (error) throw error;
  if (!row) return invalid();
  seen.account = row.account_id;

  const limit = hitLimit(`b2b-api:${row.id}`, CALLS_PER_MINUTE, 60_000);
  if ('retryAfter' in limit) {
    return apiError(429, 'too_many_requests', `You can make ${CALLS_PER_MINUTE} calls a minute. Try again in ${limit.retryAfter} seconds.`,
      { 'Retry-After': String(limit.retryAfter) });
  }

  const { data: account, error: accountError } = await admin.from('b2b_accounts').select('id, company, status, send_tickets').eq('id', row.account_id).single();
  if (accountError) throw accountError;
  if (account.status !== 'active') return apiError(403, 'account_paused', 'Your account is paused. Please contact Ghumakkars.');

  // "Last used" only needs to be right to the minute.
  if (!row.last_used_at || Date.now() - new Date(row.last_used_at).getTime() > USED_EVERY_MS) {
    await admin.from('b2b_api_keys').update({ last_used_at: new Date().toISOString() }).eq('id', row.id);
  }
  return account;
}

/** A public API route: checks the key, and always answers errors in the same shape. */
export function apiRoute<C = unknown>(handler: (request: NextRequest, context: C, seller: ApiSeller) => Promise<Response>) {
  return async (request: NextRequest, context: C): Promise<Response> => {
    const seen: Seen = { account: null };
    let answer: Response;
    try {
      const caller = await checkKey(request, seen);
      answer = caller instanceof Response ? caller : await handler(request, context, caller);
    } catch (error) {
      await logError({ category: 'system', process: 'B2B API', error, request, status: 500 });
      answer = apiError(500, 'server_error', 'Something went wrong on our side. Please try again.');
    }
    await logCall(request, answer, seen.account);
    return answer;
  };
}
