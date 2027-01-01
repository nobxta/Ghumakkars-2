import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Mail scanners open every link, so opening one never unsubscribes: it leads to the page with the button. */
export async function GET(request: NextRequest) {
  const t = request.nextUrl.searchParams.get('t');
  if (!t) return NextResponse.json({ ready: true });
  return new NextResponse(null, { status: 302, headers: { Location: `/unsubscribe?t=${encodeURIComponent(t)}` } });
}

/**
 * Stops newsletters for the person who got this link. Called by the page and by the "Unsubscribe"
 * button of Gmail and Yahoo, which allows no login and no second question. ?undo=1 turns them on again.
 */
export async function POST(request: NextRequest) {
  const t = request.nextUrl.searchParams.get('t') || '', undo = request.nextUrl.searchParams.get('undo') === '1';
  if (t === 'test') return NextResponse.json({ ok: true });
  if (!UUID.test(t)) return NextResponse.json({ error: 'This link is not complete. Please open it from the email again.' }, { status: 404 });
  try {
    const db = createAdminClient({ fresh: true });
    const found = await db.from('newsletter_sends').select('email').eq('id', t).maybeSingle();
    if (found.error) throw found.error;
    if (!found.data) return NextResponse.json({ error: 'This link does not work any more. Write to support@ghumakkars.in and we will take you off the list.' }, { status: 404 });
    const { email } = found.data, now = new Date().toISOString();
    const status = undo
      ? { status: 'subscribed', subscribed_at: now, unsubscribed_at: null, updated_at: now }
      : { status: 'unsubscribed', unsubscribed_at: now, updated_at: now };
    const changed = await db.from('newsletter_subscribers').update(status).eq('email', email).select('id');
    if (changed.error) throw changed.error;
    if (!changed.data?.length) {
      const user = await db.from('profiles').select('id').eq('email', email).limit(1).maybeSingle();
      const { error } = await db.from('newsletter_subscribers').insert({ email, source: 'email link', user_id: user.data?.id ?? null, ...status });
      if (error) throw error;
    }
    return NextResponse.json({ ok: true });
  } catch (error: any) {
    console.error('Unsubscribe failed:', error?.message || error);
    return NextResponse.json({ error: 'That did not work right now. Please try again in a minute.' }, { status: 500 });
  }
}
