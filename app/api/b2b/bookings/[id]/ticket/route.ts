import { NextRequest, NextResponse } from 'next/server';
import { getSeller } from '@/lib/b2b/auth';
import { ticketFile } from '@/lib/b2b/ticket';
import { withErrorLog } from '@/lib/error-log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withErrorLog('booking', 'B2B seller ticket', async (_request: NextRequest, { params }: { params: { id: string } }) => {
  const seller = await getSeller();
  if (!seller) return NextResponse.json({ error: 'Please log in again.' }, { status: 401 });
  return (await ticketFile(seller.id, params.id)) ?? NextResponse.json({ error: 'There is no ticket yet.' }, { status: 404 });
}, { log4xx: false });
