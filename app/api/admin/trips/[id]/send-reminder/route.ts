import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireAdmin } from '@/lib/auth-helpers';
import { sendTripReminderEmail } from '@/lib/email';
import { batchEndDate } from '@/lib/recurrence';

export const runtime = "nodejs";

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await requireAdmin();
    if (auth instanceof NextResponse) return auth;

    const { id } = params;
    const adminClient = createAdminClient();

    // Get trip details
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

    // Get all bookings for this trip
    const { data: bookings, error: bookingsError } = await adminClient
      .from('bookings')
      .select(`
        *,
        profiles:user_id (
          email,
          first_name,
          last_name
        )
      `)
      .eq('trip_id', id)
      .in('booking_status', ['confirmed', 'seat_locked']);

    if (bookingsError) {
      console.error('Error fetching bookings:', bookingsError);
      return NextResponse.json(
        { error: 'Failed to fetch bookings' },
        { status: 500 }
      );
    }

    // Send reminder emails
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const results = await Promise.all(bookings.map(async (booking: any) => {
      const user = booking.profiles;
      // A seller's customer hears from the seller, not from us.
      if (!user?.email || booking.b2b_account_id) return false;

      // Repeating trips: the dates of this person's departure, not the trip's own.
      const own = trip.is_recurring && booking.departure_date;
      const startDate = own ? booking.departure_date : trip.start_date;
      if (startDate && String(startDate).slice(0, 10) < today) return false; // already travelled
      try {
        await sendTripReminderEmail(user.email, user.first_name, {
          bookingId: booking.id,
          tripTitle: trip.title,
          destination: trip.destination,
          photo: trip.cover_image_url || trip.image_url,
          startDate,
          endDate: own ? batchEndDate(booking.departure_date, trip.duration_days) : trip.end_date,
          pickupPoint: booking.pickup_point,
          whatsappGroupLink: trip.whatsapp_group_link,
        });
        return true;
      } catch (emailError) {
        console.error(`Error sending email to ${user.email}:`, emailError);
        return false;
      }
    }));

    return NextResponse.json({
      success: true,
      message: `Reminders sent to ${results.filter(Boolean).length} of ${bookings.length} bookings`,
    });
  } catch (error: any) {
    console.error('Error sending reminders:', error);
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}

