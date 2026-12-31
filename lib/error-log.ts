import { AsyncLocalStorage } from 'node:async_hooks';
import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';

/**
 * Error logging for the admin "Error Logs" page (table: error_logs).
 * The table prunes itself (7 days / newest 500), so log freely — but never secrets.
 * logError() never throws: a broken logger must not break the request it is logging.
 */

export type ErrorCategory = 'auth' | 'otp' | 'email' | 'payment' | 'booking' | 'webhook' | 'admin' | 'system';
export type ErrorLevel = 'error' | 'warning';

export interface LogErrorInput {
  category: ErrorCategory;
  process: string;
  message?: string;
  error?: unknown;
  level?: ErrorLevel;
  code?: string | number | null;
  status?: number;
  request?: Request;
  userId?: string | null;
  userEmail?: string | null;
  bookingId?: string | null;
  details?: Record<string, unknown>;
}

const SECRET_KEY = /password|passwd|^otp$|otp_?code|token|secret|signature|cvv|card_?number|authorization|cookie|api_?key/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/* ---------- The real error behind a failure ---------- */

/** Text of anything thrown: Error, Supabase error, or Razorpay's { error: { description } }. */
function textOf(e: any): string {
  if (typeof e === 'string') return e;
  const text = e?.message || e?.error?.description || e?.description || e?.error_description;
  if (typeof text === 'string' && text) {
    // OpenSSL: "F0260100:error:0A00010B:SSL routines:fn:wrong version number:file.c:78:" → the readable part
    return text.replace(/[0-9A-F]{6,}:error:[0-9A-F]+:SSL routines:[^:]*:([^:]+):[\s\S]*$/i, 'SSL $1').trim();
  }
  return '';
}

const codeOf = (e: any) => e?.code ?? e?.error?.code ?? e?.responseCode ?? null;

/** The error plus everything that caused it, outermost first ("fetch failed" → "connect ECONNREFUSED …"). */
function causeChain(error: any): any[] {
  const chain: any[] = [];
  let e = error;
  while (e && chain.length < 5 && !chain.includes(e)) {
    chain.push(e);
    e = e.cause ?? (Array.isArray(e.errors) ? e.errors[0] : null);
  }
  return chain;
}

/** One line with the full reason: "fetch failed. Cause: SSL wrong version number (ERR_SSL_WRONG_VERSION_NUMBER)". */
function fullMessage(error: any): string {
  const parts: string[] = [];
  causeChain(error).forEach((e, i) => {
    const text = textOf(e);
    const code = codeOf(e);
    const line = i > 0 && code && !text.includes(String(code)) ? (text ? `${text} (${code})` : String(code)) : text;
    if (line && !parts.some((p) => p.includes(line))) parts.push(line);
  });
  return parts.join('. Cause: ') || (error ? JSON.stringify(error)?.slice(0, 500) || String(error) : '');
}

/** Everything a developer needs from the error object itself. */
function errorDetails(error: any): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!error || typeof error !== 'object') return out;
  const causes = causeChain(error).slice(1).map((e) => ({ message: textOf(e), code: codeOf(e) }));
  if (causes.length) out.causes = causes;
  if (typeof error.details === 'string' && error.details) out.db_details = error.details;
  if (typeof error.hint === 'string' && error.hint) out.db_hint = error.hint;
  if (error.stack) out.stack = String(error.stack).split('\n').slice(0, 12).join('\n').slice(0, 1000);
  return out;
}

/**
 * Most routes catch their error, console.error() it, and answer with a vague
 * "Failed to …". While a wrapped route runs we remember what it printed, so
 * the log can keep the real error and not the vague one.
 */
interface Caught { note: string; error: any; at: number }
interface Scope { route: string; method: string; caught: Caught[] }

// On globalThis: route bundles and dev reloads each get their own copy of this file.
const shared = globalThis as unknown as { __errorLogScope?: AsyncLocalStorage<Scope> };

function requestScope(): AsyncLocalStorage<Scope> {
  if (shared.__errorLogScope) return shared.__errorLogScope;
  const storage = (shared.__errorLogScope = new AsyncLocalStorage<Scope>());
  const original = console.error;
  console.error = (...args: any[]) => {
    try {
      const scope = storage.getStore();
      if (scope && scope.caught.length < 10) remember(scope, args);
    } catch {
      // never let this break a console.error
    }
    original.apply(console, args);
  };
  return storage;
}

