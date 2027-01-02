import { moneyOf } from '@/lib/booking-money';
import { effectiveBookingStatus } from '@/lib/booking-status-labels';
import { batchEndDate, formatDeparture, toDateString } from '@/lib/recurrence';
import { todayInIndia } from '@/lib/trip-dates';
import { calmCaps, plain } from '@/lib/trip-text';
import { b2bDb } from './db';
import { logB2B, type LogActor } from './log';
import { rupees } from './money';
import { getSettings } from './settings';
import { payBy, termsFor } from './terms';
import { getB2BTrip, isOversold } from './trips';
import type { BookingInput, CustomerPayment, Traveller } from './validate';

/**
 * Bookings of B2B sellers. They are rows in `bookings` like all others, marked with
 * `b2b_account_id`, so seats, tickets and payments work the same way.
 *
 * `total_price` is what the seller pays US. It must never reach their customer.
 * A new one waits for the admin ("waiting"), and holds its seats meanwhile.
 */

export type B2BStatus = 'waiting' | 'confirmed' | 'completed' | 'cancelled';

export interface B2BPayment {
  id: string;
  amount: number;
  refunded: number;
  method: string;
  date: string;
}

export interface B2BBooking {
  id: string;
  /** Short number on the ticket. */
  ref: string;
  /** The seller's own booking number. */
  reference: string | null;
  status: B2BStatus;
  trip: { id: string; title: string };
  departure_date: string | null;
  travellers: Traveller[];
  email: string | null;
  pickup_point: string | null;
  currency: 'INR';
  /** What the seller pays us for the whole booking. */
  total: number;
  paid: number;
  due: number;
  /** Last day to pay us. Null: before we confirm the booking. */
  pay_by: string | null;
  /** The part of `total` that is never returned. */
  seat_lock: number;
  /** What their customer pays THEM, for the ticket. Null when they didn't say. */
  customer_price: number | null;
  customer_paid: number | null;
  cancel_reason: string | null;
  created_at: string;
}
/** For the panel: with the trip's photo. */
export interface PanelBooking extends B2BBooking {
  image: string | null;
}
export interface B2BBookingRow extends PanelBooking {
  account_id: string;
  payments: B2BPayment[];
}

/** Something the seller can fix. `code` is for the API, `message` for people. */
export class BookingProblem extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

const COLUMNS =
  'id, trip_id, b2b_account_id, b2b_reference, b2b_customer_price, b2b_customer_paid, b2b_pay_by, b2b_seat_lock, booking_status, number_of_participants, total_price, final_amount, coupon_discount, '
  + 'wallet_amount_used, waived_amount, addons_total, amount_paid, payment_method, is_offline_booking, user_id, departure_date, pickup_point, '
  + 'passengers, primary_passenger_name, primary_passenger_age, primary_passenger_gender, primary_passenger_phone, primary_passenger_email, '
  + 'rejection_reason, created_at, trips(title, start_date, end_date, is_recurring, duration_days, discounted_price, cover_image_url, image_url), '
  + 'payment_transactions(id, amount, amount_refunded, payment_status, payment_mode, created_at)';
