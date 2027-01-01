import { apiError, apiRoute } from '@/lib/b2b/keys';
import { ticketFile } from '@/lib/b2b/ticket';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = apiRoute<{ params: { id: string } }>(async (_request, { params }, seller) =>
  (await ticketFile(seller.id, params.id)) ?? apiError(404, 'ticket_not_ready', 'There is no ticket yet. It is ready once we confirm the booking.'));
