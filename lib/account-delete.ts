import crypto from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { bookingsHoldingMoney } from '@/lib/booking-delete-guard';
import { adjustTripSeats, occupiesSeat } from '@/lib/booking-admin-sync';

/**
 * Self-service account deletion (customer side).
 *
 * Rules (decided with the business):
 *  - Blocked while any booking is still active: payment under review, or a
 *    seat-holding / partner booking whose trip hasn't ended yet.
 *  - Bookings that hold money are KEPT for accounts and refunds, detached
 *    from the user (bookings.user_id is ON DELETE SET NULL). They keep their
 *    own passenger / contact details.
 *  - Bookings with no money are deleted with their payment rows.
 *  - Profile, wallet (and its history), referrals, coupon usage, sign-in and
 *    profile photo are deleted.
 */

const ALWAYS_ACTIVE = ['pending', 'remaining_submitted'];
const ACTIVE_UNTIL_TRIP_ENDS = ['seat_locked', 'confirmed', 'on_trip', 'referred'];

export interface ActiveBooking {
  id: string;
  title: string;
  status: string;
  start: string | null;
}

export interface DeletionPlan {
  isAdmin: boolean;
  walletBalance: number;
  referrals: number;
  totalBookings: number;
  active: ActiveBooking[];
  keptBookings: number; // paid → kept, detached
  removedBookings: number; // no money → deleted
  keepIds: string[];
  removeIds: string[];
  seatsToFree: Map<string, number>;
}

const dayMs = 86400000;
function day(v?: string | null): Date | null {
  if (!v) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  const d = m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Last day of the trip this booking is for (recurring trips use the booking's departure date). */
function tripEnd(b: any): Date | null {
  const t = b.trips || {};
  const start = day(t.is_recurring && b.departure_date ? b.departure_date : t.start_date);
  const end = t.is_recurring && b.departure_date ? null : day(t.end_date);
  if (end) return end;
  if (start) return new Date(start.getTime() + Math.max(0, (Number(t.duration_days) || 1) - 1) * dayMs);
  return null;
}

export async function planAccountDeletion(admin: SupabaseClient, userId: string): Promise<DeletionPlan> {
  const [{ data: profile }, { data: bks, error: bErr }, { count: refCount }] = await Promise.all([
    admin.from('profiles').select('role, wallet_balance').eq('id', userId).maybeSingle(),
    admin
      .from('bookings')
      .select('id, booking_status, trip_id, number_of_participants, departure_date, trips(title, start_date, end_date, duration_days, is_recurring)')
      .eq('user_id', userId),
    admin.from('referrals').select('id', { count: 'exact', head: true }).eq('referrer_id', userId),
  ]);
  if (bErr) throw new Error(`Could not load bookings: ${bErr.message}`);

  const today = new Date();
  const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());

  const bookings = (bks || []) as any[];
  const active: ActiveBooking[] = [];
  for (const b of bookings) {
    const s = String(b.booking_status || '');
    const end = tripEnd(b);
    const notOver = !end || end.getTime() >= todayUtc;
    if (ALWAYS_ACTIVE.includes(s) || (ACTIVE_UNTIL_TRIP_ENDS.includes(s) && notOver)) {
      active.push({ id: b.id, title: b.trips?.title || 'Your trip', status: s, start: b.departure_date || b.trips?.start_date || null });
    }
  }

  const paid = await bookingsHoldingMoney(admin, bookings.map((b) => b.id));
  const paidIds = new Set(paid.map((p) => p.id));
  const keepIds = bookings.filter((b) => paidIds.has(b.id)).map((b) => b.id);
  const removeIds = bookings.filter((b) => !paidIds.has(b.id)).map((b) => b.id);

  const seatsToFree = new Map<string, number>();
  for (const b of bookings) {
    if (paidIds.has(b.id) || !b.trip_id || !occupiesSeat(b.booking_status)) continue;
    seatsToFree.set(b.trip_id, (seatsToFree.get(b.trip_id) || 0) + (Number(b.number_of_participants) || 1));
  }

  return {
    isAdmin: profile?.role === 'admin',
    walletBalance: Number(profile?.wallet_balance) || 0,
    referrals: refCount || 0,
    totalBookings: bookings.length,
    active,
    keptBookings: keepIds.length,
    removedBookings: removeIds.length,
    keepIds,
    removeIds,
    seatsToFree,
  };
}

export async function executeAccountDeletion(admin: SupabaseClient, userId: string, plan: DeletionPlan) {
  const check = (label: string, res: { error: any }) => {
    if (res.error && res.error.code !== '42P01') throw new Error(`Failed to delete ${label}: ${res.error.message}`);
  };

  // Unpaid bookings go, with their (unpaid) payment rows.
  if (plan.removeIds.length) {
    check('payment records', await admin.from('payment_transactions').delete().in('booking_id', plan.removeIds));
    check('bookings', await admin.from('bookings').delete().in('id', plan.removeIds));
  }
  for (const [tripId, pax] of Array.from(plan.seatsToFree.entries())) {
    await adjustTripSeats(admin, tripId, -pax);
  }

  // Paid bookings stay: detach them explicitly (the FK would do it too).
  if (plan.keepIds.length) {
    check('booking owner', await admin.from('bookings').update({ user_id: null }).in('id', plan.keepIds));
  }

  check('coupon usage', await admin.from('coupon_usages').delete().eq('user_id', userId));
  // profiles delete cascades referrals + wallet_transactions.
  check('profile', await admin.from('profiles').delete().eq('id', userId));

  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) throw new Error(error.message);

  await deleteAvatar(userId).catch(() => {});
}

/** Best-effort removal of the Cloudinary profile photo (uploaded as avatars/avatar_<id>). */
async function deleteAvatar(userId: string) {
  const cloud = process.env.CLOUDINARY_CLOUD_NAME;
  const key = process.env.CLOUDINARY_API_KEY;
  const secret = process.env.CLOUDINARY_API_SECRET;
  if (!cloud || !key || !secret) return;
  const publicId = `avatars/avatar_${userId}`;
  const timestamp = Math.round(Date.now() / 1000).toString();
  const signature = crypto.createHash('sha1').update(`public_id=${publicId}&timestamp=${timestamp}${secret}`).digest('hex');
  const body = new URLSearchParams({ public_id: publicId, timestamp, api_key: key, signature });
  await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/destroy`, { method: 'POST', body });
}
