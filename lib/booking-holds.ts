import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Wallet money and coupon uses are taken when a booking is CREATED (before
 * payment). When a booking ends without going ahead (abandoned checkout, payment
 * rejected, cancelled) we give both back here.
 *
 * Safe to call more than once: the wallet part only runs while the booking still
 * shows wallet money used (compare-and-set), and the coupon part only decrements
 * for usage rows it actually deleted.
 */
export async function releaseBookingHolds(admin: SupabaseClient, bookingId: string) {
  let walletRefunded = 0;
  let couponReleased = false;

  const { data: b } = await admin
    .from('bookings')
    .select('id, user_id, wallet_amount_used, final_amount')
    .eq('id', bookingId)
    .single();
  if (!b) return { walletRefunded, couponReleased };

  // ── Wallet: return it and stop counting it as a discount on this booking ──
  // (final_amount had the wallet taken off, so it's added back — if the booking
  // is ever reopened, the customer owes the real amount.)
  const wallet = Number(b.wallet_amount_used) || 0;
  if (wallet > 0 && b.user_id) {
    const { data: claimed } = await admin
      .from('bookings')
      .update({
        wallet_amount_used: 0,
        final_amount: Math.round(((Number(b.final_amount) || 0) + wallet) * 100) / 100,
      })
      .eq('id', bookingId)
      .eq('wallet_amount_used', b.wallet_amount_used)
      .select('id');
    if (claimed && claimed.length > 0) {
      const { error } = await admin.rpc('credit_wallet', {
        p_user_id: b.user_id,
        p_amount: wallet,
        p_description: 'Refund: booking did not go ahead',
        p_reference_type: 'booking_refund',
        p_reference_id: bookingId,
      });
      if (error) {
        // Put the booking back so the refund can be retried.
        await admin
          .from('bookings')
          .update({ wallet_amount_used: b.wallet_amount_used, final_amount: b.final_amount })
          .eq('id', bookingId);
        console.error('releaseBookingHolds: credit_wallet failed', error);
      } else {
        walletRefunded = wallet;
      }
    }
  }

  // ── Coupon: free the use so limits count only bookings that went ahead ──
  const { data: usages } = await admin
    .from('coupon_usages')
    .delete()
    .eq('booking_id', bookingId)
    .select('coupon_id');
  for (const u of usages || []) {
    if (!u?.coupon_id) continue;
    const { data: c } = await admin.from('coupon_codes').select('used_count').eq('id', u.coupon_id).single();
    if (c) {
      await admin
        .from('coupon_codes')
        .update({ used_count: Math.max(0, (Number(c.used_count) || 0) - 1) })
        .eq('id', u.coupon_id);
    }
    couponReleased = true;
  }

  return { walletRefunded, couponReleased };
}

/**
 * Cancel an unpaid online (Razorpay) booking and give back its wallet money and
 * coupon. Only acts while the booking is still pending with no recorded payment,
 * so it can never cancel a booking that has been paid.
 */
export async function cancelUnpaidOnlineBooking(admin: SupabaseClient, bookingId: string, reason: string) {
  const { data } = await admin
    .from('bookings')
    .update({
      booking_status: 'cancelled',
      payment_status: 'failed',
      rejection_reason: reason,
      updated_at: new Date().toISOString(),
    })
    .eq('id', bookingId)
    .eq('booking_status', 'pending')
    .eq('payment_mode', 'razorpay')
    .is('razorpay_payment_id', null)
    .select('id');
  if (!data || data.length === 0) return false;
  await releaseBookingHolds(admin, bookingId);
  // Heads-up to admins: a warm lead worth following up. Best effort.
  try {
    const { notifyAbandonedCheckout } = await import('@/lib/telegram');
    await notifyAbandonedCheckout(bookingId, reason);
  } catch { /* ignore */ }
  return true;
}

/** Online checkouts left pending longer than this are treated as abandoned. */
export const ONLINE_CHECKOUT_TTL_MS = 30 * 60 * 1000;

/**
 * Sweep Razorpay checkouts that are still pending after the TTL. For each one,
 * ask Razorpay: a paid booking is CONFIRMED right here (the customer's browser
 * may never have reported back, and the webhook can't be relied on); an unpaid
 * one is cancelled so it stops holding seats, wallet money and coupon uses.
 * If Razorpay can't be asked, the booking is left alone.
 */
export async function expireStaleOnlineBookings(admin: SupabaseClient, limit = 5) {
  const cutoff = new Date(Date.now() - ONLINE_CHECKOUT_TTL_MS).toISOString();
  const { data: stale } = await admin
    .from('bookings')
    .select('id, razorpay_order_id')
    .eq('booking_status', 'pending')
    .eq('payment_mode', 'razorpay')
    .is('razorpay_payment_id', null)
    .lt('created_at', cutoff)
    .order('created_at', { ascending: true })
    .limit(limit);
  if (!stale || stale.length === 0) return 0;

  const { reconcileRazorpayBooking } = await import('@/lib/razorpay-confirm');
  let cancelled = 0;
  for (const s of stale) {
    if (s.razorpay_order_id) {
      const state = await reconcileRazorpayBooking(admin, s.id).catch(() => 'unknown' as const);
      if (state !== 'unpaid') continue; // paid (now confirmed) or couldn't check
    }
    if (await cancelUnpaidOnlineBooking(admin, s.id, 'Payment not completed in time.')) cancelled++;
  }
  return cancelled;
}
