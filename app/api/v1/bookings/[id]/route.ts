import { getBooking, publicBooking, setCustomerPayment } from '@/lib/b2b/bookings';
import { apiError, apiJson, apiRoute } from '@/lib/b2b/keys';
import { readCustomerPayment } from '@/lib/b2b/validate';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = apiRoute<{ params: { id: string } }>(async (_request, { params }, seller) => {
  const booking = await getBooking(seller.id, params.id);
  return booking ? apiJson({ booking: publicBooking(booking) }) : apiError(404, 'booking_not_found', 'You have no booking with this ID.');
});

/** What the customer pays the seller, for the ticket. */
export const PATCH = apiRoute<{ params: { id: string } }>(async (request, { params }, seller) => {
  const form = readCustomerPayment(await request.json().catch(() => null), true);
  if ('error' in form) return apiError(400, 'invalid_booking', form.error);
  const booking = await setCustomerPayment(seller.id, params.id, form.value, 'api') && await getBooking(seller.id, params.id);
  return booking ? apiJson({ booking: publicBooking(booking) }) : apiError(404, 'booking_not_found', 'You have no booking with this ID.');
});
