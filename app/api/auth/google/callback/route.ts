import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkRateLimit, AUTH_LIMITS } from '@/lib/rate-limit';
import { GOOGLE_CALLBACK_PATH, GOOGLE_FLOW_COOKIE, decodeFlow, exchangeGoogleCode } from '@/lib/google-oauth';
import { findOrCreateGoogleUser, siteBaseUrl, startSession } from '@/lib/google-session';
import { ensureOAuthProfile } from '@/lib/oauth-profile';
import { logError } from '@/lib/error-log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Step 2 of "Continue with Google": Google sends the browser back here.
 * Verify the answer, find or create the account, save the profile in the
 * database, sign the user in, then send them on (to the "add your mobile
 * number" step when the profile has no phone yet).
 */
export async function GET(request: NextRequest) {
  const base = siteBaseUrl(request);
  const cookieStore = cookies();
  const flow = decodeFlow(cookieStore.get(GOOGLE_FLOW_COOKIE)?.value);
  cookieStore.set(GOOGLE_FLOW_COOKIE, '', { path: '/api/auth/google', maxAge: 0 });

  const fail = (reason: string) => NextResponse.redirect(new URL(`/auth/signin?error=${reason}`, base));

  const limit = checkRateLimit(request, 'googleCallback', AUTH_LIMITS.signin * 3);
  if (limit.ok === false) return fail('google_busy');

  const { searchParams } = new URL(request.url);
  if (searchParams.get('error')) return fail('google_cancelled');
  const code = searchParams.get('code');
  const state = searchParams.get('state');
  // Missing/old cookie or a state we didn't issue: start again.
  if (!code || !flow || !state || state !== flow.state) return fail('google_failed');

  try {
    const google = await exchangeGoogleCode(code, `${base}${GOOGLE_CALLBACK_PATH}`, flow);
    const admin = createAdminClient();
    const user = await findOrCreateGoogleUser(admin, google);
    const profile = await ensureOAuthProfile(admin, user, flow.ref);

    const server = await createClient();
    await startSession(admin, server, google.email);

    let destination = flow.next;
    if (profile.role === 'admin') destination = '/admin';
    else if (!profile.phone) destination = `/auth/complete-profile?next=${encodeURIComponent(flow.next)}`;
    return NextResponse.redirect(new URL(destination, base));
  } catch (e) {
    console.error('[google/callback] sign-in failed:', e);
    void logError({ category: 'auth', process: 'Google sign-in', error: e, request });
    return fail('google_failed');
  }
}
