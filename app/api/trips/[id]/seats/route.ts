import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireAuth } from '@/lib/auth-helpers';
import { seatsTakenByDate } from '@/lib/trip-seats-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Seats taken on each date right now, for the date picker on the booking form. */
export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;
  try {
    return NextResponse.json({ seats_taken: await seatsTakenByDate(createAdminClient(), params.id, { checkouts: true }) });
  } catch (e) {
    console.error('trip seats:', e);
    return NextResponse.json({ error: 'Could not load seats' }, { status: 500 });
  }
}
