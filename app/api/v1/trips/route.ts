import { apiJson, apiRoute } from '@/lib/b2b/keys';
import { listB2BTrips } from '@/lib/b2b/trips';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = apiRoute(async () => apiJson({ trips: await listB2BTrips() }));
