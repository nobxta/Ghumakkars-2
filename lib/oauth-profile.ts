import type { SupabaseClient, User } from '@supabase/supabase-js';

/**
 * Profile helpers for Google (OAuth) sign-ups.
 *
 * Email sign-ups create their profile in /api/auth/verify-signup-otp. Google
 * users skip that route, so the OAuth callback creates the profile here, with
 * no phone number yet: /auth/complete-profile asks for it right after.
 */

/** A referral code may be applied this long after the account is created. */
export const REFERRAL_WINDOW_MS = 24 * 60 * 60 * 1000;

export function cleanReferralCode(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20) : '';
}

function namesFromGoogle(user: User): { first: string; last: string; full: string } {
  const meta = (user.user_metadata || {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const full = str(meta.full_name) || str(meta.name);
  let first = str(meta.given_name) || str(meta.first_name);
  let last = str(meta.family_name) || str(meta.last_name);
  if (!first && full) {
    const parts = full.split(/\s+/);
    first = parts[0] || '';
    if (!last) last = parts.slice(1).join(' ');
  }
  if (!first) first = (user.email || '').split('@')[0] || 'Traveller';
  return { first, last, full: `${first} ${last}`.trim() };
}

async function generateReferralCode(admin: SupabaseClient, userId: string): Promise<string> {
  try {
    const { data, error } = await admin.rpc('generate_referral_code');
    if (!error && data) return data as string;
  } catch {
    // fall through
  }
  return userId.substring(0, 8).toUpperCase() + Math.random().toString(36).substring(2, 6).toUpperCase();
}

/**
 * Link a new user to the person who referred them. Returns false when the
 * code is unknown or is the user's own. Never throws.
 */
export async function applyReferral(
  admin: SupabaseClient,
  user: { id: string; email: string; name: string },
  code: string,
): Promise<boolean> {
  if (!code) return false;
  const { data: referrer } = await admin
    .from('profiles')
    .select('id, email, first_name, last_name, full_name')
    .eq('referral_code', code)
    .maybeSingle();
  if (!referrer || referrer.id === user.id) return false;

  const { error: updateError } = await admin
    .from('profiles')
    .update({ referred_by: referrer.id })
    .eq('id', user.id)
    .is('referred_by', null);
  if (updateError) {
    console.error('Referral link failed:', updateError);
    return false;
  }

  const referrerName =
    referrer.full_name ||
    [referrer.first_name, referrer.last_name].filter(Boolean).join(' ') ||
    'Unknown';
  try {
    await admin.from('referrals').insert([
      {
        referrer_id: referrer.id,
        referred_user_id: user.id,
        referral_code: code,
        reward_status: 'pending',
        referrer_name: referrerName,
        referrer_email: referrer.email || '',
        referred_user_name: user.name,
        referred_user_email: user.email,
      },
    ]);
  } catch (e) {
    console.error('Referral record creation failed:', e);
  }
  return true;
}

export type EnsuredProfile = {
  id: string;
  role: string | null;
  phone: string | null;
  isNew: boolean;
};

/**
 * Make sure a signed-in OAuth user has a profile row. Existing profiles (for
 * example an email user who now taps "Continue with Google") are left as they
 * are, except that a missing photo is filled from Google.
 */
export async function ensureOAuthProfile(
  admin: SupabaseClient,
  user: User,
  referralCode: string,
): Promise<EnsuredProfile> {
  const avatar = (() => {
    const meta = (user.user_metadata || {}) as Record<string, unknown>;
    const url = meta.avatar_url || meta.picture;
    return typeof url === 'string' && url ? url : null;
  })();

  const { data: existing } = await admin
    .from('profiles')
    .select('id, role, phone, phone_number, avatar_url')
    .eq('id', user.id)
    .maybeSingle();

  if (existing) {
    if (!existing.avatar_url && avatar) {
      await admin.from('profiles').update({ avatar_url: avatar }).eq('id', user.id);
    }
    return {
      id: existing.id,
      role: existing.role,
      phone: existing.phone || existing.phone_number || null,
      isNew: false,
    };
  }

  const names = namesFromGoogle(user);
  const email = (user.email || '').toLowerCase();
  const { error } = await admin.from('profiles').insert([
    {
      id: user.id,
      email,
      first_name: names.first,
      last_name: names.last || null,
      full_name: names.full,
      avatar_url: avatar,
      role: 'user',
      email_verified: true,
      referral_code: await generateReferralCode(admin, user.id),
      wallet_balance: 0,
    },
  ]);
  if (error) {
    // A parallel request may have just created it — re-read before giving up.
    const { data: again } = await admin.from('profiles').select('id, role, phone').eq('id', user.id).maybeSingle();
    if (again) return { id: again.id, role: again.role, phone: again.phone, isNew: false };
    throw error;
  }

  if (referralCode) {
    await applyReferral(admin, { id: user.id, email, name: names.full }, referralCode);
  }

  return { id: user.id, role: 'user', phone: null, isNew: true };
}