const PAGE = 1000;
const PAID = ['verified', 'partially_refunded', 'refunded'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const round = (n: number) => Math.round(n * 100) / 100;

function statusOf(b: any, start: string | null, end: string | null): B2BStatus {
  if (['cancelled', 'rejected'].includes(b.booking_status)) return 'cancelled';
  if (b.booking_status === 'pending') return 'waiting';
  // Part-paid, handed to another operator, on the way: for the seller it is simply confirmed.
  return b.booking_status === 'completed' || effectiveBookingStatus('confirmed', start, end) === 'completed' ? 'completed' : 'confirmed';
}

function toBooking(b: any): B2BBookingRow {
  const trip = (Array.isArray(b.trips) ? b.trips[0] : b.trips) || {};
  const start = b.departure_date || trip.start_date || null;
  const end = b.departure_date ? batchEndDate(b.departure_date, trip.duration_days) : trip.end_date || start;
  const status = statusOf(b, start, end);
  const money = moneyOf(b, trip);
  const people: any[] = Array.isArray(b.passengers) && b.passengers.length ? b.passengers : [{
    name: b.primary_passenger_name, age: b.primary_passenger_age, gender: b.primary_passenger_gender, phone: b.primary_passenger_phone,
  }];
  return {
    id: b.id,
    ref: b.id.slice(0, 8).toUpperCase(),
    reference: b.b2b_reference,
    status,
    trip: { id: b.trip_id, title: calmCaps(plain(trip.title)) || 'Trip' },
    departure_date: start && String(start).slice(0, 10),
    travellers: people.map((p) => ({ name: p.name, age: Number(p.age) || 0, gender: p.gender || '', phone: p.phone || null })),
    email: b.primary_passenger_email,
    pickup_point: b.pickup_point,
    currency: 'INR',
    total: round(money.owed),
    paid: round(money.paid),
    due: status === 'cancelled' ? 0 : round(money.remaining),
    pay_by: b.b2b_pay_by && String(b.b2b_pay_by).slice(0, 10),
    seat_lock: Number(b.b2b_seat_lock) || 0,
    customer_price: b.b2b_customer_price === null ? null : Number(b.b2b_customer_price),
    customer_paid: b.b2b_customer_paid === null ? null : Number(b.b2b_customer_paid),
    cancel_reason: status === 'cancelled' && b.rejection_reason !== 'Cancelled by admin' ? b.rejection_reason : null,
    created_at: b.created_at,
    image: trip.cover_image_url || trip.image_url || null,
    account_id: b.b2b_account_id,
    payments: (b.payment_transactions || []).filter((t: any) => PAID.includes(t.payment_status))
      .map((t: any) => ({ id: t.id, amount: Number(t.amount), refunded: Number(t.amount_refunded) || 0, method: t.payment_mode || '', date: t.created_at }))
      .sort((x: B2BPayment, y: B2BPayment) => y.date.localeCompare(x.date)),
  };
}

/** Newest first. Without a seller: everyone's, for the admin. */
export async function listBookings(accountId?: string): Promise<B2BBookingRow[]> {
  const rows: any[] = [];
  for (let from = 0; ; from += PAGE) {
    let query = b2bDb().from('bookings').select(COLUMNS).not('b2b_account_id', 'is', null);
    if (accountId) query = query.eq('b2b_account_id', accountId);
    const { data, error } = await query.order('created_at', { ascending: false }).order('id').range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE) return rows.map(toBooking);
  }
}

export async function getBooking(accountId: string, id: string): Promise<B2BBookingRow | null> {
  if (!UUID.test(id)) return null;
  const { data, error } = await b2bDb().from('bookings').select(COLUMNS).eq('id', id).eq('b2b_account_id', accountId).maybeSingle();
  if (error) throw error;
  return data && toBooking(data);
}

/** What the API answers: the booking without our own bookkeeping. */
export const publicBooking = ({ account_id, payments, image, ...booking }: B2BBookingRow): B2BBooking => booking;

/** What a seller owes and has paid, over all their bookings. */
export function balanceOf(bookings: B2BBookingRow[]) {
  return {
    due: round(bookings.reduce((sum, b) => sum + b.due, 0)),
    paid: round(bookings.reduce((sum, b) => sum + b.paid, 0)),
  };
}

/** The booking that already has this reference, if it is the same sale. */
async function sameReference(accountId: string, input: BookingInput): Promise<B2BBookingRow | null> {
  if (!input.reference) return null;
  const { data, error } = await b2bDb().from('bookings').select(COLUMNS)
    .eq('b2b_account_id', accountId).eq('b2b_reference', input.reference).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const found = toBooking(data);
  if (found.trip.id === input.trip_id && found.departure_date === input.departure_date
    && found.travellers.length === input.travellers.length && found.travellers[0].phone === input.travellers[0].phone) return found;
  throw new BookingProblem(409, 'reference_in_use', `You already used the reference “${input.reference}” for another booking.`);
}

