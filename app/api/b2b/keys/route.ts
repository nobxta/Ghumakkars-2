import { NextRequest, NextResponse } from 'next/server';
import { getSeller } from '@/lib/b2b/auth';
import { MAX_KEYS, createKey, listKeys, revokeKey } from '@/lib/b2b/keys';
import { logB2B } from '@/lib/b2b/log';
import { withErrorLog } from '@/lib/error-log';

export const runtime = 'nodejs';

const signedOut = () => NextResponse.json({ error: 'Please log in again.' }, { status: 401 });

/** POST { name } → a new key, shown once. */
export const POST = withErrorLog('system', 'B2B create API key', async (request: NextRequest) => {
  const seller = await getSeller();
  if (!seller) return signedOut();
  const body = await request.json().catch(() => ({}));
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 60) : '';
  if (!name) return NextResponse.json({ error: 'Give the key a name, such as “Website”.' }, { status: 400 });
  if ((await listKeys(seller.id)).length >= MAX_KEYS) {
    return NextResponse.json({ error: `You can have ${MAX_KEYS} keys. Delete one first.` }, { status: 400 });
  }
  const made = await createKey(seller.id, name);
  await logB2B({ kind: 'api', actor: 'seller', account_id: seller.id, message: `Made the API key “${name}”` });
  return NextResponse.json(made);
}, { log4xx: false });

/** DELETE ?id= → the key stops working at once. */
export const DELETE = withErrorLog('system', 'B2B delete API key', async (request: NextRequest) => {
  const seller = await getSeller();
  if (!seller) return signedOut();
  const id = request.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Which key?' }, { status: 400 });
  const name = (await listKeys(seller.id)).find((k) => k.id === id)?.name;
  await revokeKey(seller.id, id);
  if (name) await logB2B({ kind: 'api', actor: 'seller', account_id: seller.id, message: `Deleted the API key “${name}”` });
  return NextResponse.json({ ok: true });
}, { log4xx: false });
