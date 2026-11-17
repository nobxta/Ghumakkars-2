import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Light per-IP throttle so the public form can't be used to flood the table.
// In-memory is fine here: it resets on deploy, and the unique email index is
// the real guard against duplicates.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const hits = new Map<string, number[]>();

function throttled(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > MAX_PER_WINDOW;
}

export async function POST(request: Request) {
  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  // Honeypot: real users never fill this hidden field. Pretend success for bots.
  if (body?.website) return NextResponse.json({ ok: true });

  const email = String(body?.email || '').trim().toLowerCase();
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
    return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
  }

  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  if (throttled(ip)) {
    return NextResponse.json({ error: 'Too many attempts. Please try again in a few minutes.' }, { status: 429 });
  }

  const source = String(body?.source || 'homepage').slice(0, 40);

  // Link to the account if the visitor is signed in (optional).
  let userId: string | null = null;
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    userId = data.user?.id ?? null;
  } catch {
    /* anonymous visitor */
  }

  try {
    const admin = createAdminClient();
    const { data: existing, error: findError } = await admin
      .from('newsletter_subscribers')
      .select('id, status, user_id')
      .eq('email', email)
      .maybeSingle();
    if (findError) throw findError;

    if (existing) {
      const now = new Date().toISOString();
      const updates: Record<string, any> = { updated_at: now };
      if (existing.status !== 'subscribed') {
        updates.status = 'subscribed';
        updates.subscribed_at = now;
        updates.unsubscribed_at = null;
      }
      if (!existing.user_id && userId) updates.user_id = userId;
      const { error } = await admin.from('newsletter_subscribers').update(updates).eq('id', existing.id);
      if (error) throw error;
      return NextResponse.json({ ok: true, alreadySubscribed: existing.status === 'subscribed' });
    }

    const { error: insertError } = await admin
      .from('newsletter_subscribers')
      .insert({ email, source, user_id: userId });
    // 23505 = unique violation: a parallel request saved it first, which is fine.
    if (insertError && insertError.code !== '23505') throw insertError;

    return NextResponse.json({ ok: true, alreadySubscribed: false });
  } catch (error: any) {
    console.error('Newsletter subscribe failed:', error?.message || error);
    return NextResponse.json({ error: 'Could not subscribe right now. Please try again.' }, { status: 500 });
  }
}