/** "Asha Rao and 2 more" */
const leadOf = (b: Pick<B2BBooking, 'travellers'>) => b.travellers[0].name + (b.travellers.length > 1 ? ` and ${b.travellers.length - 1} more` : '');

/** With "Confirm bookings automatically" on, nobody has to press Confirm. Same steps as the admin's button. */
async function confirmAtOnce(id: string, tripId: string, seats: number, origin: string): Promise<void> {
  const db = b2bDb();
  const { data, error } = await db.from('bookings').update({ booking_status: 'confirmed' })
    .eq('id', id).eq('booking_status', 'pending').select('id').maybeSingle();
  if (error) throw error;
  if (!data) return;
  const { error: seatError } = await db.rpc('increment_trip_participants', { trip_id: tripId, increment_by: seats });
  if (seatError) throw seatError;
  const [{ revalidateTripById }, { notifyBookingStatus }] = await Promise.all([import('@/lib/revalidate-trips'), import('@/lib/booking-notify')]);
  await revalidateTripById(tripId);
  // The ticket takes some seconds to make and send. Whoever books must not wait for it.
  void notifyBookingStatus(origin, id, 'confirmed');
}

/** `repeated`: this reference was booked before, so nothing new was made. */
export async function createBooking(accountId: string, input: BookingInput, by: { actor: LogActor; origin: string }): Promise<{ booking: B2BBookingRow; repeated: boolean }> {
  const before = await sameReference(accountId, input);
  if (before) return { booking: before, repeated: true };

  const db = b2bDb();
  const [settings, { data: account, error: accountError }] = await Promise.all([getSettings(), db.from('b2b_accounts').select('terms').eq('id', accountId).single()]);
  if (accountError) throw accountError;
  const terms = termsFor(account.terms, settings);
  if (!settings.bookings_open) throw new BookingProblem(409, 'bookings_paused', 'Ghumakkars isn’t taking new seller bookings right now.');
  const trip = await getB2BTrip(input.trip_id);
  if (!trip || trip.id !== input.trip_id) throw new BookingProblem(404, 'trip_not_found', 'There is no trip with this ID that you can sell.');
  const departure = trip.departures.find((d) => d.date === input.departure_date);
  if (!departure) throw new BookingProblem(409, 'date_not_available', 'This trip has no departure on that date that can be booked.');
  const count = input.travellers.length;
  const full = (left: number) => new BookingProblem(409, 'not_enough_seats',
    left ? `Only ${left} ${left === 1 ? 'seat is' : 'seats are'} left on that date.` : 'That date is full.');
  if (departure.seats_left !== null && departure.seats_left < count) throw full(departure.seats_left);

  const { data: row, error: tripError } = await db.from('trips').select('is_recurring, seat_lock_price').eq('id', trip.id).single();
  if (tripError) throw tripError;
  const [lead] = input.travellers;
  const total = round(departure.b2b_price * count);

  // The first booking is always possible. After that, what is open plus this one must stay under the limit.
  const limit = terms.unpaid_limit;
  const tooMuch = (open: number) => limit !== null && open > 0 && open + total > limit;
  const overLimit = (open: number) => new BookingProblem(409, 'unpaid_limit',
    `You owe us ${rupees(open)}. With this booking it would be more than your limit of ${rupees(limit!)}. Please pay us first.`);
  if (limit !== null) {
    const open = balanceOf(await listBookings(accountId)).due;
    if (tooMuch(open)) throw overLimit(open);
  }
  const { data, error } = await db.from('bookings').insert({
    trip_id: trip.id,
    b2b_account_id: accountId,
    b2b_reference: input.reference,
    b2b_customer_price: input.customer_price,
    b2b_customer_paid: input.customer_paid,
    b2b_pay_by: payBy(terms, toDateString(todayInIndia()), input.departure_date),
    b2b_seat_lock: Math.min(total, round((terms.seat_lock ?? (Number(row.seat_lock_price) || 0)) * count)),
    // Same as our own bookings: a trip with one date keeps it on the trip.
    departure_date: row.is_recurring ? input.departure_date : null,
    number_of_participants: count,
    total_price: total,
    final_amount: total,
    payment_amount: total,
    amount_paid: 0,
    booking_status: 'pending',
    payment_status: 'pending',
    payment_method: 'full',
    payment_mode: 'b2b',
    is_offline_booking: true,
    pickup_point: input.pickup_point,
    primary_passenger_name: lead.name,
    primary_passenger_age: lead.age,
    primary_passenger_gender: lead.gender,
    primary_passenger_phone: lead.phone,
    primary_passenger_email: input.email,
    contact_phone: lead.phone,
    contact_email: input.email,
    passengers: input.travellers.map((t, i) => ({ pid: i ? `b2b_${i}` : 'primary', name: t.name, age: String(t.age), gender: t.gender, phone: t.phone ?? undefined, is_primary: i === 0 })),
  }).select('id').single();
  if (error) {
    // Two calls with the same reference at once: the other one made it.
    const other = error.code === '23505' ? await sameReference(accountId, input) : null;
    if (other) return { booking: other, repeated: true };
    throw error;
  }

  // Someone else may have taken the last seats between the check and the insert.
  const takeBack = async () => {
    const { error: undo } = await db.from('bookings').delete().eq('id', data.id);
    if (undo) throw undo;
  };
  if (departure.seats_left !== null && await isOversold(trip.id, input.departure_date)) {
    await takeBack();
    throw full(0);
  }
  // The same for the limit, when several bookings come in at once: the newer ones have to wait.
  if (limit !== null) {
    const all = await listBookings(accountId);
    const open = balanceOf(all.slice(all.findIndex((b) => b.id === data.id) + 1)).due;
    if (tooMuch(open)) {
      await takeBack();
      throw overLimit(open);
    }
  }

  const { notifyPaymentForApproval } = await import('@/lib/telegram');
  await notifyPaymentForApproval(data.id).catch((e) => console.error('Telegram notify failed:', e));
  if (settings.auto_confirm && terms.pay_when !== 'first') {
    // The booking is made. If this fails it waits for the admin, like without the setting.
    await confirmAtOnce(data.id, trip.id, count, by.origin).catch((e) => console.error('B2B booking not confirmed by itself:', e));
  }
  const booking = (await getBooking(accountId, data.id))!;
  await logB2B({
    kind: 'booking', actor: by.actor, account_id: accountId, booking_id: booking.id,
    message: `Booked ${trip.title} for ${leadOf(booking)}, leaving ${formatDeparture(input.departure_date)}, ${rupees(total)}${booking.status === 'confirmed' ? '. Confirmed automatically' : ''}`,
  });
  return { booking, repeated: false };
}

