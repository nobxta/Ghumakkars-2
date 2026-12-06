import type { SupabaseClient } from '@supabase/supabase-js';
import { sendWelcomeEmail } from '@/lib/email';

/**
 * Send the welcome email for a newly finished account. Reads the user's
 * referral code and the current referral rewards so the email is accurate.
 * Never throws: sign-up must not fail because an email didn't go out
 * (failures are already written to the error log by the email sender).
 */
export async function sendWelcomeEmailFor(admin: SupabaseClient, userId: string): Promise<void> {
  try {
    const [{ data: profile }, { data: settings }] = await Promise.all([
      admin.from('profiles').select('email, first_name, referral_code').eq('id', userId).maybeSingle(),
      admin.from('payment_settings').select('referral_reward_amount, referral_friend_reward_amount').limit(1).maybeSingle(),
    ]);
    if (!profile?.email) return;
    await sendWelcomeEmail(profile.email, {
      firstName: profile.first_name,
      referralCode: profile.referral_code,
      rewardAmount: Number(settings?.referral_reward_amount) || 100,
      friendRewardAmount: Number(settings?.referral_friend_reward_amount) || 50,
    });
  } catch (e) {
    console.warn('Welcome email not sent:', e instanceof Error ? e.message : e);
  }
}
