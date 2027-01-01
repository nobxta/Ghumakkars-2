import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth-helpers';
import { b2bDb } from '@/lib/b2b/db';
import { logB2B } from '@/lib/b2b/log';
import { LINK_DAYS, createLink } from '@/lib/b2b/auth';
import { getSiteUrl } from '@/lib/site-url';
import { withErrorLog } from '@/lib/error-log';

export const runtime = 'nodejs';

/**
 * POST { kind: 'invite', note? }       → registration link for a new seller
 * POST { kind: 'reset', account_id }   → link to set a new password
 * The link is returned once; only its hash is stored.
 */
export const POST = withErrorLog('admin', 'B2B link', async (request: NextRequest) => {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const { kind, note, account_id } = await request.json().catch(() => ({}));
  if (kind !== 'invite' && !(kind === 'reset' && typeof account_id === 'string')) {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }
  const link = await createLink(kind, auth.user.id, kind === 'invite'
    ? { note: typeof note === 'string' ? note.trim().slice(0, 120) || null : null }
    : { accountId: account_id });
  const name = typeof note === 'string' && note.trim().slice(0, 120);
  await logB2B(kind === 'invite'
    ? { kind: 'seller', actor: 'admin', message: `Made an invite link${name ? ` for ${name}` : ''}` }
    : { kind: 'seller', actor: 'admin', account_id, message: 'Made a link for a new password' });
  return NextResponse.json({ url: `${getSiteUrl()}${link.path}`, days: LINK_DAYS[kind as 'invite' | 'reset'] });
});

/** DELETE ?id= → an open invite stops working. */
export const DELETE = withErrorLog('admin', 'B2B cancel invite', async (request: NextRequest) => {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const id = request.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Missing id.' }, { status: 400 });
  const { data, error } = await b2bDb().from('b2b_links').delete().eq('id', id).eq('kind', 'invite').is('used_at', null).select('note').maybeSingle();
  if (error) throw error;
  if (data) await logB2B({ kind: 'seller', actor: 'admin', message: `Cancelled the invite link${data.note ? ` for ${data.note}` : ''}` });
  return NextResponse.json({ ok: true });
});
