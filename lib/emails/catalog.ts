import { bookingCancelled, bookingConfirmed, bookingReceived, bookingRejected, paymentReminder, seatLocked, tripReminder } from './themes/bookings';
import { loginCode, passwordReset, securityCode, signupCode, welcome } from './themes/account';
import { coupon, message } from './themes/offers';
import { b2bTicket, sellerCancelled, sellerConfirmed, sellerWelcome } from './themes/sellers';
import type { Theme } from './parts';
import type { DesignId, MailKind } from './types';

export const GROUPS = ['Login and account', 'Bookings', 'Offers and messages', 'B2B sellers'] as const;

interface KindInfo {
  name: string;
  when: string;
  group: (typeof GROUPS)[number];
  /** Made for this mail only. The first one is used until the admin picks. */
  themes: Record<DesignId, Theme>;
}

export const KINDS: Record<MailKind, KindInfo> = {
  login_code: { name: 'Login code', when: 'Someone logs in with a code', group: 'Login and account', themes: loginCode },
  signup_code: { name: 'Sign-up code', when: 'Someone creates an account', group: 'Login and account', themes: signupCode },
  security_code: { name: 'Security code', when: 'Someone changes their email or password', group: 'Login and account', themes: securityCode },
  password_reset: { name: 'Forgot password', when: 'Someone asks for a new password', group: 'Login and account', themes: passwordReset },
  welcome: { name: 'Welcome', when: 'A new account is ready', group: 'Login and account', themes: welcome },

  booking_received: { name: 'Booking pending', when: 'A booking came in and the payment is being checked', group: 'Bookings', themes: bookingReceived },
  booking_confirmed: { name: 'Booking confirmed', when: 'The booking is confirmed', group: 'Bookings', themes: bookingConfirmed },
  seat_locked: { name: 'Seat locked', when: 'The seat is held and the rest is still to pay', group: 'Bookings', themes: seatLocked },
  payment_reminder: { name: 'Payment reminder', when: 'An admin reminds someone to pay the rest', group: 'Bookings', themes: paymentReminder },
  trip_reminder: { name: 'Trip reminder', when: 'An admin reminds all travellers of a trip', group: 'Bookings', themes: tripReminder },
  booking_rejected: { name: 'Booking not confirmed', when: 'The payment or booking was rejected', group: 'Bookings', themes: bookingRejected },
  booking_cancelled: { name: 'Booking cancelled', when: 'The booking is cancelled', group: 'Bookings', themes: bookingCancelled },

  coupon: { name: 'Coupon', when: 'An admin sends someone a coupon', group: 'Offers and messages', themes: coupon },
  message: { name: 'Message to a user', when: 'An admin writes to someone from their user page', group: 'Offers and messages', themes: message },

  seller_welcome: { name: 'Seller: account ready', when: 'A seller has created their account', group: 'B2B sellers', themes: sellerWelcome },
  b2b_ticket: { name: 'Ticket for a seller\'s customer', when: 'A seller\'s booking is confirmed and we send the ticket', group: 'B2B sellers', themes: b2bTicket },
  seller_confirmed: { name: 'Seller: booking confirmed', when: 'We tell the seller their booking is confirmed', group: 'B2B sellers', themes: sellerConfirmed },
  seller_cancelled: { name: 'Seller: booking cancelled', when: 'We tell the seller their booking is cancelled', group: 'B2B sellers', themes: sellerCancelled },
};

export const isKind = (v: unknown): v is MailKind => typeof v === 'string' && Object.prototype.hasOwnProperty.call(KINDS, v);

export const designsOf = (kind: MailKind): DesignId[] => Object.keys(KINDS[kind].themes);

/** Keeps only designs that exist for this mail. Nothing left: the first one. */
export function validDesigns(kind: MailKind, picked: unknown): DesignId[] {
  const list = Array.isArray(picked) ? designsOf(kind).filter((d) => picked.includes(d)) : [];
  return list.length ? list : designsOf(kind).slice(0, 1);
}
