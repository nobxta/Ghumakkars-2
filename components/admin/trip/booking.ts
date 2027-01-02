import { moneyOf } from '@/lib/booking-money';
import { SEAT_STATUSES } from '@/lib/booking-admin-sync';
import { isPartnerBooking } from '@/lib/partner-money';
import { formatDeparture } from '@/lib/recurrence';

/** One booking as the trip page reads it, and the few questions the page asks about it. */
export type Booking = any;
export interface Person { name: string; age: string; gender: string; phone: string }

export const rupees = (value: number) => `₹${Math.round(value || 0).toLocaleString('en-IN')}`;
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const shortDate = (date: string) => formatDeparture(date.slice(0, 10), { weekday: 'short', day: 'numeric', month: 'short' });
export const moment = (value: string) => new Date(value).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

export const peopleIn = (b: Booking) => Math.max(1, Number(b.number_of_participants) || 1);
export const people = (list: Booking[]) => list.reduce((sum, b) => sum + peopleIn(b), 0);

export const isOffline = (b: Booking) => !!b.is_offline_booking || (!b.user_id && !b.b2b_account_id);
export const isCancelled = (b: Booking) => ['cancelled', 'rejected'].includes(b.booking_status);
export const isPartner = (b: Booking) => isPartnerBooking(b);
/** Travels with us: has a seat, and no partner runs it. */
export const isGoing = (b: Booking) => SEAT_STATUSES.includes(b.booking_status) && !isPartner(b);
/** Nothing moves until an admin looks at it. */
export const needsYou = (b: Booking) => !isCancelled(b) && !isPartner(b) && (
  b.booking_status === 'remaining_submitted'
  || (b.booking_status === 'pending' && b.payment_mode !== 'razorpay' && !isOffline(b))
  || (b.payment_transactions || []).some((t: any) => t.payment_status === 'pending' && t.payment_mode !== 'razorpay')
);

export const money = (b: Booking, trip: any) => moneyOf(b, trip);
/** Still to collect by us. Not for a payment nobody finished, a partner's customer, or a cancelled booking. */
export function dueOf(b: Booking, trip: any): number {
  return isGoing(b) || (b.booking_status === 'pending' && isOffline(b) && !isPartner(b)) ? moneyOf(b, trip).remaining : 0;
}

const accountName = (b: Booking) => [b.profiles?.first_name, b.profiles?.last_name].filter(Boolean).join(' ').trim();
/** The traveller's own name. The account can belong to someone else, such as a parent. */
export const nameOf = (b: Booking): string => String(b.primary_passenger_name || '').trim() || accountName(b) || b.profiles?.email || 'No name';
export const bookedBy = (b: Booking) => {
  const name = accountName(b);
  return name && name.toLowerCase() !== nameOf(b).toLowerCase() ? name : '';
};
/** The account's photo, but only when the traveller is the account holder: people also book for others. */
export const photoOf = (b: Booking): string => (bookedBy(b) ? '' : b.profiles?.avatar_url || '');
export const phoneOf = (b: Booking): string => String(b.primary_passenger_phone || b.contact_phone || b.profiles?.phone || '').trim();
export const emailOf = (b: Booking): string => b.profiles?.email || b.primary_passenger_email || b.contact_email || '';
/** Number for a WhatsApp link. Ten digits are Indian. */
export const whatsapp = (phone: string) => {
  const digits = phone.replace(/\D/g, '').replace(/^0+/, '');
  return digits.length === 10 ? `91${digits}` : digits.length > 10 ? digits : '';
};

const gender = (value: unknown) => {
  const first = String(value || '').trim().charAt(0).toUpperCase();
  return first === 'M' ? 'Male' : first === 'F' ? 'Female' : value ? 'Other' : '';
};
/** Everyone on the booking, the lead first. The lead is often in the list of passengers too. */
export function travellers(b: Booking): Person[] {
  const digits = (value: unknown) => String(value || '').replace(/\D/g, '');
  const lead = nameOf(b);
  const others = (Array.isArray(b.passengers) ? b.passengers : []).filter((p: any) => {
    const name = String(p?.name || '').trim();
    if (!name || p.is_primary === true) return false;
    const samePhone = !digits(p.phone) || !digits(b.primary_passenger_phone) || digits(p.phone) === digits(b.primary_passenger_phone);
    return name.toLowerCase() !== lead.toLowerCase() || !samePhone;
  });
  return [
    { name: lead, age: String(b.primary_passenger_age ?? ''), gender: gender(b.primary_passenger_gender), phone: phoneOf(b) },
    ...others.map((p: any) => ({ name: String(p.name).trim(), age: String(p.age ?? '').trim(), gender: gender(p.gender), phone: String(p.phone || '') })),
  ];
}
export const ageGender = (p: Person) => [p.age, p.gender].filter(Boolean).join(', ');

export const addonsOf = (b: Booking): any[] => (Array.isArray(b.booking_addons) ? b.booking_addons : []).filter((a: any) => a && a.status !== 'cancelled');

export type Tone = 'calm' | 'due' | 'bad';
/** Where a booking stands, in words. */
export function standing(b: Booking): { text: string; tone: Tone } {
  const calm = (text: string) => ({ text, tone: 'calm' as Tone });
  const due = (text: string) => ({ text, tone: 'due' as Tone });
  switch (b.booking_status) {
    case 'cancelled': return { text: 'Cancelled', tone: 'bad' };
    case 'rejected': return { text: 'Rejected', tone: 'bad' };
    case 'referred': return calm('With a partner');
    case 'completed': return calm(isPartner(b) ? 'With a partner' : 'Travelled');
    case 'remaining_submitted': return due('Check the payment');
  }
  if (isPartner(b)) return calm('With a partner');
  if (b.booking_status === 'pending' || !b.booking_status) {
    return isOffline(b) ? due('Not paid yet') : b.payment_mode === 'razorpay' ? calm('Payment not finished') : due('Waiting for you');
  }
  if (needsYou(b)) return due('Check the payment');
  return calm(b.booking_status === 'seat_locked' ? 'Seat locked' : b.booking_status === 'on_trip' ? 'On the trip' : 'Confirmed');
}

const MODES: Record<string, string> = { cash: 'Cash', razorpay: 'Razorpay', manual: 'UPI', wallet: 'Wallet' };
export const paidWith = (b: Booking) => MODES[String(b.payment_mode || '').toLowerCase()] || b.payment_mode || '';
/** The colour of a status label, the same as on the bookings page. */
export const tintOf = ({ text, tone }: { text: string; tone: string }) => (
  tone === 'bad' ? 'rose' : tone === 'due' ? 'amber' : ['Confirmed', 'Travelled', 'On the trip'].includes(text) ? 'green' : text === 'Seat locked' ? 'violet' : 'grey'
);
export const paidHow = (b: Booking) => (isOffline(b) ? 'Offline' : b.payment_method === 'seat_lock' ? 'Seat lock' : 'Full payment');
