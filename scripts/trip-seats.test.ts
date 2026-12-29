/**
 * Which trips can be booked, and seats counted per departure.
 *   npx tsx scripts/trip-seats.test.ts
 */
import assert from 'node:assert/strict';
import { bookingEnded, isClosedForBooking, isFull, openDepartures, seatCount, seatsLeftOn } from '../lib/trip-seats';
import { seatsTakenByDate } from '../lib/trip-seats-server';

let passed = 0;
const check = async (name: string, fn: () => void | Promise<void>) => {
  await fn();
  passed++;
  console.log(`  ok ${name}`);
};

const today = new Date(2026, 11, 29); // Tuesday
const fridays = ['2027-01-01', '2027-01-08'];
const weekly = (over: object = {}) => ({
  is_recurring: true, recurrence_day: 5, recurrence_weeks_ahead: 2,
  max_participants: 40, current_participants: 82, seats_taken: {} as Record<string, number> | null, ...over,
});

(async () => {
  console.log('Closed for booking');
  await check('one date: closed after its deadline or once it has left, open on the day itself', () => {
    const one = { is_active: true, status: 'active', is_recurring: false, start_date: '2027-01-10' };
    assert.equal(bookingEnded(one, today), false);
    assert.equal(isClosedForBooking({ ...one, booking_deadline_date: '2026-12-29' }, today), false);
    assert.equal(isClosedForBooking({ ...one, booking_deadline_date: '2026-12-28' }, today), true);
    assert.equal(isClosedForBooking({ ...one, start_date: '2026-12-28' }, today), true);
    assert.equal(isClosedForBooking({ ...one, start_date: '2026-12-28', postponed_to_date: '2027-02-01' }, today), false);
    assert.equal(isClosedForBooking({ ...one, start_date: null }, today), false);
  });
  await check('several dates: an old first date or deadline closes nothing', () =>
    assert.equal(isClosedForBooking({ is_active: true, status: 'active', is_recurring: true, start_date: '2026-01-01', booking_deadline_date: '2026-01-01' }, today), false));
  await check('a live trip is open', () => assert.equal(isClosedForBooking({ is_active: true, booking_disabled: false, status: 'active' }), false));
  await check('paused, hidden and past trips are closed', () => {
    assert.equal(isClosedForBooking({ is_active: true, booking_disabled: true, status: 'active' }), true);
    assert.equal(isClosedForBooking({ is_active: false, booking_disabled: false, status: 'active' }), true);
    for (const status of ['cancelled', 'postponed', 'completed']) {
      assert.equal(isClosedForBooking({ is_active: true, booking_disabled: false, status }), true);
    }
  });

  console.log('Seats per date');
  await check('people on other dates do not fill a trip', () => {
    assert.equal(isFull(weekly(), today), false);
    assert.deepEqual(seatCount(weekly(), today), { left: 80, total: 80 });
  });
  await check('a full date closes, the others stay open', () => {
    const t = weekly({ seats_taken: { '2027-01-01': 40, '2027-01-08': 37 } });
    assert.deepEqual(openDepartures(t, today), ['2027-01-08']);
    assert.equal(seatsLeftOn(t, '2027-01-08'), 3);
    assert.equal(isFull(t, today), false);
  });
  await check('full only when every date is full, and overbooking never hides another date', () => {
    assert.equal(isFull(weekly({ seats_taken: { [fridays[0]]: 40, [fridays[1]]: 45 } }), today), true);
    assert.equal(isFull(weekly({ seats_taken: { [fridays[0]]: 60 } }), today), false);
  });
  await check('no limit, unknown counts or no dates: never full', () => {
    assert.equal(isFull(weekly({ max_participants: null }), today), false);
    assert.equal(isFull(weekly({ seats_taken: null }), today), false);
    assert.equal(isFull(weekly({ recurrence_day: null }), today), false);
  });
  await check('a trip with one date still uses its own total', () => {
    const one = { is_recurring: false, start_date: '2027-01-05', max_participants: 10 };
    assert.equal(isFull({ ...one, current_participants: 12 }, today), true);
    assert.deepEqual(seatCount({ ...one, current_participants: 4 }, today), { left: 6, total: 10 });
  });

  console.log('Counting bookings');
  const ago = (min: number) => new Date(Date.now() - min * 60000).toISOString();
  const rows = [
    { departure_date: fridays[0], number_of_participants: 3, booking_status: 'confirmed' },
    { departure_date: fridays[0], number_of_participants: 2, booking_status: 'pending', payment_mode: 'cash', created_at: ago(500) },
    { departure_date: fridays[0], number_of_participants: 4, booking_status: 'pending', payment_mode: 'razorpay', created_at: ago(5) },
    { departure_date: fridays[0], number_of_participants: 5, booking_status: 'pending', payment_mode: 'razorpay', created_at: ago(90) },
    { departure_date: fridays[1], number_of_participants: null, booking_status: 'seat_locked' },
  ];
  const query: any = { select: () => query, eq: () => query, gte: () => query, in: async () => ({ data: rows, error: null }) };
  const admin: any = { from: () => query };
  await check('booked and waiting for admin count, online payments only when asked and still fresh', async () => {
    assert.deepEqual(await seatsTakenByDate(admin, 't'), { [fridays[0]]: 5, [fridays[1]]: 1 });
    assert.deepEqual(await seatsTakenByDate(admin, 't', { checkouts: true }), { [fridays[0]]: 9, [fridays[1]]: 1 });
  });

  console.log(`\nAll ${passed} trip-seat checks passed.`);
})().catch((e) => { console.error(e); process.exit(1); });
