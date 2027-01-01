import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth-helpers';
import { getWordmark } from '@/lib/b2b/wordmark';
import { withErrorLog } from '@/lib/error-log';

export const runtime = 'nodejs';

/** A seller's wordmark as a picture, for the admin pages. */
export const GET = withErrorLog('admin', 'B2B seller wordmark', async (_request: NextRequest, { params }: { params: { id: string } }) => {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const mark = await getWordmark(params.id);
  if (!mark) return NextResponse.json({ error: 'No wordmark.' }, { status: 404 });
  return new NextResponse(new Uint8Array(Buffer.from(mark.slice(mark.indexOf(',') + 1), 'base64')), {
    headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=300' },
  });
});
