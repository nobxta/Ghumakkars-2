import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth-helpers';
import { b2bDb } from '@/lib/b2b/db';
import { logB2B } from '@/lib/b2b/log';
import { payText, readTerms } from '@/lib/b2b/terms';
import { readEmail } from '@/lib/b2b/validate';
import { withErrorLog } from '@/lib/error-log';

export const runtime = 'nodejs';

const problem = (error: string, status = 400) => NextResponse.json({ error }, { status });

/**
 * PATCH { status }  → pause a seller (login and API keys stop at once) or start them again
 * PATCH { email }   → the email they log in with
 * PATCH { terms }   → their own payment terms, or null for the same as everyone
 */
export const PATCH = withErrorLog('admin', 'B2B seller change', async (request: NextRequest, { params }: { params: { id: string } }) => {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const body = await request.json().catch(() => ({}));

  let change: Record<string, unknown>;
  let message: string;
  if (body?.status === 'active' || body?.status === 'paused') {
    change = { status: body.status };
    message = body.status === 'paused' ? 'Paused this seller' : 'Started this seller again';
  } else if (typeof body?.email === 'string') {
    const email = readEmail(body.email);
    if (!email) return problem('Enter a valid email address.');
    change = { email };
    message = `Changed the login email to ${email}`;
  } else if (body?.terms === null) {
    change = { terms: null };
    message = 'Gave this seller the same payment terms as everyone';
  } else if (body?.terms) {
    const terms = readTerms(body.terms);
    if ('error' in terms) return problem(terms.error);
    change = { terms: terms.value };
    message = `Gave this seller their own payment terms. ${payText(terms.value)}`;
  } else return problem('Invalid request.');

  const { error } = await b2bDb().from('b2b_accounts').update({ ...change, updated_at: new Date().toISOString() }).eq('id', params.id);
  if (error) {
    if (error.code === '23505') return problem('Another seller already uses this email.', 409);
    throw error;
  }
  await logB2B({ kind: 'seller', actor: 'admin', account_id: params.id, message });
  return NextResponse.json({ ok: true });
});
