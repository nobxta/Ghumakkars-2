import { NextRequest, NextResponse } from 'next/server';
import { getSeller } from '@/lib/b2b/auth';
import { logB2B } from '@/lib/b2b/log';
import { MAX_UPLOAD_MB, brandColour, readWordmark, saveWordmark } from '@/lib/b2b/wordmark';
import { withErrorLog } from '@/lib/error-log';

export const runtime = 'nodejs';

const refuse = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** POST a form with `file` → the wordmark as it will be on tickets, and the colour taken from it. Replaces the old one. */
export const POST = withErrorLog('system', 'B2B wordmark', async (request: NextRequest) => {
  const seller = await getSeller();
  if (!seller) return refuse('Please log in again.', 401);
  const tooBig = `The file is too big. Use one under ${MAX_UPLOAD_MB} MB.`;
  if (Number(request.headers.get('content-length')) > (MAX_UPLOAD_MB + 1) * 1024 * 1024) return refuse(tooBig);
  const file = await request.formData().then((form) => form.get('file'), () => null);
  if (!file || typeof file === 'string' || !file.size) return refuse('Choose a picture first.');
  if (file.size > MAX_UPLOAD_MB * 1024 * 1024) return refuse(tooBig);
  const made = await readWordmark(Buffer.from(await file.arrayBuffer()));
  if ('error' in made) return refuse(made.error);
  await saveWordmark(seller.id, made.png);
  await logB2B({ kind: 'seller', actor: 'seller', account_id: seller.id, message: 'Uploaded a new wordmark' });
  return NextResponse.json({ wordmark: made.png, colour: await brandColour(made.png) });
}, { log4xx: false });
