import { apiError, apiJson, apiRoute } from '@/lib/b2b/keys';
import { getB2BTrip } from '@/lib/b2b/trips';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = apiRoute<{ params: { id: string } }>(async (_request, { params }) => {
  const trip = await getB2BTrip(params.id);
  return trip ? apiJson({ trip }) : apiError(404, 'trip_not_found', 'There is no trip with this ID that you can sell.');
});