function remember(scope: Scope, args: any[]) {
  const note = typeof args[0] === 'string' ? args[0] : '';
  if (note.startsWith('[ErrorLog]')) return;
  const rest = note ? args.slice(1) : args;
  const error = rest.find((a) => a && typeof a === 'object' && textOf(a)) ?? rest.find((a) => typeof a === 'string' && a);
  if (error || note) scope.caught.push({ note: note.replace(/[:\s]+$/, ''), error: error ?? note, at: Date.now() });
}

export async function logError(input: LogErrorInput): Promise<void> {
  try {
    const err = input.error as any;
    const scope = shared.__errorLogScope?.getStore();
    const message = truncate(input.message || fullMessage(err) || 'Unknown error', 1000);
    const code = input.code ?? causeChain(err).map(codeOf).find((c) => c != null) ?? null;

    console.error(`[ErrorLog] ${input.category} / ${input.process}: ${message}`, code ? `(code ${code})` : '');

    const req = input.request;
    const userAgent = req?.headers.get('user-agent') || null;
    let userId = input.userId ?? null;
    let userEmail = input.userEmail ?? null;
    if (req && !userId && !userEmail) {
      ({ userId, userEmail } = await sessionUser());
    }

    const details: Record<string, unknown> = { ...(input.details || {}), ...errorDetails(err) };

    await createAdminClient().from('error_logs').insert({
      level: input.level || 'error',
      category: input.category,
      process: truncate(input.process, 120),
      message,
      code: code == null ? null : truncate(String(code), 80),
      user_id: userId && UUID.test(userId) ? userId : null,
      user_email: userEmail ? truncate(userEmail.toLowerCase().trim(), 200) : null,
      booking_id: input.bookingId && UUID.test(input.bookingId) ? input.bookingId : null,
      route: req ? new URL(req.url).pathname : scope?.route ?? null,
      method: req?.method || scope?.method || null,
      status: input.status ?? null,
      ip: req ? clientIp(req) : null,
      user_agent: userAgent ? truncate(userAgent, 400) : null,
      device: userAgent ? describeDevice(userAgent) : null,
      details: Object.keys(details).length ? sanitize(details) : null,
    });
  } catch (loggingError) {
    console.error('[ErrorLog] Failed to write error log:', loggingError);
  }
}

// Request body fields worth showing on a log entry. Everything else (passwords, OTPs...) is ignored.
const SAFE_BODY_FIELDS = [
  'email', 'userEmail', 'bookingId', 'booking_id', 'tripId', 'trip_id', 'status', 'action', 'type', 'event',
  'amount', 'paymentMethod', 'payment_method', 'payment_mode', 'razorpay_order_id', 'razorpay_payment_id', 'couponCode',
];

/**
 * Wrap a route handler: logs thrown errors and every 5xx response (as errors),
 * plus 4xx responses (as warnings) unless `log4xx` is false. 401/403 are skipped
 * unless listed in `alsoLog`, since they are usually just a logged-out user.
 */
