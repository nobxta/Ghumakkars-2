import { NextRequest, NextResponse } from 'next/server';
import { b2bDb } from '@/lib/b2b/db';
import { checkPassword, startSession } from '@/lib/b2b/auth';
import { logB2B } from '@/lib/b2b/log';
import { checkRateLimit, hitLimit } from '@/lib/rate-limit';
import { withErrorLog } from '@/lib/error-log';

export const runtime = 'nodejs';

const WINDOW_MS = 15 * 60 * 1000;

export const POST = withErrorLog('auth', 'B2B seller login', async (request: NextRequest) => {
  const body = await request.json().catch(() => ({}));
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password.slice(0, 200) : '';
  if (!email || !password) return NextResponse.json({ error: 'Enter your email and password.' }, { status: 400 });

  const byIp = checkRateLimit(request, 'b2b-login', 30);
  const byEmail = hitLimit(`b2b-login-email:${email}`, 10, WINDOW_MS);
  if (!byIp.ok || !byEmail.ok) {
    return NextResponse.json({ error: 'Too many tries. Please wait 15 minutes and try again.' }, { status: 429 });
  }

  const admin = b2bDb();
  const { data: account, error } = await admin.from('b2b_accounts')
    .select('id, password_hash, status').eq('email', email).maybeSingle();
  if (error) throw error;
  if (!(await checkPassword(password, account?.password_hash))) {
    if (account) await logB2B({ kind: 'seller', actor: 'seller', account_id: account.id, failed: true, message: 'Tried to log in with a wrong password' });
    return NextResponse.json({ error: 'Wrong email or password.' }, { status: 401 });
  }
  if (account.status !== 'active') {
    await logB2B({ kind: 'seller', actor: 'seller', account_id: account.id, failed: true, message: 'Tried to log in while paused' });
    return NextResponse.json({ error: 'Your account is paused. Please message us on WhatsApp.' }, { status: 403 });
  }

  await startSession(account.id);
  await admin.from('b2b_accounts').update({ last_login_at: new Date().toISOString() }).eq('id', account.id);
  await logB2B({ kind: 'seller', actor: 'seller', account_id: account.id, message: 'Logged in' });
  return NextResponse.json({ ok: true });
}, { log4xx: false });
