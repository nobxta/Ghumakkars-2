import type { NextRequest } from 'next/server';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { findAuthUserByEmail } from '@/lib/supabase/find-user';
import { getSiteUrl } from '@/lib/site-url';
import type { GoogleProfile } from '@/lib/google-oauth';

/**
 * Where the site is reached from. In production the server sits behind a
 * proxy, so the request's own origin may be an internal address — use the
 * configured site URL there; in development use whatever host we're on.
 */
export function siteBaseUrl(request: NextRequest): string {
  if (process.env.NODE_ENV === 'production') return getSiteUrl();
  return new URL(request.url).origin;
}

/**
 * The user's account for this Google email: the existing one when they already
 * signed up with email (same person — Google has verified the address), or a
 * new one with no password.
 */
export async function findOrCreateGoogleUser(admin: SupabaseClient, google: GoogleProfile): Promise<User> {
  const now = new Date().toISOString();
  // What Google told us, kept under google_* so admins can see it without
  // touching the user's own name/photo fields.
  const googleFields = (meta: Record<string, unknown>) => ({
    google_sub: google.sub,
    google_email: google.email,
    google_name: google.name || null,
    google_given_name: google.givenName || null,
    google_family_name: google.familyName || null,
    google_picture: google.picture,
    google_linked_at: typeof meta.google_linked_at === 'string' ? meta.google_linked_at : now,
    google_last_login_at: now,
  });

  const existing = await findAuthUserByEmail(admin, google.email);
  if (existing) {
    const meta = (existing.user_metadata || {}) as Record<string, unknown>;
    const { data, error } = await admin.auth.admin.updateUserById(existing.id, {
      ...(!existing.email_confirmed_at ? { email_confirm: true } : {}),
      // Keep their own name/phone; only fill a missing photo from Google.
      user_metadata: {
        ...meta,
        ...googleFields(meta),
        ...(meta.avatar_url ? {} : { avatar_url: google.picture }),
      },
    });
    if (!error && data.user) return data.user;
    return existing as User;
  }

  const { data, error } = await admin.auth.admin.createUser({
    email: google.email,
    email_confirm: true,
    user_metadata: {
      ...googleFields({}),
      avatar_url: google.picture,
      picture: google.picture,
      full_name: google.name,
      name: google.name,
      given_name: google.givenName,
      family_name: google.familyName,
      signup_method: 'google',
    },
  });
  if (error || !data.user) {
    // Created by a parallel request a moment ago?
    const again = await findAuthUserByEmail(admin, google.email);
    if (again) return again as User;
    throw error || new Error('Could not create user');
  }
  return data.user;
}

/**
 * Sign the user in: mint a one-time login token server-side (no email is
 * sent) and redeem it straight away, which writes the normal session cookies.
 * The rest of the site — pages, RLS, API routes — keeps working unchanged.
 */
export async function startSession(
  admin: SupabaseClient,
  server: SupabaseClient,
  email: string,
): Promise<void> {
  const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  const tokenHash = data?.properties?.hashed_token;
  if (error || !tokenHash) throw error || new Error('Could not create login token');

  const { error: verifyError } = await server.auth.verifyOtp({ token_hash: tokenHash, type: 'magiclink' });
  if (verifyError) throw verifyError;
}