/** The customer paid the seller more, or the price changed. The next ticket shows it. */
export async function setCustomerPayment(accountId: string, id: string, payment: CustomerPayment, actor: LogActor): Promise<boolean> {
  if (!UUID.test(id)) return false;
  const { data, error } = await b2bDb().from('bookings')
    .update({ b2b_customer_price: payment.customer_price, b2b_customer_paid: payment.customer_paid })
    .eq('id', id).eq('b2b_account_id', accountId).select('id, primary_passenger_name').maybeSingle();
  if (error) throw error;
  if (data) {
    await logB2B({
      kind: 'payment', actor, account_id: accountId, booking_id: id,
      message: `${data.primary_passenger_name} has paid the seller ${rupees(payment.customer_paid || 0)} of ${rupees(payment.customer_price || 0)}`,
    });
  }
  return !!data;
}

/** A seller may take back a booking we haven't confirmed. Its seats are free again at once. */
export async function cancelWaiting(accountId: string, id: string): Promise<boolean> {
  if (!UUID.test(id)) return false;
  const { data, error } = await b2bDb().from('bookings')
    .update({ booking_status: 'cancelled', rejection_reason: 'Cancelled by the seller' })
    .eq('id', id).eq('b2b_account_id', accountId).eq('booking_status', 'pending').select('id, primary_passenger_name').maybeSingle();
  if (error) throw error;
  if (data) await logB2B({ kind: 'booking', actor: 'seller', account_id: accountId, booking_id: id, message: `Took back the booking of ${data.primary_passenger_name}` });
  return !!data;
}
