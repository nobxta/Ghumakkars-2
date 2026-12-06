import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkRateLimit, AUTH_LIMITS } from '@/lib/rate-limit';
import { withErrorLog } from '@/lib/error-log';
import { sendWhatsApp, welcomeMessage } from '@/lib/whatsapp';
import { sendWelcomeEmailFor } from '@/lib/welcome-email';
import { applyReferral, cleanReferralCode, ensureOAuthProfile, REFERRAL_WINDOW_MS } from '@/lib/oauth-profile';

export const runtime = 'nodejs';

/**
 * GET: what the "complete your profile" step needs to show.
 * POST: save the required details (name, mobile number) and an optional
 * referral code for a signed-in user, typically right after Google sign-up.
 */
async function getUserOr401() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

function canUseReferral(createdAt: string | null | undefined, referredBy: string | null | undefined) {
  if (referredBy) return false;
  const created = createdAt ? new Date(createdAt).getTime() : 0;
  return Number.isFinite(created) && Date.now() - created < REFERRAL_WINDOW_MS;
}

async function handleGET() {
  const user = await getUserOr401();
  if (!user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 });

  const admin = createAdminClient();
  await ensureOAuthProfile(admin, user, '');
  const { data: profile } = await admin
    .from('profiles')
    .select('first_name, last_name, phone, phone_number, referred_by, created_at, avatar_url, email')
    .eq('id', user.id)
    .single();

  return NextResponse.json({
    firstName: profile?.first_name || '',
    lastName: profile?.last_name || '',
    email: profile?.email || user.email || '',
    avatarUrl: profile?.avatar_url || null,
    hasPhone: Boolean(profile?.phone || profile?.phone_number),
    canAddReferral: canUseReferral(profile?.created_at || user.created_at, profile?.referred_by),
  });
}

async function handlePOST(request: NextRequest) {
  const limit = checkRateLimit(request, 'completeProfile', AUTH_LIMITS.signin);
  if (limit.ok === false) {
    return NextResponse.json(
      { error: 'Too many attempts. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } },
    );
  }

  const user = await getUserOr401();
  if (!user) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const firstName = typeof body.firstName === 'string' ? body.firstName.trim() : '';
  const lastName = typeof body.lastName === 'string' ? body.lastName.trim() : '';
  const phone = typeof body.phone === 'string' ? body.phone.replace(/\D/g, '') : '';
  const referralCode = cleanReferralCode(body.referralCode);

  if (firstName.length < 2) {
    return NextResponse.json({ error: 'First name must be at least 2 characters' }, { status: 400 });
  }
  if (firstName.length > 50 || lastName.length > 50) {
    return NextResponse.json({ error: 'Name is too long' }, { status: 400 });
  }
  if (!/^[6-9]\d{9}$/.test(phone)) {
    return NextResponse.json({ error: 'Please enter a valid 10-digit mobile number' }, { status: 400 });
  }

  const admin = createAdminClient();
  await ensureOAuthProfile(admin, user, '');

  const { data: profile } = await admin
    .from('profiles')
    .select('phone, phone_number, referred_by, created_at, referral_code')
    .eq('id', user.id)
    .single();

  // One account per mobile number, same as email sign-up.
  const { data: taken } = await admin
    .from('profiles')
    .select('id')
    .or(`phone.eq.${phone},phone_number.eq.${phone}`)
    .neq('id', user.id)
    .limit(1);
  if (taken && taken.length > 0) {
    return NextResponse.json(
      { error: 'This mobile number is already linked to another account. Sign in with that account or use a different number.' },
      { status: 409 },
    );
  }

  if (referralCode) {
    if (referralCode === profile?.referral_code) {
      return NextResponse.json({ error: "You can't use your own referral code" }, { status: 400 });
    }
    if (!canUseReferral(profile?.created_at || user.created_at, profile?.referred_by)) {
      return NextResponse.json({ error: 'A referral code can only be added when you first sign up' }, { status: 400 });
    }
  }

  const hadPhone = Boolean(profile?.phone || profile?.phone_number);
  const fullName = `${firstName} ${lastName}`.trim();
  const { error: updateError } = await admin
    .from('profiles')
    .update({
      first_name: firstName,
      last_name: lastName || null,
      full_name: fullName,
      phone,
      phone_number: phone,
    })
    .eq('id', user.id);
  if (updateError) {
    console.error('[complete-profile] update failed:', updateError);
    return NextResponse.json({ error: 'Could not save your details. Please try again.' }, { status: 500 });
  }

  await admin.auth.admin.updateUserById(user.id, {
    user_metadata: { ...(user.user_metadata || {}), first_name: firstName, last_name: lastName, full_name: fullName, phone },
  });

  let referralApplied = false;
  if (referralCode) {
    referralApplied = await applyReferral(
      admin,
      { id: user.id, email: (user.email || '').toLowerCase(), name: fullName },
      referralCode,
    );
  }

  // First time we have their number: the account is now complete, so send
  // the same welcome WhatsApp + email as email sign-up (once only).
  if (!hadPhone) {
    void sendWelcomeEmailFor(admin, user.id);
    void sendWhatsApp({ to: phone, body: welcomeMessage(firstName) }).then((r) => {
      if (!r.ok) console.warn('Welcome WhatsApp not sent:', r.error);
    });
  }

  if (referralCode && !referralApplied) {
    // Details are saved; tell the user only the code didn't work.
    return NextResponse.json({ success: true, referralError: "That referral code wasn't found, so it wasn't applied." });
  }
  return NextResponse.json({ success: true, referralApplied });
}

export const GET = withErrorLog('auth', 'Complete profile (load)', handleGET);
export const POST = withErrorLog('auth', 'Complete profile', handlePOST);
