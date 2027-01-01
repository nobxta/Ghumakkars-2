import { NextRequest, NextResponse } from 'next/server';
import { getSeller } from '@/lib/b2b/auth';
import { BookingProblem, createBooking } from '@/lib/b2b/bookings';
import { readBookingForm } from '@/lib/b2b/validate';
import { withErrorLog } from '@/lib/error-log';
import { hitLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';

export const POST = withErrorLog('booking', 'B2B seller booking', async (request: NextRequest) => {
  const seller = await getSeller();
  if (!seller) return NextResponse.json({ error: 'Please log in again.' }, { status: 401 });
  if (!hitLimit(`b2b-book:${seller.id}`, 40, 15 * 60_000).ok) {
    return NextResponse.json({ error: 'That is a lot of bookings at once. Please wait a few minutes.' }, { status: 429 });
  }
  const form = readBookingForm(await request.json().catch(() => null), seller.send_tickets, true);
  if ('error' in form) return NextResponse.json({ error: form.error }, { status: 400 });
  try {
    const { booking, repeated } = await createBooking(seller.id, form.value, { actor: 'seller', origin: request.nextUrl.origin });
    if (repeated) return NextResponse.json({ error: `You already have a booking with the number “${booking.reference}”.` }, { status: 409 });
    return NextResponse.json({ id: booking.id });
  } catch (e) {
    if (e instanceof BookingProblem) return NextResponse.json({ error: e.message }, { status: e.status });
    throw e;
  }
}, { log4xx: false });
