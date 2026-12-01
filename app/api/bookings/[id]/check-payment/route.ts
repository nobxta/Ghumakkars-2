import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireAuth, requireAdmin } from '@/lib/auth-helpers';
import { reconcileRazorpayBooking } from '@/lib/razorpay-confirm';
import { withErrorLog } from '@/lib/error-log';

export const runtime = 'nodejs';

// POST /api/bookings/:id/check-payment
// Asks Razorpay whether this online booking was paid and confirms it if so.
// Called by the booking pages while a Razorpay booking still shows as not
// paid, so a payment the browser never reported (UPI app switch reloaded the
// tab, window closed after paying, webhook missed) is picked up within seconds.
async function handlePOST(request: NextRequest, { params }: { params: { id: string } }) {
  const bookingId = params.id;
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;

  const admin = createAdminClient();
  const { data: b } = await admin.from('bookings').select('user_id').eq('id', bookingId).single();
  if (!b) return NextResponse.json({ error: 'Booking not found' }, { status: 404 });
  if (b.user_id !== auth.user.id) {
    const adminAuth = await requireAdmin();
    if (adminAuth instanceof NextResponse) {
      return NextResponse.json({ error: 'Not your booking' }, { status: 403 });
    }
  }

  const state = await reconcileRazorpayBooking(admin, bookingId, request.nextUrl.origin);
  return NextResponse.json({ state });
}

export const POST = withErrorLog('payment', 'Check booking payment with Razorpay', handlePOST);
