import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireAdmin } from '@/lib/auth-helpers';
import { withErrorLog } from '@/lib/error-log';
import { crewOf } from '@/lib/trip-crew';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const text = (v: unknown, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max) || null;

/** Trip leader and bus of one departure: ?date=2027-01-08 */
async function handleGET(request: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const date = request.nextUrl.searchParams.get('date') || '';
  if (!DATE.test(date)) return NextResponse.json({ error: 'Choose a departure date' }, { status: 400 });
  return NextResponse.json({ crew: await crewOf(createAdminClient(), params.id, date) });
}

async function handlePUT(request: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const body = await request.json().catch(() => ({}));
  const date = String(body.date || '');
  if (!DATE.test(date)) return NextResponse.json({ error: 'Choose a departure date' }, { status: 400 });

  const crew = {
    leader_name: text(body.leader_name, 80),
    leader_phone: text(body.leader_phone, 20),
    bus_number: text(body.bus_number, 40),
    bus_note: text(body.bus_note, 300),
  };
  const digits = (crew.leader_phone || '').replace(/\D/g, '');
  if (crew.leader_phone && (digits.length < 10 || digits.length > 13)) {
    return NextResponse.json({ error: 'Check the leader’s phone number' }, { status: 400 });
  }

  const row = createAdminClient().from('trip_departure_crew');
  const { error } = Object.values(crew).some(Boolean)
    ? await row.upsert({ trip_id: params.id, departure_date: date, ...crew, updated_at: new Date().toISOString() })
    : await row.delete().eq('trip_id', params.id).eq('departure_date', date);
  if (error) throw error;
  return NextResponse.json({ crew: Object.values(crew).some(Boolean) ? crew : null });
}

export const GET = withErrorLog('admin', 'Read trip leader and bus', handleGET);
export const PUT = withErrorLog('admin', 'Save trip leader and bus', handlePUT);
