import { rupees } from './money';

/** When a seller pays us, and how much they may owe. Set in Admin → B2B → Settings, or for one seller on their page. */
export interface PayTerms {
  /** first: before we confirm. The others count `pay_days` back from the trip, or on from the booking. */
  pay_when: 'first' | 'before_trip' | 'after_booking';
  pay_days: number;
  /** Rupees for each traveller that we never return. Null: the seat lock price of the trip. */
  seat_lock: number | null;
  /** Null: no limit. */
  unpaid_limit: number | null;
}

/** YYYY-MM-DD, some days on or back. */
const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

const WHEN = ['first', 'before_trip', 'after_booking'];
const amount = (v: unknown) => (v === null || v === '' || v === undefined ? null : Number(v));

export function readTerms(body: any): { error: string } | { value: PayTerms } {
  const value = { pay_when: body?.pay_when, pay_days: Number(body?.pay_days), seat_lock: amount(body?.seat_lock), unpaid_limit: amount(body?.unpaid_limit) };
  if (!WHEN.includes(value.pay_when)) return { error: 'Choose when sellers pay you.' };
  if (value.pay_when === 'first' && !(value.pay_days >= 1)) value.pay_days = 7;
  if (!Number.isInteger(value.pay_days) || value.pay_days < 1 || value.pay_days > 90) return { error: 'Write the days as a whole number from 1 to 90.' };
  if (value.seat_lock !== null && !(value.seat_lock >= 0 && value.seat_lock <= 1_000_000)) return { error: 'Write the seat lock in rupees, like 1000.' };
  if (value.unpaid_limit !== null && !(value.unpaid_limit > 0 && value.unpaid_limit <= 100_000_000)) return { error: 'Write the limit in rupees, like 50000. Leave it empty for no limit.' };
  return { value };
}

/** One seller's terms: their own when they have any, else the ones for everyone. */
export function termsFor(own: PayTerms | null | undefined, { pay_when, pay_days, seat_lock, unpaid_limit }: PayTerms): PayTerms {
  return own || { pay_when, pay_days, seat_lock, unpaid_limit };
}

/** Last day to pay a booking made on `booked`. Null: before we confirm it. Dates are YYYY-MM-DD. */
export function payBy(t: PayTerms, booked: string, departure: string): string | null {
  if (t.pay_when === 'first') return null;
  if (t.pay_when === 'after_booking') {
    const date = addDays(booked, t.pay_days);
    return date < departure ? date : departure;
  }
  const date = addDays(departure, -t.pay_days);
  return date > booked ? date : booked;
}

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

/** For the seller. */
export const payText = (t: PayTerms) => (t.pay_when === 'first' ? 'You pay us the full B2B price first. Then we confirm the booking.'
  : t.pay_when === 'before_trip' ? `You pay us the full B2B price at least ${days(t.pay_days)} before the trip leaves.`
    : `You pay us the full B2B price within ${days(t.pay_days)} of booking, and always before the trip leaves.`);

export interface NextPayment {
  amount: number;
  /** Null: now. */
  by: string | null;
  late: boolean;
  /** This is only the seat lock. The rest comes after. */
  lock: boolean;
}

/** What the seller has to pay next for one booking. Null when nothing is open. */
export function nextPayment(b: { due: number; paid: number; pay_by: string | null; seat_lock: number }, today: string): NextPayment | null {
  if (!(b.due > 0)) return null;
  const late = !!b.pay_by && b.pay_by < today;
  if (!b.pay_by || b.pay_by <= today) return { amount: b.due, by: null, late, lock: false };
  const lock = Math.round((b.seat_lock - b.paid) * 100) / 100;
  return lock > 0 && lock < b.due ? { amount: lock, by: null, late: false, lock: true } : { amount: b.due, by: b.pay_by, late: false, lock: false };
}

/** What a seller agrees to. `extra`: the admin's own lines. */
export function rulesOf(t: PayTerms, extra: string | null): { title: string; lines: string[] }[] {
  const own = (extra || '').split('\n').map((l) => l.trim()).filter(Boolean);
  return [
    { title: 'Selling', lines: [
      'You sell at your own price and take the money from your customer yourself.',
      'Never show your customer what you pay us.',
    ] },
    { title: 'Paying us', lines: [
      payText(t),
      ...(t.seat_lock === 0 ? [] : [`The seat lock is ${t.seat_lock === null ? 'set for each trip' : `${rupees(t.seat_lock)} for each traveller`}. It is part of the price, and we never return it.`]),
      ...(t.unpaid_limit === null ? [] : [`You can owe us up to ${rupees(t.unpaid_limit)}. After that, pay us first and then book more.`]),
    ] },
    { title: 'Cancelling', lines: [
      'While a booking waits for us, you can cancel it in your panel. After that, message us on WhatsApp.',
      `${t.seat_lock === 0 ? 'Our' : 'The seat lock is not returned. For the rest, our'} refund policy counts, and Ghumakkars decides what you get back.`,
      'What your customer gets back from you is between you and them.',
    ] },
    ...(own.length ? [{ title: 'Also', lines: own }] : []),
  ];
}
