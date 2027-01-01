import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth-helpers';
import { pickTrips } from './data';
import { readWords } from './render';
import type { Mail } from './send';
import { isDesign, isTemplate } from './templates';
import { SENDERS } from './types';

/** An error whose text is meant for the admin. */
export class Refused extends Error { constructor(message: string, readonly status = 400) { super(message); } }

/** Runs an admin-only route and turns every error into a message the page can show. */
export async function newsRoute(run: (user: { id: string; email?: string }) => Promise<object>) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  try {
    return NextResponse.json(await run(auth.user));
  } catch (e) {
    if (!(e instanceof Refused)) console.error('[Newsletter]', e);
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Something went wrong.' }, { status: e instanceof Refused ? e.status : 500 });
  }
}

/** The mail as the page sent it, checked. Trips are read from the database, never taken from the page. */
export async function readMail(body: any): Promise<Mail> {
  if (!isTemplate(body?.template)) throw new Refused('Unknown mail.');
  if (!isDesign(body.template, body.design)) throw new Refused('Unknown design.');
  const from = SENDERS.find((s) => s.email === body.from)?.email || SENDERS[0].email;
  return { template: body.template, design: body.design, words: readWords(body.words), trips: await pickTrips(body.tripIds), from };
}
