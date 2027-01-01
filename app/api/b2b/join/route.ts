import { NextRequest, NextResponse } from 'next/server';
import { b2bDb } from '@/lib/b2b/db';
import { claimLink, hashPassword, linkWorks, releaseLink, startSession } from '@/lib/b2b/auth';
import { logB2B } from '@/lib/b2b/log';
import { tellAboutNewSeller } from '@/lib/b2b/notify';
import { passwordError, readJoinForm } from '@/lib/b2b/validate';
import { sendSignupOTPEmail } from '@/lib/email';
import { withErrorLog } from '@/lib/error-log';
import { generateOTP, storeOTP, verifyOTP } from '@/lib/otp-store';
import { checkRateLimit, hitLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';

const CODE = 'b2b_join';
const problem = (error: string, status: number) => NextResponse.json({ error }, { status });
const deadLink = () => problem('This invite link was already used or has expired. Ask us for a new one.', 410);
const emailTaken = () => problem('This email already has a seller account. Log in instead.', 409);

/**
 * A seller fills in the form behind an invite link.
 * Without `code`: checks the form and mails a code to their address. With it: makes the account.
 */
export const POST = withErrorLog('auth', 'B2B seller registration', async (request: NextRequest) => {
  if (!checkRateLimit(request, 'b2b-join', 30).ok) return problem('Too many tries. Please wait 15 minutes and try again.', 429);
  const body = await request.json().catch(() => ({}));
  const form = readJoinForm(body);
  if ('error' in form) return problem(form.error, 400);
  const badPassword = passwordError(body.password);
  if (badPassword) return problem(badPassword, 400);
  if (!body.rules) return problem('Please read the seller rules and agree to them.', 400);

  const { email } = form.value;
  const token = String(body.token || '');
  const db = b2bDb();

  if (!body.code) {
    if (!(await linkWorks('invite', token))) return deadLink();
    const { data: taken, error } = await db.from('b2b_accounts').select('id').eq('email', email).maybeSingle();
    if (error) throw error;
    if (taken) return emailTaken();
    if (!hitLimit(`b2b-join-code:${email}`, 5, 15 * 60_000).ok) return problem('We sent this address several codes already. Please wait 15 minutes.', 429);
    const code = generateOTP();
    await storeOTP(email, code, 10, CODE);
    try {
      await sendSignupOTPEmail(email, code, form.value.first_name);
    } catch {
      return problem('We couldn’t send the email. Check the address, or try again in a few minutes.', 502);
    }
    return NextResponse.json({ sent: email });
  }

  if (!(await verifyOTP(email, String(body.code).replace(/\s/g, ''), CODE))) return problem('This code is wrong or has expired. Check your email, or get a new code.', 400);
  const password_hash = await hashPassword(body.password);
  const link = await claimLink('invite', token);
  if (!link) return deadLink();

  const { data: account, error } = await db.from('b2b_accounts')
    .insert({ ...form.value, password_hash, rules_accepted_at: new Date().toISOString() }).select('id').single();
  if (error) {
    await releaseLink(link.id);
    if (error.code === '23505') return emailTaken();
    throw error;
  }
  await db.from('b2b_links').update({ account_id: account.id }).eq('id', link.id); // so we know who used this invite
  await startSession(account.id);
  await logB2B({ kind: 'seller', actor: 'seller', account_id: account.id, message: `${form.value.company} joined${link.note ? ` with your invite “${link.note}”` : ''} and agreed to the seller rules` });
  // The mail server can be slow. They don't have to wait for it.
  void tellAboutNewSeller({ ...form.value, id: account.id }, link.note);
  return NextResponse.json({ ok: true });
}, { log4xx: false });
