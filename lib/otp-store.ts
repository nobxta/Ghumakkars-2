import { randomInt } from 'crypto';
import { createAdminClient } from './supabase/admin';

export function generateOTP(): string {
  return randomInt(100000, 1000000).toString();
}

export async function storeOTP(email: string, otp: string, expiresInMinutes: number = 10, type: string = 'signup'): Promise<void> {
  const normalizedEmail = email.toLowerCase().trim();
  const normalizedOTP = otp.trim();
  const expiresAt = new Date(Date.now() + expiresInMinutes * 60 * 1000);
  
  
  const adminClient = createAdminClient();
  
  // Delete any existing OTPs for this email and type first
  await adminClient
    .from('otp_codes')
    .delete()
    .eq('email', normalizedEmail)
    .eq('type', type);
  
  // Insert new OTP
  const { error } = await adminClient
    .from('otp_codes')
    .insert({
      email: normalizedEmail,
      otp: normalizedOTP,
      type: type,
      expires_at: expiresAt.toISOString(),
      used: false,
    });
  
  if (error) {
    console.error('[OTP Store] Error storing OTP:', error);
    throw new Error('Failed to store OTP');
  }
}

// Each guess shortens the code's life by this much, so a 10-minute code allows
// at most ~5 guesses in total — across every IP and server instance (the
// per-IP rate limit alone lives in memory and doesn't stop that).
const GUESS_PENALTY_MS = 2 * 60 * 1000;

export async function verifyOTP(email: string, otp: string, type: string = 'signup'): Promise<boolean> {
  const normalizedEmail = email.toLowerCase().trim();
  const normalizedOTP = String(otp || '').trim();
  const adminClient = createAdminClient();

  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const { data, error } = await adminClient
        .from('otp_codes')
        .select('id, otp, expires_at')
        .eq('email', normalizedEmail)
        .eq('type', type)
        .eq('used', false)
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) {
        console.error('[OTP Verify] Database error:', error);
        return false;
      }
      if (!data) return false;

      // Spend one guess BEFORE comparing. Compare-and-set on expires_at, so
      // guesses sent at the same moment can't all be checked against one value.
      const shortened = new Date(new Date(data.expires_at).getTime() - GUESS_PENALTY_MS).toISOString();
      const { data: spent } = await adminClient
        .from('otp_codes')
        .update({ expires_at: shortened })
        .eq('id', data.id)
        .eq('expires_at', data.expires_at)
        .select('id');
      if (!spent || spent.length === 0) continue; // another guess got there first

      if (data.otp !== normalizedOTP) return false;

      // Use it once only.
      const { data: used } = await adminClient
        .from('otp_codes')
        .update({ used: true })
        .eq('id', data.id)
        .eq('used', false)
        .select('id');
      return !!used && used.length > 0;
    }
    return false;
  } catch (err: any) {
    console.error('[OTP Verify] Exception during verification:', err);
    return false;
  }
}

export async function removeOTP(email: string, type: string = 'signup'): Promise<void> {
  const normalizedEmail = email.toLowerCase().trim();
  
  const adminClient = createAdminClient();
  await adminClient
    .from('otp_codes')
    .delete()
    .eq('email', normalizedEmail)
    .eq('type', type);
}

