import { NextRequest, NextResponse } from 'next/server';
import { getSeller } from '@/lib/b2b/auth';
import { cancelWaiting, setCustomerPayment } from '@/lib/b2b/bookings';
import { readCustomerPayment } from '@/lib/b2b/validate';
import { withErrorLog } from '@/lib/error-log';

export const runtime = 'nodejs';

/** What the customer pays the seller, for the ticket. */
export const PATCH = withErrorLog('booking', 'B2B seller customer payment', async (request: NextRequest, { params }: { params: { id: string } }) => {
  const seller = await getSeller();
  if (!seller) return NextResponse.json({ error: 'Please log in again.' }, { status: 401 });
  const form = readCustomerPayment(await request.json().catch(() => null), true);
  if ('error' in form) return NextResponse.json({ error: form.error }, { status: 400 });
  if (!(await setCustomerPayment(seller.id, params.id, form.value, 'seller'))) return NextResponse.json({ error: 'We can’t find this booking.' }, { status: 404 });
  return NextResponse.json({ ok: true });
}, { log4xx: false });

/** Takes back a booking that is still waiting for us. */
export const DELETE = withErrorLog('booking', 'B2B seller cancels booking', async (_request: NextRequest, { params }: { params: { id: string } }) => {
  const seller = await getSeller();
  if (!seller) return NextResponse.json({ error: 'Please log in again.' }, { status: 401 });
  if (!(await cancelWaiting(seller.id, params.id))) {
    return NextResponse.json({ error: 'We already handled this booking. Reload the page to see it.' }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}, { log4xx: false });
