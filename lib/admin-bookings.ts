/**
 * How the admin reads a booking: names, statuses, payment state and filters.
 * Shared by the classic admin (/admin/bookings) and Admin V2 (/admin-v2) so both
 * always show the same numbers. Pure functions, no styling.
 */
import { bookingStatusLabel, effectiveBookingStatus } from '@/lib/booking-status-labels';
import { moneyOf } from '@/lib/booking-money';
import { isPartnerBooking, partnerMoneyOf } from '@/lib/partner-money';
import { lastTripDay } from '@/lib/trip-dates';

export type Booking = any;
export type FilterKey =
  | 'all'
  | 'needs_review'
  | 'pending'
  | 'seat_locked'
  | 'confirmed'
  | 'cancelled'
  | 'referrals'
  | 'upcoming'
  | 'today'
  | 'week';

export const bookingStatuses = [
  'pending',
  'seat_locked',
  'confirmed',
  'cancelled',
  'rejected',
  'referred',
  'on_trip',
  'completed',
  'remaining_submitted',
];

export const paymentStates = [
  'paid',
  'partial',
  'unpaid',
  'pending_verification',
  'failed',
  'rejected',
  'refunded',
  'partially_refunded',
  'pending',
  'cash_pending',
];

export const paymentMethods = ['razorpay', 'manual', 'cash', 'wallet'];
export const paymentOptions = ['seat_lock', 'full'];
export const activeBookingStatuses = ['pending', 'seat_locked', 'confirmed', 'remaining_submitted'];

export const rejectionReasons = [
  { value: 'fake_payment', label: 'Fake Payment / Invalid Transaction ID' },
  { value: 'fake_details', label: 'Fake Details / Invalid Information' },
  { value: 'seats_full', label: 'Seats Full' },
  { value: 'other', label: 'Other (specify in notes)' },
];

export const fmtMoney = (value: number) =>
  `\u20B9${Math.round(Number(value) || 0).toLocaleString('en-IN')}`;

export const fmtDate = (value?: string | null, includeTime = false) => {
  if (!value) return 'Not set';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not set';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(includeTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
};

export const titleCase = (value?: string | null) =>
  String(value || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

export function customerName(booking: Booking) {
  const profileName = `${booking.profiles?.first_name || ''} ${booking.profiles?.last_name || ''}`.trim();
  return booking.primary_passenger_name || profileName || 'Unknown customer';
}

export function customerInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'BK';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function customerContact(booking: Booking) {
  return (
    booking.primary_passenger_email ||
    booking.profiles?.email ||
    booking.primary_passenger_phone ||
    booking.profiles?.phone ||
    'No contact'
  );
}

export function departureDate(booking: Booking) {
  return booking.departure_date || booking.trips?.start_date || null;
}

export function pickup(booking: Booking) {
  return booking.pickup_point || booking.pickup_location || '';
}

export function optionLabel(booking: Booking) {
  if (booking.payment_mode === 'cash') return 'Pay in Person';
  if (
    booking.payment_method === 'seat_lock' ||
    booking.booking_status === 'seat_locked' ||
    booking.booking_status === 'remaining_submitted'
  )
    return 'Seat Lock';
  if (booking.payment_method === 'full') return 'Full Payment';
  return booking.payment_method ? titleCase(booking.payment_method) : 'Not selected';
}

export function optionKey(booking: Booking) {
  if (booking.payment_mode === 'cash') return 'cash';
  if (
    booking.payment_method === 'seat_lock' ||
    booking.booking_status === 'seat_locked' ||
    booking.booking_status === 'remaining_submitted'
  )
    return 'seat_lock';
  if (booking.payment_method === 'full') return 'full';
  return String(booking.payment_method || '').toLowerCase();
}

export function methodKey(booking: Booking) {
  return String(
    booking.payment_mode || booking.payment_transactions?.[0]?.payment_mode || ''
  ).toLowerCase();
}

export function methodLabel(booking: Booking) {
  const key = methodKey(booking);
  if (key === 'razorpay') return 'Razorpay';
  if (key === 'manual') return 'Manual UPI / QR';
  if (key === 'cash') return 'Cash / Offline';
  if (key === 'wallet') return 'Wallet';
  if (key === 'b2b') return booking.b2b_company || 'B2B seller';
  return key ? titleCase(key) : 'Not recorded';
}

export function latestTxn(booking: Booking) {
  return [...(booking.payment_transactions || [])].sort(
    (a: any, b: any) =>
      new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
  )[0];
}

export function hasPendingTransaction(booking: Booking) {
  return (booking.payment_transactions || []).some(
    (p: any) => p.payment_status === 'pending'
  );
}

export function needsReview(booking: Booking) {
  return (
    hasPendingTransaction(booking) ||
    (booking.payment_mode === 'cash' &&
      ['cash_pending', 'pending_cash'].includes(String(booking.payment_status)))
  );
}

export function isReferralBooking(booking: Booking) {
  return Boolean(
    isPartnerBooking(booking) ||
      booking.referral_partner ||
      Number(booking.referral_commission || 0) > 0
  );
}

export function partnerLabel(booking: Booking) {
  return booking.partner?.name || booking.referral_partner || 'Partner not set';
}

export function partnerMoney(booking: Booking) {
  return partnerMoneyOf(booking, booking.trips, booking.partner_settlements || []);
}

/** Our margin on a partner booking (customer price − partner price). */
export function commissionAmount(booking: Booking) {
  const m = partnerMoney(booking);
  if (m.isLegacy && (booking.referral_commission == null || booking.referral_commission === '')) return null;
  return m.margin;
}

export function paymentState(booking: Booking) {
  const pendingTxn = (booking.payment_transactions || []).find(
    (p: any) => p.payment_status === 'pending'
  );
  if (pendingTxn) return 'pending_verification';
  const rejectedTxn = latestTxn(booking)?.payment_status === 'rejected';
  if (rejectedTxn || booking.payment_status === 'rejected') return 'rejected';
  if (['failed', 'cancelled'].includes(String(booking.payment_status)))
    return String(booking.payment_status);
  if (['cash_pending', 'pending_cash'].includes(String(booking.payment_status)))
    return 'unpaid';
  const money = moneyOf(booking);
  if (money.refunded > 0 && money.paid <= 0.5) return 'refunded';
  if (money.refunded > 0) return 'partially_refunded';
  if (money.status === 'pending') return money.paid > 0 ? 'partial' : 'unpaid';
  return money.status;
}

export function statusLabel(status: string, kind: 'booking' | 'payment' = 'payment') {
  if (status === 'rejected') return 'Rejected';
  if (kind === 'booking')
    return status === 'referred' ? 'Partner Booking' : bookingStatusLabel(status);
  if (status === 'pending_verification') return 'Pending Verification';
  if (status === 'unpaid') return 'Not Collected';
  if (status === 'partial') return 'Partial';
  return titleCase(status || 'pending');
}

export function bookingStatus(booking: Booking) {
  if (isReferralBooking(booking) && booking.booking_status === 'referred')
    return 'confirmed';
  return effectiveBookingStatus(
    booking.booking_status || 'pending',
    departureDate(booking),
    booking.trips && lastTripDay(booking.trips, booking.departure_date)
  );
}

export const SORT_OPTIONS = [
  { value: 'created_desc', label: 'Newest booked' },
  { value: 'departure_asc', label: 'Departure date' },
  { value: 'amount_desc', label: 'Highest total' },
  { value: 'due_desc', label: 'Highest due' },
  { value: 'status', label: 'Booking status' },
];
