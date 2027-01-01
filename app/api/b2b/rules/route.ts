import { NextResponse } from 'next/server';
import { getSeller } from '@/lib/b2b/auth';
import { b2bDb } from '@/lib/b2b/db';
import { logB2B } from '@/lib/b2b/log';
import { withErrorLog } from '@/lib/error-log';

export const runtime = 'nodejs';

/** A seller who joined before there were rules agrees to them. */
export const POST = withErrorLog('auth', 'B2B seller agrees to the rules', async () => {
  const seller = await getSeller();
  if (!seller) return NextResponse.json({ error: 'Please log in again.' }, { status: 401 });
  if (seller.rules_accepted_at) return NextResponse.json({ ok: true });
  const { error } = await b2bDb().from('b2b_accounts').update({ rules_accepted_at: new Date().toISOString() }).eq('id', seller.id);
  if (error) throw error;
  await logB2B({ kind: 'seller', actor: 'seller', account_id: seller.id, message: 'Agreed to the seller rules' });
  return NextResponse.json({ ok: true });
}, { log4xx: false });
