import { NextRequest, NextResponse } from 'next/server';
import { checkPassword, endOtherSessions, getSeller, hashPassword } from '@/lib/b2b/auth';
import { b2bDb } from '@/lib/b2b/db';
import { passwordError } from '@/lib/b2b/validate';
import { withErrorLog } from '@/lib/error-log';
import { hitLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';

/** POST { current, password } → a new password. Other devices are logged out. */
export const POST = withErrorLog('auth', 'B2B seller changes password', async (request: NextRequest) => {
  const seller = await getSeller();
  if (!seller) return NextResponse.json({ error: 'Please log in again.' }, { status: 401 });
  const { current, password } = await request.json().catch(() => ({}));
  const bad = passwordError(password);
  if (bad) return NextResponse.json({ error: bad }, { status: 400 });
  if (!hitLimit(`b2b-password:${seller.id}`, 10, 15 * 60_000).ok) {
    return NextResponse.json({ error: 'Too many tries. Please wait 15 minutes and try again.' }, { status: 429 });
  }

  const db = b2bDb();
  const { data, error } = await db.from('b2b_accounts').select('password_hash').eq('id', seller.id).single();
  if (error) throw error;
  if (typeof current !== 'string' || !(await checkPassword(current.slice(0, 200), data.password_hash))) {
    return NextResponse.json({ error: 'Your current password is wrong.' }, { status: 400 });
  }
  const { error: saveError } = await db.from('b2b_accounts')
    .update({ password_hash: await hashPassword(password), updated_at: new Date().toISOString() }).eq('id', seller.id);
  if (saveError) throw saveError;
  await endOtherSessions(seller.id);
  return NextResponse.json({ ok: true });
}, { log4xx: false });
