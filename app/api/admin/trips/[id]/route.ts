import { NextRequest, NextResponse } from 'next/server';
import { bookingsHoldingMoney, holdingMoneyMessage } from '@/lib/booking-delete-guard';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireAdmin } from '@/lib/auth-helpers';
import { revalidatePublicTrips } from '@/lib/revalidate-trips';
import { paidOf } from '@/lib/booking-money';

export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await requireAdmin();
    if (auth instanceof NextResponse) return auth;

    const { id } = params;
    const adminClient = createAdminClient();

    // Fetch trip
    const { data: trip, error: tripError } = await adminClient
      .from('trips')
      .select('*')
      .eq('id', id)
      .single();

    if (tripError || !trip) {
      return NextResponse.json(
        { error: 'Trip not found' },
        { status: 404 }
      );
    }

    // The edit form needs the trip alone.
    if (request.nextUrl.searchParams.has('only_trip')) return NextResponse.json({ trip });

    // Fetch bookings with related data
    const { data: bookings, error: bookingsError } = await adminClient
      .from('bookings')
      .select(`
        *,
        payment_transactions (
          id,
          amount,
          amount_refunded,
          payment_mode,
          payment_method,
          payment_status,
          collected_by,
          created_at
        ),
        booking_addons (
          id,
          trip_addon_id,
          name,
          pricing_method,
          unit_price,
          selected_passenger_ids,
          selected_passenger_names,
          quantity,
          room_count,
          chargeable_units,
          addon_total,
          status,
          payment_status,
          created_at
        )
      `)
      .eq('trip_id', id)
      .order('created_at', { ascending: false });

    if (bookingsError) {
      // Never show a trip as empty only because its bookings could not be read.
      console.error('Error fetching bookings:', bookingsError);
      return NextResponse.json({ error: 'Its bookings could not be read. Please try again.' }, { status: 500 });
    }

    // Fetch user profiles for bookings
    let users: any[] = [];
    if (bookings && bookings.length > 0) {
      const userIds = Array.from(new Set(bookings.map((b: any) => b.user_id).filter(Boolean)));
      if (userIds.length > 0) {
        const { data: profiles } = await adminClient
          .from('profiles')
          .select('id, first_name, last_name, email, phone, avatar_url')
          .in('id', userIds);

        if (profiles) {
          users = profiles;
          
          // Map profiles to bookings
          const profileMap = new Map(profiles.map((p: any) => [p.id, p]));
          bookings.forEach((booking: any) => {
            booking.profiles = profileMap.get(booking.user_id) || null;
          });
        }
      }
    }

    // Calculate metrics
    const confirmedBookings = bookings?.filter((b: any) => b.booking_status === 'confirmed') || [];
    const pendingBookings = bookings?.filter((b: any) => 
      b.booking_status === 'pending' || b.booking_status === 'seat_locked'
    ) || [];

    // Revenue excludes cancelled/rejected bookings (treated as refunded) and
    // partner bookings (their money is settled with the partner; we earn a margin).
    const earningBookings = bookings?.filter((b: any) =>
      !['cancelled', 'rejected'].includes(b.booking_status) && !b.partner_id && b.booking_status !== 'referred'
    ) || [];

    // Money actually kept: ledger minus refunds (legacy offline rows fall back to
    // amount_paid). Offline bookings with a ledger row are counted once.
    const totalRevenue = earningBookings.reduce((sum: number, b: any) => sum + paidOf(b), 0);

    const totalParticipants = bookings?.reduce((sum: number, b: any) => 
      sum + (parseInt(String(b.number_of_participants || 1))), 0
    ) || 0;

    const averageBookingValue = confirmedBookings.length > 0
      ? totalRevenue / confirmedBookings.length
      : 0;

    const metrics = {
      totalRevenue,
      totalBookings: bookings?.length || 0,
      confirmedBookings: confirmedBookings.length,
      pendingBookings: pendingBookings.length,
      totalParticipants,
      averageBookingValue,
    };

    return NextResponse.json({
      trip,
      bookings: bookings || [],
      metrics,
      users,
    });
  } catch (error: any) {
    console.error('Error fetching trip details:', error);
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await requireAdmin();
    if (auth instanceof NextResponse) return auth;

    const { id } = params;
    const force = request.nextUrl.searchParams.get('force') === 'true';
    const adminClient = createAdminClient();

    // Check if trip has bookings
    const { data: bookings, error: bookingsError } = await adminClient
      .from('bookings')
      .select('id')
      .eq('trip_id', id);

    if (bookingsError) {
      console.error('Error checking bookings:', bookingsError);
    }

    if (bookings && bookings.length > 0 && !force) {
      return NextResponse.json(
        { error: 'This trip has existing bookings. Confirm again with force=true to delete.' },
        { status: 400 }
      );
    }

    // Never erase money customers paid, even with force.
    if (bookings && bookings.length > 0) {
      const paid = await bookingsHoldingMoney(adminClient, bookings.map((b: any) => b.id));
      if (paid.length) {
        return NextResponse.json({ error: holdingMoneyMessage(paid, 'this trip'), code: 'HAS_PAYMENTS' }, { status: 409 });
      }
    }

    // Force delete: remove dependent records first
    if (bookings && bookings.length > 0 && force) {
      const bookingIds = bookings.map((b: any) => b.id);
      const { error: txErr } = await adminClient
        .from('payment_transactions')
        .delete()
        .in('booking_id', bookingIds);
      if (txErr) {
        console.error('Error deleting payment_transactions:', txErr);
        return NextResponse.json({ error: 'Failed to delete payment transactions: ' + txErr.message }, { status: 500 });
      }
      const { error: bkErr } = await adminClient
        .from('bookings')
        .delete()
        .eq('trip_id', id);
      if (bkErr) {
        console.error('Error deleting bookings:', bkErr);
        return NextResponse.json({ error: 'Failed to delete bookings: ' + bkErr.message }, { status: 500 });
      }
    }

    const { error } = await adminClient
      .from('trips')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('Error deleting trip:', error);
      return NextResponse.json(
        { error: error.message },
        { status: 500 }
      );
    }

    // Trip removed — drop it from the cached list and detail pages now.
    revalidatePublicTrips();
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Error deleting trip:', error);
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}
