import { BookingProblem, createBooking, publicBooking } from '@/lib/b2b/bookings';
import { apiError, apiJson, apiRoute } from '@/lib/b2b/keys';
import { readBookingForm } from '@/lib/b2b/validate';

export const runtime = 'nodejs';

/** Books seats. The reference is required here, so a program can safely send the same sale again. */
export const POST = apiRoute(async (request, _context, seller) => {
  const body = await request.json().catch(() => null);
  const form = readBookingForm(body, seller.send_tickets);
  if ('error' in form) return apiError(400, 'invalid_booking', form.error);
  if (!form.value.reference) return apiError(400, 'invalid_booking', 'Send your own booking number as "reference".');
  try {
    const { booking, repeated } = await createBooking(seller.id, form.value, { actor: 'api', origin: request.nextUrl.origin });
    return apiJson({ booking: publicBooking(booking) }, repeated ? 200 : 201);
  } catch (e) {
    if (e instanceof BookingProblem) return apiError(e.status, e.code, e.message);
    throw e;
  }
});
