import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, AUTH_LIMITS } from '@/lib/rate-limit';
import {
  GOOGLE_CALLBACK_PATH,
  GOOGLE_FLOW_COOKIE,
  encodeFlow,
  googleAuthUrl,
  googleConfig,
  newGoogleFlow,
  safeNextPath,
} from '@/lib/google-oauth';
import { cleanReferralCode } from '@/lib/oauth-profile';
import { siteBaseUrl } from '@/lib/google-session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Step 1 of "Continue with Google": send the browser to Google's account picker. */
export async function GET(request: NextRequest) {
  const base = siteBaseUrl(request);
  const fail = (reason: string) => NextResponse.redirect(new URL(`/auth/signin?error=${reason}`, base));

  const limit = checkRateLimit(request, 'googleStart', AUTH_LIMITS.signin * 3);
  if (limit.ok === false) return fail('google_busy');

  const config = googleConfig();
  if (!config) {
    console.error('[google/start] GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are not set');
    return fail('google_unavailable');
  }

  const { searchParams } = new URL(request.url);
  const flow = newGoogleFlow(safeNextPath(searchParams.get('next')), cleanReferralCode(searchParams.get('ref')));
  const response = NextResponse.redirect(googleAuthUrl(config.clientId, `${base}${GOOGLE_CALLBACK_PATH}`, flow));
  response.cookies.set(GOOGLE_FLOW_COOKIE, encodeFlow(flow), {
    httpOnly: true,
    secure: base.startsWith('https://'),
    sameSite: 'lax',
    path: '/api/auth/google',
    maxAge: 600,
  });
  return response;
}
