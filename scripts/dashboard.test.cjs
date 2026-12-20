const { test } = require('node:test');
const assert = require('node:assert/strict');

// Run with node --require tsx/cjs --test scripts/dashboard.test.cjs.
// Replace the network boundary only. The route and money helpers run unchanged.
let rows = [];
let failure = false;
const from = table => {
  const result = {
    data: table === 'bookings' ? rows.slice(0, 10000) : [],
    error: failure && table === 'bookings' ? { message: 'unavailable' } : null,
    count: table === 'bookings' ? rows.length : 0,
  };
  for (const method of ['select', 'eq', 'gte', 'lte', 'order', 'single', 'limit']) {
    result[method] = () => result;
  }
  return result;
};
for (const [path, stub] of Object.entries({
  '@/lib/auth-helpers': { requireAdmin: async () => ({ user: { id: 'test-admin' } }) },
  '@/lib/supabase/admin': { createAdminClient: () => ({ from }) },
})) {
  require.cache[require.resolve(path)] = { loaded: true, exports: stub };
}
const { GET } = require('../app/api/admin/dashboard/route.ts');
const start = '2025-12-31T18:30:00.000Z';
const end = '2026-01-01T18:29:59.999Z';
const query = (to = end) => GET(new Request('http://localhost/api/admin/dashboard?from=' + start + '&to=' + to));
const booking = (id, at, status = 'confirmed') => ({
  id, trip_id: 'trip', booking_status: status, created_at: at,
  number_of_participants: 2, final_amount: 1000, total_price: 1000,
  payment_transactions: [{ amount: 400, amount_refunded: 50, payment_method: 'upi', payment_status: 'partially_refunded', created_at: at }],
});

test('empty dashboard has zero stages, amounts and activity', async () => {
  rows = [];
  const d = await (await query()).json();
  assert.equal(d.period.collected, 0);
  assert.equal(d.pipeline.total, 0);
  assert.equal(d.series.length, 1);
  assert.deepEqual(d.paymentMix, []);
  assert.equal(d.bookingHeat.flat().reduce((a,b) => a+b), 0);
});

test('IST midnight, refunds and cancelled bookings reconcile across cards', async () => {
  rows = [booking('before', '2025-12-31T18:29:59.999Z'), booking('first', start), booking('last', end), booking('cancel', start, 'cancelled')];
  const d = await (await query()).json();
  assert.equal(d.prev.collected, 350);
  assert.equal(d.prev.from, '2025-12-30T18:30:00.000Z');
  assert.equal(d.period.collected, 700);
  assert.equal(d.series[0].collected, 700);
  assert.equal(d.paymentMix[0].amount, 700);
  assert.equal(d.topTrips[0].collected, 700);
  assert.equal(d.period.travellers, 4);
  assert.equal(d.pipeline.total, 3);
  assert.equal(d.pipeline.cancelled, 1);
  assert.equal(d.bookingHeat[3][0], 2);
  assert.equal(d.bookingHeat[3][7], 1);
});

test('long periods retain all rows in bounded chart groups', async () => {
  const last = '2026-12-31T18:29:59.999Z';
  rows = Array.from({ length: 10000 }, (_, i) => booking(String(i), i % 2 ? start : last));
  const d = await (await query(last)).json();
  assert.ok(d.series.length <= 120);
  assert.equal(d.series.at(-1).end, '2026-12-31');
  assert.equal(d.series.reduce((s,p) => s + p.collected, 0), 3500000);
  assert.equal(d.series.at(-1).bookings, 5000);
  assert.equal(d.limited, false);
  rows.push(booking('omitted', start));
  const truncated = await (await query(last)).json();
  assert.equal(truncated.limited, true);
});

test('invalid windows and failed reads are not shown as empty results', async () => {
  assert.equal((await query('2025-01-01')).status, 400);
  failure = true;
  try { assert.equal((await query()).status, 503); } finally { failure = false; }
});
