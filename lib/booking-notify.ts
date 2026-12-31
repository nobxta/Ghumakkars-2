import { internalFetchHeaders } from '@/lib/auth-helpers';
import { logError } from '@/lib/error-log';
import { internalOrigin } from '@/lib/self-fetch';

/**
 * Send the customer email/WhatsApp for a booking status, server-side only.
 * (The browser can no longer call /api/bookings/send-notification itself.)
 * Never throws — a failed notification must not fail the booking/payment step.
 */
export async function notifyBookingStatus(
  origin: string | null | undefined,
  bookingId: string,
  status: string,
  rejectionReason?: string,
) {
  const base = internalOrigin(origin || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000');
  const url = `${base}/api/bookings/send-notification`;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: internalFetchHeaders(),
      body: JSON.stringify({ bookingId, status, rejectionReason }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      await logError({
        category: 'booking',
        process: `Booking ${status} notification`,
        message: body?.error || `Notification call returned HTTP ${res.status}`,
        code: res.status,
        bookingId,
        details: { url, internalSecretSet: !!process.env.INTERNAL_API_SECRET },
      });
    }
  } catch (error) {
    await logError({
      category: 'booking',
      process: `Booking ${status} notification`,
      error,
      bookingId,
      details: { url },
    }).catch(() => {});
  }
}

/** Telegram heads-up for admins (no action needed). Never throws. */
export async function notifyAdminsInfo(
  bookingId: string,
  kind: 'razorpay_confirmed' | 'confirmed' | 'rejected' | 'cancelled',
) {
  try {
    const { notifyBookingInfo } = await import('@/lib/telegram');
    await notifyBookingInfo(bookingId, kind);
  } catch (e) {
    console.error('Telegram notify failed:', e);
  }
}
