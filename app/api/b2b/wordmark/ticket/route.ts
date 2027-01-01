import { getSeller } from '@/lib/b2b/auth';
import { testTicket } from '@/lib/b2b/ticket';
import { withErrorLog } from '@/lib/error-log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET → a made-up ticket with the seller's wordmark, to look at. Opened as a page, so signed out goes to login. */
export const GET = withErrorLog('system', 'B2B test ticket', async () => {
  const seller = await getSeller();
  if (!seller) return new Response(null, { status: 307, headers: { Location: '/b2b/login' } });
  return testTicket(seller);
}, { log4xx: false });
