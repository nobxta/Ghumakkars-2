import { NextRequest, NextResponse } from 'next/server';
import { getSeller } from '@/lib/b2b/auth';
import { b2bDb } from '@/lib/b2b/db';
import { logB2B } from '@/lib/b2b/log';
import { readProfileForm } from '@/lib/b2b/validate';
import { withErrorLog } from '@/lib/error-log';

export const runtime = 'nodejs';

/**
 * PATCH { send_tickets }                → who sends the ticket to the traveller
 * PATCH { first_name, last_name, … }    → the seller's details. The login email stays.
 */
export const PATCH = withErrorLog('system', 'B2B seller profile', async (request: NextRequest) => {
  const seller = await getSeller();
  if (!seller) return NextResponse.json({ error: 'Please log in again.' }, { status: 401 });
  const body = await request.json().catch(() => ({}));

  let changes: Record<string, unknown>;
  if (typeof body?.send_tickets === 'boolean') changes = { send_tickets: body.send_tickets };
  else {
    const form = readProfileForm(body);
    if ('error' in form) return NextResponse.json({ error: form.error }, { status: 400 });
    changes = { ...form.value };
  }
  const { error } = await b2bDb().from('b2b_accounts').update({ ...changes, updated_at: new Date().toISOString() }).eq('id', seller.id);
  if (error) throw error;
  await logB2B({ kind: 'seller', actor: 'seller', account_id: seller.id, message: 'send_tickets' in changes ? (changes.send_tickets ? 'Chose that Ghumakkars sends the tickets' : 'Chose to send their own tickets') : 'Changed their company details' });
  return NextResponse.json({ ok: true });
}, { log4xx: false });
