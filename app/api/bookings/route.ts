import { createHash } from 'node:crypto';
import { inrAmount } from '@/lib/booking-money';
import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireAuth } from '@/lib/auth-helpers';
import { isValidTripDeparture } from '@/lib/recurrence';
import { validateAndPriceAddons, writeBookingAddons, passengerNameMap } from '@/lib/addons-server';
import { withErrorLog } from '@/lib/error-log';
import { checkCoupon } from '@/lib/coupons';
import { effectivePerPersonPrice } from '@/lib/early-bird';
import { isClosedForBooking, seatLimitOn } from '@/lib/trip-seats';
import { SEAT_STATUSES } from '@/lib/booking-admin-sync';
import { expireStaleOnlineBookings, ONLINE_CHECKOUT_TTL_MS } from '@/lib/booking-holds';
import { notifyBookingStatus } from '@/lib/booking-notify';

export const runtime = "nodejs";

async function handlePOST(request: NextRequest) {
  try {
    const auth = await requireAuth();
    if (auth instanceof NextResponse) return auth;

    const body = await request.json();
    const {
      trip_id,
      number_of_participants,
      total_price,
      final_amount,
      coupon_code,
      wallet_amount_used,
      primary_passenger_name,
      primary_passenger_email,
      primary_passenger_phone,
      primary_passenger_gender,
      primary_passenger_age,
      emergency_contact_name,
      emergency_contact_phone,
      aadhaar_id,
      passengers,
      payment_method,
      payment_mode,
      payment_status,
      booking_status,
      amount_paid,
      reference_id,
      departure_date,
      pickup_point,
      addon_selections,
      addons_total,
      manual_payment_method_id,
    } = body;

    if (!trip_id || !number_of_participants || number_of_participants < 1) {
      return NextResponse.json(
        { error: 'trip_id and number_of_participants (min 1) are required' },
        { status: 400 }
      );
    }

    if (total_price == null || final_amount == null) {
      return NextResponse.json(
        { error: 'total_price and final_amount are required' },
        { status: 400 }
      );
    }

    if (!primary_passenger_name || !primary_passenger_email || !primary_passenger_phone) {
      return NextResponse.json(
        { error: 'Primary passenger name, email and phone are required' },
        { status: 400 }
      );
    }

    if (!Array.isArray(passengers)) {
      return NextResponse.json(
        { error: 'passengers must be an array' },
        { status: 400 }
      );
    }

    const adminClient = createAdminClient();
    const requestKey = coupon_code ? request.headers.get('Idempotency-Key') : null;
    if (requestKey && !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(requestKey)) {
      return NextResponse.json({ error: 'Invalid checkout key' }, { status: 400 });
    }
    const requestHash = requestKey ? createHash('sha256').update(JSON.stringify(body)).digest('hex') : null;
    const replay = async () => {
      if (!requestKey) return null;
      const { data, error } = await adminClient.from('bookings').select('*')
        .eq('user_id', auth.user.id).eq('coupon_request_key', requestKey).maybeSingle();
      if (error) throw error;
      if (!data) return null;
      if (data.coupon_request_hash !== requestHash || ['cancelled', 'rejected'].includes(data.booking_status)) {
        return NextResponse.json({ error: 'Checkout changed. Please retry.' }, { status: 409 });
      }
      return NextResponse.json(data);
    };
    const prior = await replay();
    if (prior) return prior;

    const { data: trip, error: tripError } = await adminClient
      .from('trips')
      .select('id, max_participants, current_participants, is_active, status, booking_disabled, discounted_price, seat_lock_price, early_bird_price, early_bird_conditions, is_recurring, recurrence_day, recurrence_weeks_ahead, custom_dates, date_settings, duration_days, addons_enabled, start_date, postponed_to_date, booking_deadline_date')
      .eq('id', trip_id)
      .single();

    if (tripError || !trip) {
      return NextResponse.json({ error: 'Trip not found' }, { status: 404 });
    }

    // Also stops a form that was already open when the trip was paused or cancelled.
    if (isClosedForBooking(trip)) {
      return NextResponse.json(
        { error: 'This trip is not taking bookings right now.' },
        { status: 400 }
      );
    }

    const max = seatLimitOn(trip, departure_date && String(departure_date));
    const requested = Number(number_of_participants);

    if (!Number.isSafeInteger(requested) || requested < 1 || passengers.length !== requested) {
      return NextResponse.json(
        { error: 'Traveller details do not match the number of travellers. Please refresh and try again.' },
        { status: 400 }
      );
    }

    // Free seats held by checkouts that were abandoned (tab closed etc.).
    await expireStaleOnlineBookings(adminClient).catch((e) => console.error('expireStaleOnlineBookings:', e));

    // Seats held by bookings that haven't been confirmed yet: offline-payment
    // requests (manual/cash, waiting for admin) and online checkouts in progress.
    // Without this, many people could check out at once and all get confirmed
    // past the trip's limit.
    const inflightSeats = async (departure: string | null) => {
      let q = adminClient
        .from('bookings')
        .select('number_of_participants, payment_mode, created_at')
        .eq('trip_id', trip_id)
        .eq('booking_status', 'pending');
      if (departure) q = q.eq('departure_date', departure);
      const { data } = await q;
      const cutoff = Date.now() - ONLINE_CHECKOUT_TTL_MS;
      return (data || [])
        .filter((b: any) => b.payment_mode !== 'razorpay' || new Date(b.created_at).getTime() >= cutoff)
        .reduce((s: number, b: any) => s + (Number(b.number_of_participants) || 1), 0);
    };

    // ─── Recurring trips: validate the chosen departure + per-batch capacity ───
    let validatedDeparture: string | null = null;
    if (trip.is_recurring) {
      if (!departure_date) {
        return NextResponse.json(
          { error: 'Please choose a departure date for this trip.' },
          { status: 400 }
        );
      }
      // Valid departures = weekly rule (if any) + hand-picked custom dates.
      if (!isValidTripDeparture(String(departure_date), trip)) {
        return NextResponse.json(
          { error: 'That departure date is not available. Please pick one of the listed dates.' },
          { status: 400 }
        );
      }
      validatedDeparture = String(departure_date);

      // Capacity is PER BATCH: count participants already booked for this departure.
      if (max > 0) {
        const { data: batchBookings } = await adminClient
          .from('bookings')
          .select('number_of_participants')
          .eq('trip_id', trip_id)
          .eq('departure_date', validatedDeparture)
          .in('booking_status', SEAT_STATUSES);
        const batchCount = (batchBookings || []).reduce(
          (s: number, b: any) => s + (Number(b.number_of_participants) || 1), 0
        ) + await inflightSeats(validatedDeparture);
        if (batchCount + requested > max) {
          return NextResponse.json(
            { error: `Not enough seats for that date. Only ${Math.max(0, max - batchCount)} seat(s) left on ${validatedDeparture}.` },
            { status: 400 }
          );
        }
      }
    } else {
      // Fixed-date trip: global capacity as before
      const current = max > 0 ? (Number(trip.current_participants) || 0) + await inflightSeats(null) : 0;
      if (max > 0 && current + requested > max) {
        return NextResponse.json(
          { error: `Not enough seats. Only ${max - current} seat(s) left.` },
          { status: 400 }
        );
      }
    }

    // The day they leave, also for trips with one fixed date.
    const leavesOn: string | null = validatedDeparture || trip.postponed_to_date || trip.start_date || null;

    // ─── Server-side price validation (anti-tampering) ───
    // Never trust client-supplied amounts. Recompute the expected price and
    // verify the claimed discounts actually exist.
    // Early-bird price only while its conditions are actually met (same rule
    // the booking page uses) — it can't be claimed after it has ended.
    const perPerson = effectivePerPersonPrice(trip, validatedDeparture);
    const expectedBase = inrAmount(perPerson * requested);

    const claimedBaseTotal = Number(total_price);
    if (!Number.isFinite(claimedBaseTotal) || Math.abs(claimedBaseTotal - expectedBase) > 1) {
      return NextResponse.json(
        { error: 'Price mismatch. Please refresh the page and try again.' },
        { status: 400 }
      );
    }

    // Verify coupon with the SAME rules as the coupon box (user/trip restrictions,
    // usage limits, min amount, dates). The discount can't exceed what it grants.
    let verifiedCouponDiscount = 0;
    let verifiedCouponCode: string | null = null;
    if (coupon_code) {
      const check = await checkCoupon(adminClient, {
        code: String(coupon_code),
        amount: expectedBase,
        departure: validatedDeparture,
        tripId: trip_id,
        userId: auth.user.id,
      });
      if (!check.ok) {
        return (await replay()) ?? NextResponse.json({ error: check.error }, { status: check.status || 400 });
      }
      verifiedCouponDiscount = check.discountAmount!;
      verifiedCouponCode = check.coupon.code;
    }

    const baseAfterCoupon = inrAmount(Math.max(0, expectedBase - verifiedCouponDiscount));
    const payableBaseBeforeWallet = payment_method === 'seat_lock' && trip.seat_lock_price
      ? Math.min(Number(trip.seat_lock_price) * requested, baseAfterCoupon)
      : baseAfterCoupon;

    // Verify wallet: claimed usage can't exceed the real balance or the amount
    // being collected now. The wallet is debited below, right after the booking
    // row exists — the browser never debits it itself.
    let verifiedWalletUsed = 0;
    if (Number(wallet_amount_used) > 0) {
      const { data: profile } = await adminClient
        .from('profiles')
        .select('wallet_balance')
        .eq('id', auth.user.id)
        .single();
      const balance = Number(profile?.wallet_balance) || 0;
      if (Number(wallet_amount_used) > balance + 0.01) {
        return NextResponse.json(
          { error: 'Insufficient wallet balance. Please refresh the page and try again.' },
          { status: 400 }
        );
      }
      verifiedWalletUsed = inrAmount(Math.min(Number(wallet_amount_used), payableBaseBeforeWallet));
    }

    // Compare the actual amount due now in paise.
    const expectedFinal = inrAmount(Math.max(0, payableBaseBeforeWallet - verifiedWalletUsed));
    if (!Number.isFinite(Number(final_amount)) || inrAmount(Number(final_amount)) !== expectedFinal) {
      return NextResponse.json(
        { error: 'Amount mismatch. Please refresh the page and try again.' },
        { status: 400 }
      );
    }

    // ─── Add-ons: re-validate + re-price against the DB (anti-tamper) ───
    // Never trust the client's add-on prices/quantities; recompute authoritatively
    // and re-check capacity before the booking (and any payment order) is created.
    let addonsTotalServer = 0;
    let pricedAddons: Awaited<ReturnType<typeof validateAndPriceAddons>> | null = null;
    if (trip.addons_enabled) {
      pricedAddons = await validateAndPriceAddons(adminClient, {
        tripId: trip_id,
        tripDurationDays: Number(trip.duration_days) || 1,
        paxCount: requested,
        selections: addon_selections,
        departure: leavesOn,
      });
      if (pricedAddons.error) {
        return NextResponse.json({ error: pricedAddons.error }, { status: 400 });
      }
      addonsTotalServer = pricedAddons.addonsTotal;
      if (addons_total != null && Math.abs(Number(addons_total) - addonsTotalServer) > 1) {
        return NextResponse.json(
          { error: 'Your booking total has changed. Please review the updated amount before payment.' },
          { status: 400 }
        );
      }
    }

    let manualPaymentSnapshot: Record<string, unknown> | null = null;
    let verifiedManualMethodId: string | null = null;
    if (payment_mode === 'cash') {
      const { data: paySettings } = await adminClient
        .from('payment_settings')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(1)
        .single();
      if (paySettings && paySettings.allow_cash_payment === false) {
        return NextResponse.json(
          { error: 'Pay in Person is currently disabled. Please choose an online payment method.' },
          { status: 400 }
        );
      }
    }

    if (payment_mode === 'manual') {
      if (verifiedCouponCode && !String(reference_id || '').trim() && expectedFinal > 0) {
        return NextResponse.json({ error: 'Enter the payment reference.' }, { status: 400 });
      }
      const selectedId = String(manual_payment_method_id || '').trim();
      const methodQuery = adminClient
        .from('manual_payment_methods')
        .select('id, nickname, upi_id, payee_name, qr_image_url, instructions')
        .eq('is_enabled', true);
      const { data: manualMethod } = selectedId && selectedId !== 'legacy'
        ? await methodQuery.eq('id', selectedId).single()
        : await methodQuery.order('is_default', { ascending: false }).order('display_order', { ascending: true }).limit(1).single();

      if (!manualMethod) {
        return NextResponse.json({ error: 'Manual payment is not available. Please choose another payment option.' }, { status: 400 });
      }
      verifiedManualMethodId = manualMethod.id;
      manualPaymentSnapshot = {
        id: manualMethod.id,
        nickname: manualMethod.nickname,
        upi_id: manualMethod.upi_id,
        payee_name: manualMethod.payee_name,
        qr_image_url: manualMethod.qr_image_url,
        instructions: manualMethod.instructions,
        amount: expectedFinal + addonsTotalServer,
        reference_id: reference_id ? String(reference_id).slice(0, 100) : null,
        submitted_at: new Date().toISOString(),
      };
    }

    const bookingPayload = {
      trip_id,
      user_id: auth.user.id,
      number_of_participants: requested,
      total_price: expectedBase,
      final_amount: expectedFinal,
      coupon_code: verifiedCouponCode,
      coupon_request_key: requestKey,
      coupon_request_hash: requestHash,
      coupon_discount: verifiedCouponDiscount,
      wallet_amount_used: verifiedWalletUsed,
      primary_passenger_name: String(primary_passenger_name).trim(),
      primary_passenger_email: String(primary_passenger_email).trim(),
      primary_passenger_phone: String(primary_passenger_phone).replace(/\D/g, ''),
      primary_passenger_gender: primary_passenger_gender || null,
      primary_passenger_age: primary_passenger_age != null ? parseInt(primary_passenger_age, 10) : null,
      emergency_contact_name: emergency_contact_name || null,
      emergency_contact_phone: emergency_contact_phone ? String(emergency_contact_phone).replace(/\D/g, '') : null,
      aadhaar_id: aadhaar_id || null,
      passengers,
      payment_method: payment_method === 'seat_lock' ? 'seat_lock' : 'full',
      payment_mode: ['razorpay', 'manual', 'cash', 'wallet'].includes(payment_mode) ? payment_mode : 'cash',
      // Status fields are constrained: a new booking can only ever start in a
      // pending state. Confirmation happens via payment verification, webhooks,
      // or admin review — never from the client.
      payment_status: payment_status === 'cash_pending' ? 'cash_pending' : 'pending',
      booking_status: 'pending',
      amount_paid: 0,
      addons_total: addonsTotalServer,
      reference_id: reference_id ? String(reference_id).slice(0, 100) : null,
      payment_amount: expectedFinal + (payment_method === 'seat_lock' ? 0 : addonsTotalServer),
      manual_payment_method_id: verifiedManualMethodId,
      manual_payment_snapshot: manualPaymentSnapshot,
      departure_date: validatedDeparture,
      pickup_point: pickup_point ? String(pickup_point).slice(0, 200) : null,
    };

    const { data: booking, error: insertError } = await adminClient
      .from('bookings')
      .insert([bookingPayload])
      .select()
      .single();

    if (insertError) {
      if (insertError.code === '23505' && requestKey) {
        const existing = await replay();
        if (existing) return existing;
      }
      console.error('Booking insert error:', insertError);
      if (insertError.code === 'P0001') {
        return NextResponse.json({ error: insertError.message }, { status: 409 });
      }
      return NextResponse.json(
        { error: insertError.message || 'Failed to create booking' },
        { status: 500 }
      );
    }

    // Take the wallet money now, tied to this booking. If the debit fails
    // (balance changed since the check above), undo the booking.
    // Coupon bookings debit in the reservation transaction.
    if (!verifiedCouponCode && verifiedWalletUsed > 0) {
      const { data: debited, error: debitError } = await adminClient.rpc('debit_wallet', {
        p_user_id: auth.user.id,
        p_amount: verifiedWalletUsed,
        p_description: 'Booking payment',
        p_reference_type: 'booking_payment',
        p_reference_id: booking.id,
      });
      if (debitError || debited !== true) {
        await adminClient.from('bookings').delete().eq('id', booking.id);
        return NextResponse.json(
          { error: 'Insufficient wallet balance. Please refresh the page and try again.' },
          { status: 400 }
        );
      }
    }

    // Manual (UPI/QR) payments: record the user's submitted reference for admin review.
    if (!verifiedCouponCode && payment_mode === 'manual' && reference_id && booking?.id) {
      const { error: txError } = await adminClient.from('payment_transactions').insert([{
        booking_id: booking.id,
        user_id: auth.user.id,
        transaction_id: String(reference_id).slice(0, 100),
        amount: bookingPayload.payment_amount,
        payment_type: bookingPayload.payment_method === 'seat_lock' ? 'seat_lock' : 'full',
        payment_status: 'pending',
        payment_mode: 'manual',
        manual_payment_method_id: verifiedManualMethodId,
        manual_payment_snapshot: manualPaymentSnapshot,
      }]);
      if (txError) console.error('Manual payment transaction insert error:', txError);
    }

    // Snapshot the add-ons onto the booking (immutable name/price at booking time).
    if (pricedAddons && booking?.id) {
      try {
        await writeBookingAddons(
          adminClient,
          booking.id,
          pricedAddons,
          { paxCount: requested, tripDurationDays: Number(trip.duration_days) || 1 },
          passengerNameMap(passengers),
        );
      } catch (e) {
        console.error('booking_addons write error:', e);
      }
    }

    // Coupon reservation is part of the booking INSERT transaction.

    // Offline payments (UPI reference / pay in person) wait for an admin, so tell
    // the customer we got it and alert admins. Online (Razorpay) bookings are
    // notified once the payment is confirmed.
    if (payment_mode === 'manual' || payment_mode === 'cash') {
      await notifyBookingStatus(request.nextUrl.origin, booking.id, 'pending');
    }

    return NextResponse.json(booking);
  } catch (error: any) {
    console.error('Error in POST /api/bookings:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to create booking' },
      { status: 500 }
    );
  }
}

export const POST = withErrorLog('booking', 'Create booking', handlePOST);
