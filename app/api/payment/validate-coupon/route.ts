import { createAdminClient } from '@/lib/supabase/admin';
import { inrAmount } from '@/lib/booking-money';
import { effectivePerPersonPrice } from '@/lib/early-bird';
import { isValidTripDeparture } from '@/lib/recurrence';
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { checkCoupon } from '@/lib/coupons';
import { withErrorLog } from '@/lib/error-log';

export const runtime = "nodejs";

async function handlePOST(request: NextRequest) {
  try {
    const { code, amount, tripId, departureDate, passengerCount } = await request.json();

    if (!code || !amount) {
      return NextResponse.json(
        { error: 'Coupon code and amount are required' },
        { status: 400 }
      );
    }

    const supabase = await createClient();

    // Always check against the signed-in user — never a userId from the body,
    // which would let someone test coupons restricted to another account.
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json(
        { error: 'User must be authenticated' },
        { status: 401 }
      );
    }

    const admin = createAdminClient();
    const { data: trip, error } = await admin.from('trips')
      .select('discounted_price,early_bird_price,early_bird_conditions,current_participants,is_recurring,recurrence_day,recurrence_weeks_ahead,custom_dates,date_settings')
      .eq('id', tripId).single();
    if (error || !trip || (trip.is_recurring && (!departureDate || !isValidTripDeparture(departureDate, trip)))) {
      return NextResponse.json({ error: 'Please check the trip and departure date.' }, { status: 400 });
    }
    const unit = effectivePerPersonPrice(trip, departureDate);
    const count = passengerCount ?? Math.round(Number(amount) / unit);
    const base = inrAmount(unit * count);
    if (!Number.isSafeInteger(count) || count < 1 || base !== inrAmount(Number(amount))) {
      return NextResponse.json({ error: 'Please refresh the booking amount.' }, { status: 400 });
    }
    const result = await checkCoupon(admin, { code, amount: base, tripId, userId: user.id, departure: departureDate });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    const { coupon } = result;
    const discountAmount = result.discountAmount || 0;
    return NextResponse.json({
      valid: true,
      coupon: {
        code: coupon.code,
        discount_type: coupon.discount_type,
        discount_value: coupon.discount_value,
        description: coupon.description,
      },
      discount_amount: discountAmount,
      final_amount: inrAmount(base - discountAmount),
    });
  } catch (error: any) {
    console.error('Error validating coupon:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to validate coupon' },
      { status: 500 }
    );
  }
}

export const POST = withErrorLog('payment', 'Validate coupon', handlePOST, { log4xx: false });
