/**
 * Server-side Razorpay lookup used to confirm bookings the browser never reported.
 *   npx tsx scripts/razorpay-reconcile.test.ts
 */
import assert from 'node:assert/strict';
import { findPaidRazorpayPayment } from '../lib/razorpay';

const fake = (orders: any[], payments: Record<string, any[]>, failList = false) => ({
  orders: {
    all: async () => { if (failList) throw new Error('down'); return { items: orders }; },
    fetch: async (id: string) => orders.find((o) => o.id === id),
    fetchPayments: async (id: string) => ({ items: payments[id] || [] }),
  },
});
const B = 'booking-1';

(async () => {
  let r: any = await findPaidRazorpayPayment(fake([{ id: 'o1', amount: 400000, notes: { bookingId: B } }], { o1: [{ id: 'p1', status: 'captured', amount: 400000 }] }), B);
  assert.equal(r.payment.id, 'p1'); console.log('  ok finds a captured payment');

  r = await findPaidRazorpayPayment(fake([
    { id: 'o1', amount: 400000, notes: { bookingId: B } },
    { id: 'o2', amount: 400000, notes: { bookingId: B } },
  ], { o1: [{ id: 'p1', status: 'failed', amount: 400000 }], o2: [{ id: 'p2', status: 'authorized', amount: 400000 }] }), B);
  assert.equal(r.payment.id, 'p2'); console.log('  ok finds payment on an earlier/other checkout attempt');

  r = await findPaidRazorpayPayment(fake([{ id: 'o1', amount: 400000, notes: { bookingId: 'other' } }], { o1: [{ id: 'p1', status: 'captured', amount: 400000 }] }), B);
  assert.equal(r, null); console.log("  ok ignores another booking's order");

  r = await findPaidRazorpayPayment(fake([{ id: 'o1', amount: 400000, notes: { bookingId: B } }], { o1: [{ id: 'p1', status: 'captured', amount: 100 }] }), B);
  assert.equal(r, null); console.log('  ok ignores an underpayment');

  r = await findPaidRazorpayPayment(fake([{ id: 'o1', amount: 400000, notes: { bookingId: B } }], { o1: [{ id: 'p1', status: 'created', amount: 400000 }] }), B);
  assert.deepEqual(r, { inProgress: true }); console.log('  ok reports a UPI payment still in progress');

  r = await findPaidRazorpayPayment(fake([{ id: 'o9', amount: 400000, notes: { bookingId: B } }], { o9: [{ id: 'p9', status: 'captured', amount: 400000 }] }, true), B, ['o9']);
  assert.equal(r.payment.id, 'p9'); console.log('  ok falls back to the known order id when listing fails');

  console.log('\nAll reconcile checks passed.');
})().catch((e) => { console.error(e); process.exit(1); });
