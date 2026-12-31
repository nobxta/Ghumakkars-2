import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth-helpers';
import { MailboxError } from './connection';

/** Runs a mailbox route for admins only and turns failures into a message the page can show. */
export async function mailRoute(work: (adminId: string) => Promise<unknown>): Promise<Response> {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  try {
    const result = await work(auth.user.id);
    if (result instanceof Response) return result;
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error: any) {
    if (error instanceof MailboxError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('[Mailbox]', error);
    return NextResponse.json({ error: 'The mail server had a problem. Try again in a moment.' }, { status: 502 });
  }
}

export const toUid = (v: unknown) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 && n <= 0xffffffff ? n : null;
};
