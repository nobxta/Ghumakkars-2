import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireAuth } from '@/lib/auth-helpers';
import { withErrorLog } from '@/lib/error-log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Seat locked or confirmed, and what comes after. Not pending, rejected or cancelled. */
const HAS_SEAT = ['seat_locked', 'remaining_submitted', 'confirmed', 'referred', 'on_trip', 'completed'];

/**
 * What only a booked traveller may see: the WhatsApp group. Empty until their seat is held.
 * The trip leader and bus are for the admin only, never send them from here.
 */
async function handleGET(_request: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;

  const admin = createAdminClient();
  const { data: booking, error } = await admin
    .from('bookings')
    .select('booking_status, trips ( whatsapp_group_link )')
    .eq('id', params.id)
    .eq('user_id', auth.user.id)
    .maybeSingle();
  if (error) throw error;
  if (!booking) return NextResponse.json({ error: 'Booking not found' }, { status: 404 });

  const trip: any = booking.trips;
  const allowed = !!trip && HAS_SEAT.includes(String(booking.booking_status));
  return NextResponse.json({ link: (allowed && trip.whatsapp_group_link) || null });
}

export const GET = withErrorLog('booking', 'Trip group link', handleGET);