export function withErrorLog<C = any>(
  category: ErrorCategory,
  process: string,
  handler: (request: NextRequest, context: C) => Promise<Response> | Response,
  options: { log4xx?: boolean; alsoLog?: number[] } = {}
) {
  return async (request: NextRequest, context: C): Promise<Response> => {
    const requestCopy = request.method === 'GET' ? null : request.clone();
    const scope: Scope = { route: new URL(request.url).pathname, method: request.method, caught: [] };
    let response: Response;
    try {
      response = await requestScope().run(scope, async () => handler(request, context));
    } catch (error) {
      const reqBody = await safeBody(requestCopy);
      await logError({
        category,
        process,
        error,
        request,
        status: 500,
        userEmail: typeof reqBody.email === 'string' ? reqBody.email : undefined,
        details: Object.keys(reqBody).length ? { request: reqBody } : undefined,
      });
      return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
    }

    const finishedAt = Date.now();
    const status = response.status;
    const authStatus = status === 401 || status === 403;
    const shouldLog =
      status >= 500 ||
      (status >= 400 && options.log4xx !== false && (!authStatus || options.alsoLog?.includes(status)));

    if (shouldLog) {
      const body = await response.clone().json().catch(() => null);
      const reqBody = await safeBody(requestCopy);
      const shown = body?.error || body?.message || `HTTP ${status}`;
      // Only an error printed right before the answer is its cause. Earlier
      // ones may be unrelated, so they are listed but never blamed.
      const last = scope.caught[scope.caught.length - 1];
      const real = status >= 500 && last && finishedAt - last.at <= 50 ? last.error : null;
      const extra: Record<string, unknown> = {};
      if (Object.keys(reqBody).length) extra.request = reqBody;
      if (real && fullMessage(real) !== shown) extra.shown_to_user = shown;
      if (scope.caught.length > (real ? 1 : 0)) {
        extra.also_printed = scope.caught.slice(0, real ? -1 : undefined).map((c) => [c.note, fullMessage(c.error)].filter(Boolean).join(': '));
      }
      await logError({
        category,
        process,
        level: status >= 500 ? 'error' : 'warning',
        error: real ?? undefined,
        message: real ? undefined : shown,
        code: real ? causeChain(real).map(codeOf).find((c) => c != null) ?? status : status,
        status,
        request,
        userEmail: typeof reqBody.email === 'string' ? reqBody.email : undefined,
        bookingId: typeof (reqBody.bookingId ?? reqBody.booking_id) === 'string'
          ? String(reqBody.bookingId ?? reqBody.booking_id)
          : undefined,
        details: extra,
      });
    }
    return response;
  };
}

async function safeBody(request: Request | null): Promise<Record<string, unknown>> {
  if (!request) return {};
  try {
    const text = await request.text();
    if (!text) return {};
    const json = JSON.parse(text);
    if (!json || typeof json !== 'object') return {};
    const picked: Record<string, unknown> = {};
    for (const key of SAFE_BODY_FIELDS) {
      if (json[key] !== undefined && typeof json[key] !== 'object') picked[key] = json[key];
    }
    return picked;
  } catch {
    return {};
  }
}

async function sessionUser(): Promise<{ userId: string | null; userEmail: string | null }> {
  try {
    const { getSession } = await import('@/lib/auth-helpers');
    const session = await getSession();
    return { userId: session?.user.id ?? null, userEmail: session?.user.email ?? null };
  } catch {
    return { userId: null, userEmail: null };
  }
}

function clientIp(request: Request): string | null {
  const forwarded = request.headers.get('x-forwarded-for');
  return forwarded?.split(',')[0].trim() || request.headers.get('x-real-ip') || null;
}

/** 'Chrome 130 · Android · Mobile' — good enough to spot device-specific problems. */
export function describeDevice(ua: string): string {
  const browser =
    match(ua, /Edg(?:e|A|iOS)?\/(\d+)/, 'Edge') ||
    match(ua, /OPR\/(\d+)/, 'Opera') ||
    match(ua, /SamsungBrowser\/(\d+)/, 'Samsung Internet') ||
    match(ua, /(?:Chrome|CriOS)\/(\d+)/, 'Chrome') ||
    match(ua, /(?:Firefox|FxiOS)\/(\d+)/, 'Firefox') ||
    match(ua, /Version\/(\d+).*Safari/, 'Safari') ||
    (/node|undici|axios|curl|razorpay/i.test(ua) ? 'Server' : 'Unknown browser');

  const os = /Windows/.test(ua) ? 'Windows'
    : /Android/.test(ua) ? 'Android'
    : /iPhone|iPad|iPod/.test(ua) ? 'iOS'
    : /Mac OS X/.test(ua) ? 'macOS'
    : /Linux/.test(ua) ? 'Linux'
    : null;

  const type = /iPad|Tablet/.test(ua) ? 'Tablet' : /Mobi|Android|iPhone/.test(ua) ? 'Mobile' : os ? 'Desktop' : null;
  return [browser, os, type].filter(Boolean).join(' · ');
}

function match(ua: string, re: RegExp, name: string): string | null {
  const m = ua.match(re);
  return m ? `${name} ${m[1]}` : null;
}

function sanitize(value: unknown, depth = 0): unknown {
  if (value == null || typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'string') return truncate(value, 1000);
  if (depth > 4) return '[…]';
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => sanitize(v, depth + 1));
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(value as Record<string, unknown>).slice(0, 40)) {
      out[key] = SECRET_KEY.test(key) ? '[redacted]' : sanitize(v, depth + 1);
    }
    return out;
  }
  return String(value);
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}
