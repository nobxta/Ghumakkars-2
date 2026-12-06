/**
 * What we know about a user's Google account, read from their auth record
 * (user_metadata written by /api/auth/google/callback). Safe to use on the
 * client: no server imports.
 */

export type GoogleIdentity = {
  /** Account was created through "Continue with Google". */
  signedUpWithGoogle: boolean;
  /** Name, photo and email exactly as Google sent them. */
  name: string | null;
  givenName: string | null;
  familyName: string | null;
  email: string | null;
  picture: string | null;
  /** First and latest sign-in with Google (ISO dates; may be unknown for early accounts). */
  linkedAt: string | null;
  lastLoginAt: string | null;
};

type AuthLike = {
  email?: string | null;
  created_at?: string | null;
  last_sign_in_at?: string | null;
  user_metadata?: Record<string, unknown> | null;
} | null | undefined;

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

export function googleIdentity(user: AuthLike): GoogleIdentity | null {
  const meta = (user?.user_metadata || {}) as Record<string, unknown>;
  if (!str(meta.google_sub)) return null;
  const signedUp = meta.signup_method === 'google';
  return {
    signedUpWithGoogle: signedUp,
    // Accounts that signed up with Google keep Google's values in the plain
    // fields too; later sign-ins store them under google_* as well.
    name: str(meta.google_name) || (signedUp ? str(meta.full_name) || str(meta.name) : null),
    givenName: str(meta.google_given_name) || (signedUp ? str(meta.given_name) : null),
    familyName: str(meta.google_family_name) || (signedUp ? str(meta.family_name) : null),
    email: str(meta.google_email) || str(user?.email),
    picture: str(meta.google_picture) || str(meta.picture) || str(meta.avatar_url),
    linkedAt: str(meta.google_linked_at) || (signedUp ? str(user?.created_at) : null),
    // Google-only accounts can't sign in any other way, so their last login is a Google one.
    lastLoginAt: str(meta.google_last_login_at) || (signedUp ? str(user?.last_sign_in_at) : null),
  };
}
