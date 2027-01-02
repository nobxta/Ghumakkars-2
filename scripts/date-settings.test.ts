/**
 * Price, seats and on/off of one date, and trips that finish by themselves.
 *   npx tsx scripts/date-settings.test.ts
 */
import assert from 'node:assert/strict';
import { dateSettingsOf, emptyState, validateStep } from '../components/admin/trip-form/state';
import { effectivePerPersonPrice } from '../lib/early-bird';
import { isFinished } from '../lib/finish-trips';
import { moneyOf } from '../lib/booking-money';
import { isValidTripDeparture, toDateString } from '../lib/recurrence';
import { lastTripDay } from '../lib/trip-dates';
import { listPriceOn, priceRange } from '../lib/trip-price';
import { hasSeatLimit, isFull, openDepartures, seatLimitOn, seatsLeftOn } from '../lib/trip-seats';

let passed = 0;
const check = (name: string, fn: () => void) => { fn(); passed++; console.log(`  ok ${name}`); };
const inDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return toDateString(d); };
const [A, B, C] = [inDays(10), inDays(17), inDays(24)];
const trip = (date_settings?: any, over: object = {}) => ({
  is_recurring: true, recurrence_day: null, custom_dates: [A, B, C], discounted_price: 6000, max_participants: 0,
  current_participants: 0, seats_taken: {} as Record<string, number>, date_settings, ...over,
});

console.log('Price');
check('no settings (or the column is not there yet): the trip as before', () => {
  for (const s of [undefined, null, {}]) {
    assert.deepEqual(openDepartures(trip(s)), [A, B, C]);
    assert.deepEqual(priceRange(trip(s)), { from: 6000, varies: false });
  }
});
check('one dearer date: that date costs more, the card says "from"', () => {
  const t = trip({ [B]: { price: 8500 } });
  assert.equal(listPriceOn(t, B), 8500);
  assert.equal(listPriceOn(t, A), 6000);
  assert.deepEqual(priceRange(t), { from: 6000, varies: true });
});
check('the lowest price skips dates that are off or full', () => {
  assert.equal(priceRange(trip({ [A]: { price: 4000, off: true } })).from, 6000);
  assert.equal(priceRange(trip({ [A]: { price: 4000, seats: 5 } }, { seats_taken: { [A]: 5 } })).from, 6000);
});
check('early bird never changes a date with its own price', () => {
  const t = trip({ [B]: { price: 8500 } }, { early_bird_price: 5000, early_bird_conditions: { enabled: true, conditions: [{ type: 'first_bookings', value: '10' }] } });
  assert.equal(effectivePerPersonPrice(t as any, A), 5000);
  assert.equal(effectivePerPersonPrice(t as any, B), 8500);
});
check('a single-date trip ignores date settings', () => assert.equal(listPriceOn({ ...trip({ [A]: { price: 1 } }), is_recurring: false, start_date: A }, A), 6000));

console.log('Seats and on/off');
check('own seats beat the trip number; empty means the trip number, or no limit', () => {
  const t = trip({ [A]: { seats: 12 } }, { max_participants: 30, seats_taken: { [A]: 10 } });
  assert.equal(seatLimitOn(t, A), 12);
  assert.equal(seatLimitOn(t, B), 30);
  assert.equal(seatsLeftOn(t, A), 2);
  const open = trip({ [A]: { seats: 12 } });
  assert.equal(hasSeatLimit(open), true);
  assert.equal(seatLimitOn(open, B), 0);
  assert.equal(seatsLeftOn(open, B), null);
  assert.equal(hasSeatLimit(trip()), false);
});
check('a full date closes, an unlimited one never does', () => {
  const t = trip({ [A]: { seats: 12 } }, { seats_taken: { [A]: 12, [B]: 500 } });
  assert.deepEqual(openDepartures(t), [B, C]);
  assert.equal(isFull(t), false);
});
check('a date that is off cannot be booked, the others can', () => {
  const t = trip({ [B]: { off: true } });
  assert.deepEqual(openDepartures(t), [A, C]);
  assert.equal(isValidTripDeparture(B, t), false);
  assert.equal(isValidTripDeparture(A, t), true);
});

console.log('The form');
check('only what was filled in is saved, passed dates are dropped', () => {
  assert.deepEqual(dateSettingsOf({
    [A]: { price: '8500', seats: '', off: false }, [B]: { price: '', seats: '20', off: true },
    [C]: { price: '', seats: '', off: false }, '2020-01-01': { price: '1', seats: '1', off: true },
  }), { [A]: { price: 8500 }, [B]: { seats: 20, off: true } });
});
check('a wrong price or seat number is pointed out', () => {
  const s = { ...emptyState(), isRecurring: true, customDates: [A], maxSeats: '', recurringDurationDays: '3' };
  const say = (d: object) => validateStep(3, { ...s, dateDrafts: { [A]: { price: '', seats: '', off: false, ...d } } }).schedule;
  assert.equal(say({}), undefined);
  assert.match(say({ price: '0' })!, /Price/);
  assert.match(say({ seats: '0' })!, /Seats/);
  assert.match(say({ seats: '2.5' })!, /Seats/);
});

console.log('Finishing trips');
const weekend = { is_recurring: true, status: 'active', duration_days: 3, duration_text: '3 Days' };
const done = (t: object, departure: string | null, today: string, payments: string[] = []) =>
  isFinished({ departure_date: departure, trips: { ...weekend, ...t }, payment_transactions: payments.map((payment_status) => ({ payment_status })) }, today);
check('finished the day after everyone is home, never earlier', () => {
  assert.equal(done({}, '2026-12-04', '2026-12-06'), false);
  assert.equal(done({}, '2026-12-04', '2026-12-07'), true);
});
check('when days and words differ, the longer one counts', () => assert.equal(lastTripDay({ ...weekend, duration_days: 2, duration_text: '4 Days / 3 Nights' }, '2026-12-04'), '2026-12-07'));
check('one date: its end date, or the new date when postponed', () => {
  const one = { is_recurring: false, start_date: '2026-12-04', end_date: '2026-12-08' };
  assert.equal(done(one, null, '2026-12-08'), false);
  assert.equal(done(one, null, '2026-12-09'), true);
  assert.equal(done({ ...one, postponed_to_date: '2027-02-01' }, null, '2026-12-20'), false);
});
check('not while a payment waits for a check, nor cancelled, postponed without a date or undated', () => {
  assert.equal(done({}, '2026-12-04', '2026-12-20', ['verified', 'pending']), false);
  assert.equal(done({ status: 'cancelled' }, '2026-12-04', '2026-12-20'), false);
  assert.equal(done({ status: 'postponed' }, '2026-12-04', '2026-12-20'), false);
  assert.equal(done({}, null, '2026-12-20'), false);
});
check('what is left to pay is the same after completing', () => {
  const b = { payment_method: 'seat_lock', number_of_participants: 2, total_price: 12000, final_amount: 2000, addons_total: 500, user_id: 'x', payment_transactions: [{ amount: 2000, payment_status: 'verified' }] };
  assert.equal(moneyOf({ ...b, booking_status: 'seat_locked' }).remaining, 10500);
  assert.equal(moneyOf({ ...b, booking_status: 'completed' }).remaining, 10500);
});

console.log(`\n${passed} checks passed`);
