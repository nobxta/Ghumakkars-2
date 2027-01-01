import { NextRequest, NextResponse } from 'next/server';
import { b2bDb } from '@/lib/b2b/db';
import { claimLink, hashPassword, releaseLink } from '@/lib/b2b/auth';
import { logB2B } from '@/lib/b2b/log';
import { passwordError } from '@/lib/b2b/validate';
import { checkRateLimit } from '@/lib/rate-limit';
import { withErrorLog } from '@/lib/error-log';

export const runtime = 'nodejs';

/** New password through a one-time link. Signs the seller out everywhere. */
export const POST = withErrorLog('auth', 'B2B seller new password', async (request: NextRequest) => {
  if (!checkRateLimit(request, 'b2b-reset', 20).ok) {
    return NextResponse.json({ error: 'Too many tries. Please wait 15 minutes and try again.' }, { status: 429 });
  }
  const { token, password } = await request.json().catch(() => ({}));
  const bad = passwordError(password);
  if (bad) return NextResponse.json({ error: bad }, { status: 400 });

  const password_hash = await hashPassword(password);
  const link = await claimLink('reset', String(token || ''));
  if (!link?.account_id) return NextResponse.json({ error: 'This link was already used or has expired. Ask us for a new one.' }, { status: 410 });

  const admin = b2bDb();
  const { error } = await admin.from('b2b_accounts')
    .update({ password_hash, updated_at: new Date().toISOString() }).eq('id', link.account_id);
  if (error) {
    await releaseLink(link.id);
    throw error;
  }
  const { error: sessionError } = await admin.from('b2b_sessions').delete().eq('account_id', link.account_id);
  if (sessionError) throw sessionError;
  await logB2B({ kind: 'seller', actor: 'seller', account_id: link.account_id, message: 'Set a new password' });
  return NextResponse.json({ ok: true });
}, { log4xx: false });
