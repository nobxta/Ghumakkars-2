import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth-helpers';
import { createAdminClient } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET                         → every newsletter subscriber, newest first
 * PATCH { id, status }        → mark subscribed / unsubscribed
 * DELETE ?id=<uuid>           → remove one email from the list
 */
export async function GET() {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const { data, error } = await createAdminClient()
    .from('newsletter_subscribers')
    .select('id, email, status, source, user_id, subscribed_at, unsubscribed_at, created_at')
    .order('created_at', { ascending: false })
    .limit(10000);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ subscribers: data || [] });
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const { id, status } = await request.json().catch(() => ({}));
  if (typeof id !== 'string' || (status !== 'subscribed' && status !== 'unsubscribed')) {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }
  const now = new Date().toISOString();
  const updates =
    status === 'subscribed'
      ? { status, subscribed_at: now, unsubscribed_at: null, updated_at: now }
      : { status, unsubscribed_at: now, updated_at: now };

  const { data, error } = await createAdminClient()
    .from('newsletter_subscribers')
    .update(updates)
    .eq('id', id)
    .select('id, email, status, source, user_id, subscribed_at, unsubscribed_at, created_at')
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ subscriber: data });
}

export async function DELETE(request: NextRequest) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const id = request.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Missing id.' }, { status: 400 });
  const { error } = await createAdminClient().from('newsletter_subscribers').delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
