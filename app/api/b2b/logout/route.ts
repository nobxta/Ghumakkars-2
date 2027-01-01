import { NextResponse } from 'next/server';
import { endSession } from '@/lib/b2b/auth';
import { withErrorLog } from '@/lib/error-log';

export const runtime = 'nodejs';

export const POST = withErrorLog('auth', 'B2B seller logout', async () => {
  await endSession();
  return NextResponse.json({ ok: true });
});
