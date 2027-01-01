import { NextRequest, NextResponse } from 'next/server';
import { checkPassword, getSeller } from '@/lib/b2b/auth';
import { b2bDb } from '@/lib/b2b/db';
import { logB2B } from '@/lib/b2b/log';
import { readEmail } from '@/lib/b2b/validate';
import { sendSecurityCodeEmail } from '@/lib/email';
import { withErrorLog } from '@/lib/error-log';
import { generateOTP, storeOTP, verifyOTP } from '@/lib/otp-store';
import { hitLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';

const problem = (error: string, status = 400) => NextResponse.json({ error }, { status });
const TAKEN = 'This email already belongs to a seller account.';

/**
 * A seller changes the email they log in with.
 * POST { email, current } → mails a code to the new address. POST { email, code } → changes it.
 */
export const POST = withErrorLog('auth', 'B2B seller changes email', async (request: NextRequest) => {
  const seller = await getSeller();
  if (!seller) return problem('Please log in again.', 401);
  if (!hitLimit(`b2b-email:${seller.id}`, 15, 15 * 60_000).ok) return problem('Too many tries. Please wait 15 minutes and try again.', 429);
  const body = await request.json().catch(() => ({}));
  const email = readEmail(body?.email);
  if (!email) return problem('Enter a valid email address.');
  if (email === seller.email) return problem('You already log in with this email.');
  const db = b2bDb();
  const type = `b2b_email:${seller.id}`; // a code only works for the seller who asked for it

  if (!body.code) {
    const { data, error } = await db.from('b2b_accounts').select('password_hash').eq('id', seller.id).single();
    if (error) throw error;
    if (typeof body.current !== 'string' || !(await checkPassword(body.current.slice(0, 200), data.password_hash))) return problem('Your password is wrong.');
    const { data: taken, error: takenError } = await db.from('b2b_accounts').select('id').eq('email', email).maybeSingle();
    if (takenError) throw takenError;
    if (taken) return problem(TAKEN, 409);
    const code = generateOTP();
    await storeOTP(email, code, 10, type);
    try {
      await sendSecurityCodeEmail(email, code, 'email');
    } catch {
      return problem('We couldn’t send the email. Check the address, or try again in a few minutes.', 502);
    }
    return NextResponse.json({ sent: email });
  }

  if (!(await verifyOTP(email, String(body.code).replace(/\s/g, ''), type))) return problem('This code is wrong or has expired. Check your email, or get a new code.');
  const { error } = await db.from('b2b_accounts').update({ email, updated_at: new Date().toISOString() }).eq('id', seller.id);
  if (error) {
    if (error.code === '23505') return problem(TAKEN, 409);
    throw error;
  }
  await logB2B({ kind: 'seller', actor: 'seller', account_id: seller.id, message: `Changed their login email from ${seller.email} to ${email}` });
  return NextResponse.json({ ok: true });
}, { log4xx: false });
