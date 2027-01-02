/**
 * Booking-flow rules: early-bird price window + ₹0 bookings count as paid.
 *   npx tsx scripts/booking-flow-fixes.test.ts
 */
import assert from 'node:assert/strict';
import { derivePaymentStatus, moneyOf } from '../lib/booking-money';
import { effectivePerPersonPrice } from '../lib/early-bird';

let passed = 0;
const check = (name: string, fn: () => void) => {
  fn();
  passed++;
  console.log(`  ok ${name}`);
};

const trip = (conditions: any[], current = 0) => ({
  discounted_price: 10000,
  early_bird_price: 8000,
  current_participants: current,
  early_bird_conditions: { enabled: true, conditions },
});
const now = new Date('2026-11-19T12:00:00Z');

console.log('Early bird');
check('active inside the date range', () => {
  assert.equal(effectivePerPersonPrice(trip([{ type: 'date_range', value: '2026-11-01|2026-11-30' }]), null, now), 8000);
});
check('regular price after the date range ends', () => {
  assert.equal(effectivePerPersonPrice(trip([{ type: 'date_range', value: '2026-10-01|2026-10-31' }]), null, now), 10000);
});
check('regular price once the first N seats are gone', () => {
  assert.equal(effectivePerPersonPrice(trip([{ type: 'first_bookings', value: '10' }], 10), null, now), 10000);
  assert.equal(effectivePerPersonPrice(trip([{ type: 'first_bookings', value: '10' }], 9), null, now), 8000);
});
check('disabled / no conditions → regular price', () => {
  assert.equal(effectivePerPersonPrice({ ...trip([]), early_bird_conditions: { enabled: false } }, null, now), 10000);
  assert.equal(effectivePerPersonPrice(trip([]), null, now), 10000);
});

console.log('Payment status');
check('nothing owed and nothing paid is paid (wallet + coupon covered it)', () => {
  assert.equal(derivePaymentStatus(0, 0, false), 'paid');
});
check('something owed and nothing paid is pending', () => {
  assert.equal(derivePaymentStatus(0, 500, false), 'pending');
});
check('refunded stays refunded', () => {
  assert.equal(derivePaymentStatus(0, 0, true), 'refunded');
});
check('fully wallet-covered booking with a ₹0 ledger row shows paid', () => {
  const m = moneyOf({
    user_id: 'u1', number_of_participants: 1, total_price: 5000, final_amount: 0,
    coupon_discount: 1000, wallet_amount_used: 4000, payment_method: 'full',
    trips: { discounted_price: 5000 },
    payment_transactions: [{ amount: 0, payment_status: 'verified' }],
  });
  assert.equal(m.remaining, 0);
  assert.equal(m.status, 'paid');
});

console.log(`\nAll ${passed} booking-flow checks passed.`);
