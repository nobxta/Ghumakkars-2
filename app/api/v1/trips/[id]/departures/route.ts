import { apiError, apiJson, apiRoute } from '@/lib/b2b/keys';
import { getB2BTrip } from '@/lib/b2b/trips';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Only dates, seats and the price: small enough to ask for right before a sale. */
export const GET = apiRoute<{ params: { id: string } }>(async (_request, { params }) => {
  const trip = await getB2BTrip(params.id);
  if (!trip) return apiError(404, 'trip_not_found', 'There is no trip with this ID that you can sell.');
  return apiJson({ trip_id: trip.id, status: trip.status, currency: trip.currency, b2b_price: trip.b2b_price, departures: trip.departures });
});
