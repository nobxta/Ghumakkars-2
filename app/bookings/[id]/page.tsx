'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient, getSessionUser } from '@/lib/supabase/client';
import {
  ArrowLeft, MapPin, Clock, Users, User, Mail, Phone, Heart,
  CreditCard, IndianRupee, Lock, CheckCircle,
  AlertCircle, XCircle, Calendar, Save, Tag,
  MessageCircle, Download, Sparkles, ChevronRight, ChevronDown, Check, Printer
} from 'lucide-react';
import { IMG } from '@/lib/image';
import { resolveDueDate } from '@/lib/payment-due';
import { toDateString } from '@/lib/recurrence';
import { lastTripDay } from '@/lib/trip-dates';
import { derivePaymentStatus, moneyOf, payableNowOf, isPendingCashBooking, seatLockBaseOf } from '@/lib/booking-money';
import { customerBookingStatus, paymentStatusLabel, paymentStatusChip } from '@/lib/booking-status-labels';
import UpiPayButton from '@/components/UpiPayButton';
import AddonsSummary from '@/components/booking/AddonsSummary';
import { calcLabelFromRow } from '@/lib/addons';
import { upiNote } from '@/lib/upi';
import { BookingDetailSkeleton } from '@/components/ui/Skeleton';

interface Trip {
  id: string;
  title: string;
  destination: string;
  start_date?: string;
  end_date?: string;
  duration_days?: number;
  duration_text?: string;
  is_recurring?: boolean;
  discounted_price?: number;
  seat_lock_price?: number;
  payment_due_days_before?: number | null;
  included_features?: string[];
  excluded_features?: string[];
  image_url?: string;
  cover_image_url?: string;
  gallery_images?: string[];
  highlights?: string[];
}

interface Booking {
  id: string;
  booking_status: string;
  payment_status?: string;
  payment_method?: string;
  transaction_id?: string;
  reference_id?: string;
  payment_amount?: number;
  total_price?: number;
  final_amount?: number;
  coupon_code?: string;
  coupon_discount?: number;
  wallet_amount_used?: number;
  payment_mode?: string;
  number_of_participants: number;
  primary_passenger_name?: string;
  primary_passenger_email?: string;
  primary_passenger_phone?: string;
  primary_passenger_gender?: string;
  primary_passenger_age?: number;
  emergency_contact_name?: string;
  emergency_contact_phone?: string;
  aadhaar_id?: string;
  passengers?: any[];
  created_at: string;
  rejection_reason?: string;
  departure_date?: string;
  trips?: Trip;
}

/** A seat-lock booking can still have a balance to pay. Also once the trip is over. */
const OWES_BALANCE = ['seat_locked', 'on_trip', 'completed'];

export default function BookingDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const supabase = createClient();
  
  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [paymentSettings, setPaymentSettings] = useState<{
    paymentMode?: 'manual' | 'razorpay' | 'both';
    manualMethods?: Array<{ id: string; upi_id?: string | null; qr_image_url?: string | null }>;
    dueDaysBefore?: number;
  }>({});
  const [payingOnline, setPayingOnline] = useState(false);
  const [showUpiInstead, setShowUpiInstead] = useState(false);
  const [showPaymentSection, setShowPaymentSection] = useState(false);
  const [transactionId, setTransactionId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [groupLink, setGroupLink] = useState<string | null>(null);
  const [accountAvatar, setAccountAvatar] = useState<string | null>(null);
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; title: string; message?: string } | null>(null);

  useEffect(() => {
    checkUser();
    fetchBooking();
    fetchPaymentSettings();
  }, [params.id]);

  // Auto-dismiss the toast.
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  const checkUser = async () => {
    const { data: { user: currentUser } } = await getSessionUser(supabase);
    if (!currentUser) {
      router.push(`/auth/signin?redirect=/bookings/${params.id}`);
      return;
    }
    setUser(currentUser);
    // Account photo for the traveller card (falls back to a default person icon).
    const { data: prof } = await supabase.from('profiles').select('avatar_url').eq('id', currentUser.id).maybeSingle();
    setAccountAvatar((prof as any)?.avatar_url || (currentUser.user_metadata as any)?.avatar_url || null);
  };

  const fetchBooking = async (skipPaymentCheck = false) => {
    try {
      // Explicit column list — NEVER select internal_notes / referral_* so admin-only
      // data is not exposed to the customer, even in the raw network response.
      const { data, error } = await supabase
        .from('bookings')
        .select(`
          id, user_id, booking_status, payment_status, payment_method, payment_mode,
          transaction_id, reference_id, payment_amount, amount_paid, total_price, final_amount,
          coupon_code, coupon_discount, wallet_amount_used, waived_amount, number_of_participants,
          primary_passenger_name, primary_passenger_email, primary_passenger_phone,
          primary_passenger_gender, primary_passenger_age, emergency_contact_name,
          emergency_contact_phone, aadhaar_id, passengers, created_at, rejection_reason,
          departure_date, pickup_point, is_offline_booking, addons_total,
          trips (
            id,
            title,
            destination,
            start_date,
            end_date,
            duration_days,
            duration_text,
            is_recurring,
            discounted_price,
            seat_lock_price,
            payment_due_days_before,
            included_features,
            excluded_features,
            image_url,
            cover_image_url,
            gallery_images,
            highlights
          ),
          payment_transactions ( id, amount, amount_refunded, payment_status, payment_mode, payment_type, created_at ),
          booking_addons ( id, name, description, icon_key, category, pricing_method, unit_price, selected_passenger_ids, selected_passenger_names, quantity, room_count, chargeable_units, addon_total, is_refundable, status, payment_status )
        `)
        .eq('id', params.id)
        .single();

      if (error) throw error;
      
      // Verify user owns this booking
      const { data: { user: currentUser } } = await getSessionUser(supabase);
      if (data.user_id !== currentUser?.id) {
        setError('Unauthorized access');
        return;
      }

      setBooking(data as unknown as Booking);

      // The server only gives the group link once the seat is locked or confirmed.
      fetch(`/api/bookings/${params.id}/trip-info`)
        .then((r) => (r.ok ? r.json() : null))
        .then((r) => setGroupLink(r?.link || null))
        .catch(() => {});

      // Online booking still showing unpaid → ask the server to check with
      // Razorpay once (catches payments the browser never reported).
      const d: any = data;
      if (!skipPaymentCheck && d.payment_mode === 'razorpay' && !d.reference_id && (d.booking_status === 'pending' || (d.booking_status === 'cancelled' && d.payment_status === 'failed'))) {
        fetch(`/api/bookings/${params.id}/check-payment`, { method: 'POST' })
          .then((r) => r.json())
          .then((r) => {
            if (r?.state === 'paid') fetchBooking(true);
          })
          .catch(() => {});
      }
      // Seat-locked → the balance may have been paid on Razorpay without the
      // browser telling us (UPI app switch, tab closed). Ask once.
      if (!skipPaymentCheck && OWES_BALANCE.includes(d.booking_status) && d.payment_method === 'seat_lock' && moneyOf(d, d.trips).remaining > 0) {
        checkBalancePayment().then((paid) => { if (paid) fetchBooking(true); });
      }
    } catch (error: any) {
      console.error('Error fetching booking:', error);
      setError(error.message || 'Failed to load booking details');
    } finally {
      setLoading(false);
    }
  };

  const fetchPaymentSettings = async () => {
    try {
      const response = await fetch('/api/payment/settings');
      if (response.ok) {
        const data = await response.json();
        setPaymentSettings(data);
      }
    } catch (error) {
      console.error('Error fetching payment settings:', error);
    }
  };

  const calculateRemainingAmount = () => {
    if (!booking?.trips || booking.payment_method !== 'seat_lock') return 0;
    return Math.round(moneyOf(booking as any, booking.trips as any).remaining);
  };

  const balanceApi = (body: Record<string, unknown>) =>
    fetch(`/api/bookings/${params.id}/balance-payment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).then(async (r) => ({ ok: r.ok, data: await r.json().catch(() => ({})) }));

  const checkBalancePayment = async () => {
    try {
      const { data } = await balanceApi({ action: 'check' });
      return data?.state === 'paid';
    } catch {
      return false;
    }
  };

  const loadRazorpayScript = () =>
    new Promise<void>((resolve, reject) => {
      if ((window as any).Razorpay) return resolve();
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Could not load the payment window. Check your internet and try again.'));
      document.body.appendChild(script);
    });

  const balancePaid = async () => {
    await fetchBooking(true);
    setToast({ type: 'success', title: 'Payment received', message: 'Your balance is paid. A confirmation is on its way.' });
  };

  // Balance through Razorpay: the server sets the amount; the payment lands in
  // the Razorpay account, never a personal UPI.
  const handlePayOnline = async () => {
    setPayingOnline(true);
    setError('');
    try {
      const { ok, data: order } = await balanceApi({ action: 'order' });
      if (!ok) throw new Error(order.error || 'Could not start the payment');
      await loadRazorpayScript();
      let completed = false;
      const rzp = new (window as any).Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: 'Ghumakkars',
        description: order.description,
        order_id: order.orderId,
        prefill: order.prefill,
        theme: { color: '#7c3aed' },
        handler: async (response: any) => {
          completed = true;
          const { ok: verified } = await balanceApi({ action: 'verify', ...response }).catch(() => ({ ok: false }));
          setPayingOnline(false);
          if (verified) return balancePaid();
          // Razorpay took the money; the server check will record it.
          setToast({ type: 'info', title: 'Payment received', message: 'We are confirming it now, this can take a minute.' });
          setTimeout(async () => { if (await checkBalancePayment()) balancePaid(); else fetchBooking(true); }, 5000);
        },
        modal: {
          ondismiss: async () => {
            setPayingOnline(false);
            if (completed) return;
            // The payment may have gone through in the UPI app.
            if (await checkBalancePayment()) return balancePaid();
            setToast({ type: 'error', title: 'Payment not completed', message: 'If money was deducted, it will show on your booking within a few minutes.' });
          },
        },
      });
      rzp.on('payment.failed', (r: any) => {
        setError(r?.error?.description || 'Payment failed. Please try again.');
      });
      rzp.open();
    } catch (e: any) {
      setPayingOnline(false);
      setError(e.message || 'Could not start the payment');
    }
  };

  const handlePayRemaining = async () => {
    if (!transactionId.trim()) {
      setError('Enter the UPI transaction ID (UTR) from your payment receipt');
      return;
    }

    if (!booking) {
      setError('Booking not found');
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      // Use API route to submit remaining payment (handles RLS)
      const response = await fetch('/api/bookings/submit-remaining-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingId: booking.id,
          transactionId: transactionId.trim(),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to submit remaining payment');
      }

      // Refresh booking data
      await fetchBooking();

      // Show success toast (seat is locked; full payment now awaiting confirmation)
      setToast({
        type: 'success',
        title: 'Payment submitted',
        message: "We'll check it, usually within a few hours, and email you once it's confirmed.",
      });

      // Reset form
      setShowPaymentSection(false);
      setTransactionId('');

      // Refresh the page to show updated status
      router.refresh();
    } catch (error: any) {
      console.error('Error submitting remaining payment:', error);
      setError(error.message || 'Failed to submit payment. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <BookingDetailSkeleton />;
  }

  if (error && !booking) {
    const notYours = error === 'Unauthorized access' || /0 rows|single JSON/i.test(error);
    return (
      <div className="min-h-screen pt-16 pb-20 flex items-center justify-center bg-gray-50 px-4">
        <div className="text-center max-w-md bg-white border border-gray-200/80 rounded-2xl shadow-sm p-8 shadow-sm">
          <div className="w-14 h-14 rounded-full bg-red-50 flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="h-7 w-7 text-red-500" />
          </div>
          <h2 className="text-xl font-bold text-gray-900 mb-2">
            {notYours ? 'Booking not found' : 'Could not load this booking'}
          </h2>
          <p className="text-sm text-gray-600 mb-6 leading-relaxed">
            {notYours
              ? 'This booking is not linked to the account you are signed in with. Please sign in with the account you booked from.'
              : 'Please check your connection and try again.'}
          </p>
          <div className="flex flex-col sm:flex-row gap-2 justify-center">
            <Link href="/bookings" className="inline-flex items-center justify-center gap-2 bg-purple-700 text-white px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-purple-800 transition-colors">
              <ArrowLeft className="h-4 w-4" /> My bookings
            </Link>
            {!notYours && (
              <button onClick={() => window.location.reload()} className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl text-sm font-semibold bg-gray-100 text-gray-800 hover:bg-gray-200">
                Try again
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!booking) {
    return null;
  }

  const remainingAmount = calculateRemainingAmount();
  // Is a payment already submitted and waiting for verification?
  const hasPendingTxn = Array.isArray((booking as any).payment_transactions)
    && (booking as any).payment_transactions.some((t: any) => t.payment_status === 'pending');
  // Only invite a remaining payment once the seat lock is APPROVED (status
  // seat_locked) and nothing is currently pending verification — otherwise a
  // customer who just paid the deposit would be wrongly asked to pay again.
  const showRemainingPayment = OWES_BALANCE.includes(booking.booking_status)
    && booking.payment_method === 'seat_lock'
    && remainingAmount > 0
    && !hasPendingTxn;
  // Razorpay mode → the balance goes through Razorpay, never a personal UPI.
  const onlineBalance = paymentSettings.paymentMode === 'razorpay' || paymentSettings.paymentMode === 'both';
  // The UPI / QR set to receive payments in admin Settings (manual / both mode only).
  const receivingUpi = paymentSettings.paymentMode !== 'razorpay' ? paymentSettings.manualMethods?.[0] : undefined;

  // ─────────── derived display values ───────────
  const trip = booking.trips;
  // Customer-facing status: a "referred" booking reads as a normal Confirmed booking;
  // partner/commission/internal data is never sent to or shown to the customer.
  const status = customerBookingStatus(booking.booking_status);
  const isClosed = status === 'cancelled' || status === 'rejected';
  const isActiveBooking = ['confirmed', 'seat_locked', 'on_trip', 'completed'].includes(status);
  const shortId = booking.id.slice(0, 8).toUpperCase();
  const coverImage = trip?.cover_image_url || trip?.image_url || (trip?.gallery_images?.[0]) || '';

  // Date-only values ("2026-12-10") are read as LOCAL dates. `new Date('2026-12-10')`
  // is UTC midnight, which shows the previous day for anyone west of UTC.
  const parseDay = (v?: string | null): Date | null => {
    if (!v) return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
  };
  const fmtDate = (d?: string | Date | null) => {
    const x = d instanceof Date ? d : parseDay(d);
    return x ? x.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
  };
  const fmtDateShort = (d?: string | null) => {
    const x = parseDay(d);
    return x ? x.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '—';
  };
  const fmtDateShortD = (d?: Date | null) => d ? d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '—';
  const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

  // For recurring trips, the real travel dates come from the booking's chosen
  // departure_date + the trip's duration, not the (null) trip start/end.
  const computeEnd = (start: string, days?: number) => {
    const [y, m, d] = start.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + Math.max(0, (days || 1) - 1));
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  };
  const effectiveStart: string | undefined = (trip?.is_recurring && (booking as any).departure_date)
    ? (booking as any).departure_date
    : trip?.start_date;
  const effectiveEnd: string | undefined = (trip?.is_recurring && (booking as any).departure_date)
    ? computeEnd((booking as any).departure_date, trip?.duration_days)
    : trip?.end_date;

  // ── Trip phase (date-only, so "today" is correct regardless of time) ──
  const dayMs = 86400000;
  const todayMid = (() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; })();
  const startMid = parseDay(effectiveStart);
  const endMid = parseDay(effectiveEnd) || startMid;
  const daysToStart = startMid ? Math.round((startMid.getTime() - todayMid.getTime()) / dayMs) : null;
  const totalDays = (startMid && endMid) ? Math.round((endMid.getTime() - startMid.getTime()) / dayMs) + 1 : (trip?.duration_days || 1);
  const dayOfTrip = startMid ? Math.round((todayMid.getTime() - startMid.getTime()) / dayMs) + 1 : 0;

  type TripPhase = 'upcoming' | 'today' | 'ongoing' | 'lastday' | 'ended' | 'unknown';
  const tripPhase: TripPhase = (() => {
    if (status === 'completed') return 'ended';
    if (!startMid) return 'unknown';
    // The same last day the server uses to finish a trip.
    const home = trip && lastTripDay(trip, booking.departure_date);
    if (home && toDateString(todayMid) > home) return 'ended';
    if (todayMid.getTime() < startMid.getTime()) return 'upcoming';
    if (endMid && todayMid.getTime() === endMid.getTime()) return 'lastday';
    if (todayMid.getTime() === startMid.getTime()) return 'today';
    return 'ongoing';
  })();

  // Trip-phase wording only makes sense for a live booking — a cancelled booking
  // whose dates have passed must never read "Completed".
  const isUpcoming = tripPhase === 'upcoming';
  const isStartingSoon = isActiveBooking && isUpcoming && (daysToStart != null && daysToStart <= 7);
  const isPast = isActiveBooking && tripPhase === 'ended';
  const isLive = isActiveBooking && (tripPhase === 'today' || tripPhase === 'ongoing' || tripPhase === 'lastday');

  const phaseBadge: { kicker: string; big: string } | null = (() => {
    if (!isActiveBooking) return null;
    const dayN = Math.min(Math.max(dayOfTrip, 1), totalDays);
    switch (tripPhase) {
      case 'upcoming':
        if (daysToStart === 1) return { kicker: 'Trip starts', big: 'Tomorrow' };
        return { kicker: isStartingSoon ? 'Starting soon' : 'Trip starts in', big: `${daysToStart} days` };
      case 'today':
        return { kicker: 'On trip', big: `Day 1 of ${totalDays}` };
      case 'ongoing':
        return { kicker: 'On trip', big: `Day ${dayN} of ${totalDays}` };
      case 'lastday':
        return { kicker: 'On trip', big: 'Final day' };
      case 'ended':
        return { kicker: 'Trip', big: 'Completed' };
      default:
        return null;
    }
  })();

  const primaryEmail = String(booking.primary_passenger_email || '').trim().toLowerCase();
  const primaryIsAccount = !primaryEmail || primaryEmail === String(user?.email || '').trim().toLowerCase();

  // One short line for the photo badge: "In 12 days", "Starts tomorrow", "Day 3 of 7"…
  const photoBadge: string | null = !phaseBadge || tripPhase === 'ended' ? null
    : tripPhase === 'upcoming' ? (daysToStart === 1 ? 'Starts tomorrow' : `In ${phaseBadge.big}`)
    : phaseBadge.big;

  // Filter primary out of the passengers array — many old bookings stored
  // the primary as the first passenger entry too, causing the duplicate.
  const primaryName = (booking.primary_passenger_name || '').trim().toLowerCase();
  const additionalPassengers: any[] = Array.isArray(booking.passengers)
    ? booking.passengers.filter((p: any) => {
        if (!p) return false;
        if (p.is_primary === true) return false;
        const pName = String(p.name || '').trim().toLowerCase();
        // Dedup by NAME only — family members often share one phone number
        return !(pName && primaryName && pName === primaryName);
      })
    : [];

  const pax = Number(booking.number_of_participants) || 1;
  const couponDiscount = parseFloat(String(booking.coupon_discount || 0)) || 0;
  const walletUsed = parseFloat(String(booking.wallet_amount_used || 0)) || 0;
  // "Trip price" = total before coupon/wallet, at the price that applied when
  // they booked (changing the trip's price later doesn't change it).
  const isSeatLockBooking = booking.payment_method === 'seat_lock' || ['seat_locked', 'remaining_submitted'].includes(status);
  const grossFull = (trip?.discounted_price || 0) * pax;
  const totalAmount = isSeatLockBooking
    ? seatLockBaseOf(booking as any, trip as any)
    : (parseFloat(String(booking.total_price || 0)) || grossFull);
  // Net amount actually owed after coupon + wallet, minus any written-off (waived)
  // balance, PLUS any Trip Add-ons (which roll into the balance for seat-lock).
  const waivedAmount = parseFloat(String((booking as any).waived_amount || 0)) || 0;
  const addonsTotal = parseFloat(String((booking as any).addons_total || 0)) || 0;
  const finalAmount = Math.max(0, totalAmount - couponDiscount - walletUsed - waivedAmount) + addonsTotal;
  // Money actually received = verified transactions (source of truth), else amount_paid.
  const txns: any[] = Array.isArray((booking as any).payment_transactions) ? (booking as any).payment_transactions : [];
  const verifiedPaid = txns.filter((t) => t.payment_status === 'verified').reduce((s, t) => s + parseFloat(String(t.amount || 0)), 0);
  const paidAmount = verifiedPaid || parseFloat(String((booking as any).amount_paid || 0));
  // Amount the customer has submitted that we haven't verified yet.
  const submittedPending = txns.filter((t) => t.payment_status === 'pending').reduce((s, t) => s + parseFloat(String(t.amount || 0)), 0);
  // Payment Status is derived from money and is INDEPENDENT of booking status — a
  // confirmed booking can still be Partial with a balance to collect offline.
  const refundedTotal = txns.reduce((s, t) => s + parseFloat(String(t.amount_refunded || 0)), 0);
  const custPaymentStatus = derivePaymentStatus(paidAmount, finalAmount, refundedTotal > 0);
  const offlineRemaining = Math.max(0, finalAmount - paidAmount);
  const pendingCash = isPendingCashBooking(booking as any);
  const dueNow = pendingCash ? payableNowOf(booking as any, trip as any) : 0;
  const remainingAfterDueNow = Math.max(0, offlineRemaining - dueNow);

  // One due date for the whole page (same rule as emails: per-trip → global → 5 days).
  const payBefore = resolveDueDate(startMid, trip?.payment_due_days_before, paymentSettings.dueDaysBefore, booking.created_at);
  const fmtPay = payBefore ? fmtDate(payBefore) : null;

  const maskAadhaar = (a?: string) => {
    if (!a) return '—';
    const s = String(a).replace(/\s/g, '');
    if (s.length < 4) return s;
    return 'XXXX XXXX ' + s.slice(-4);
  };

  const statusTheme = (() => {
    switch (isPast && booking.booking_status !== 'remaining_submitted' ? 'completed' : status) {
      case 'confirmed':   return { chip: 'bg-green-50 text-green-800 ring-green-200', label: 'Confirmed', icon: <CheckCircle className="h-3.5 w-3.5" /> };
      case 'on_trip':     return { chip: 'bg-blue-50 text-blue-800 ring-blue-200', label: 'On trip', icon: <MapPin className="h-3.5 w-3.5" /> };
      case 'completed':   return { chip: 'bg-purple-50 text-purple-800 ring-purple-200', label: 'Completed', icon: <CheckCircle className="h-3.5 w-3.5" /> };
      case 'seat_locked': return booking.booking_status === 'remaining_submitted'
        ? { chip: 'bg-blue-50 text-blue-800 ring-blue-200', label: 'Verifying payment', icon: <Clock className="h-3.5 w-3.5" /> }
        : { chip: 'bg-amber-50 text-amber-800 ring-amber-200', label: 'Seat reserved', icon: <Lock className="h-3.5 w-3.5" /> };
      case 'pending':     return { chip: 'bg-yellow-50 text-yellow-800 ring-yellow-200', label: 'Under review', icon: <Clock className="h-3.5 w-3.5" /> };
      case 'cancelled':
      case 'rejected':    return { chip: 'bg-red-50 text-red-800 ring-red-200', label: status === 'rejected' ? 'Rejected' : 'Cancelled', icon: <XCircle className="h-3.5 w-3.5" /> };
      default:            return { chip: 'bg-gray-50 text-gray-700 ring-gray-200', label: 'Pending', icon: <Clock className="h-3.5 w-3.5" /> };
    }
  })();

  // Trip status card: one plain-language headline + 4 milestones (no jargon like "booking progress").
  const seatConfirmed = isPast || ['confirmed', 'on_trip', 'completed'].includes(status);
  const verifying = status === 'pending' || booking.booking_status === 'remaining_submitted' || hasPendingTxn;
  const journey: { tone: 'green' | 'blue' | 'amber' | 'purple'; title: string; sub: string } = (() => {
    if (isPast) return { tone: 'purple', title: 'Hope you had a great trip', sub: `Back home on ${fmtDateShortD(endMid)}` };
    if (isLive) return { tone: 'blue', title: 'Enjoy your trip!', sub: photoBadge || "You're on the trip now" };
    if (pendingCash) return { tone: 'amber', title: 'Pay in cash to confirm', sub: 'Your seat is confirmed once we receive the payment' };
    if (verifying) return { tone: 'blue', title: "We're verifying your payment", sub: "We'll email you as soon as it's confirmed" };
    if (status === 'seat_locked') return { tone: 'amber', title: 'Your seat is reserved', sub: payBefore ? `Pay the balance by ${fmtDateShortD(payBefore)} to confirm it` : 'Pay the balance before the trip to confirm it' };
    return {
      tone: 'green',
      title: "You're all set",
      sub: daysToStart === 1 ? 'Your trip starts tomorrow' : daysToStart != null && daysToStart > 1 ? `Your trip starts in ${daysToStart} days` : 'Your seat is confirmed',
    };
  })();
  const milestones = [
    { key: 'booked', label: 'Booked', date: fmtDateShort(booking.created_at), done: true, current: false },
    { key: 'confirmed', label: seatConfirmed ? 'Confirmed' : status === 'seat_locked' && !verifying ? 'Reserved' : 'Confirming', date: null as string | null, done: seatConfirmed, current: !seatConfirmed },
    { key: 'start', label: 'Trip starts', date: startMid ? fmtDateShortD(startMid) : null, done: isLive || isPast, current: seatConfirmed && !isLive && !isPast },
    { key: 'end', label: 'Back home', date: endMid ? fmtDateShortD(endMid) : null, done: isPast, current: isLive },
  ];
  const toneCls = {
    green: { bar: 'bg-green-500', soft: 'bg-green-200', text: 'text-green-700', dot: 'bg-green-500' },
    blue: { bar: 'bg-blue-500', soft: 'bg-blue-200', text: 'text-blue-700', dot: 'bg-blue-500' },
    amber: { bar: 'bg-amber-500', soft: 'bg-amber-200', text: 'text-amber-700', dot: 'bg-amber-500' },
    purple: { bar: 'bg-purple-600', soft: 'bg-purple-200', text: 'text-purple-700', dot: 'bg-purple-600' },
  }[journey.tone];

  const supportWhatsapp = 'https://wa.me/918218020972';
  const supportPhone = 'tel:+918218020972';

  const copyBookingId = async () => {
    try {
      await navigator.clipboard?.writeText(booking.id);
      setToast({ type: 'success', title: 'Booking ID copied' });
    } catch {
      setToast({ type: 'info', title: `Booking ID: #${shortId}` });
    }
  };

  /** Download the official ticket PDF — the exact same file sent on WhatsApp. */
  const handleDownloadTicket = async () => {
    try {
      const res = await fetch(`/api/bookings/${booking.id}/ticket`, { cache: 'no-store' });
      if (!res.ok) throw new Error('failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Ghumakkars-Ticket-${shortId}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setToast({ type: 'error', title: 'Could not download ticket', message: 'Please try again in a moment.' });
    }
  };

  /** Print the official ticket PDF (same file as Download / WhatsApp). */
  const handlePrintTicket = async () => {
    try {
      const res = await fetch(`/api/bookings/${booking.id}/ticket`, { cache: 'no-store' });
      if (!res.ok) throw new Error('failed');
      const url = URL.createObjectURL(await res.blob());
      // Print through the browser's PDF viewer; phones without one just open it.
      if ((navigator as any).pdfViewerEnabled === false) { window.open(url, '_blank', 'noopener'); return; }
      const frame = document.createElement('iframe');
      frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
      frame.src = url;
      frame.onload = () => {
        try { frame.contentWindow?.focus(); frame.contentWindow?.print(); }
        catch { window.open(url, '_blank', 'noopener'); }
        setTimeout(() => { frame.remove(); URL.revokeObjectURL(url); }, 60_000);
      };
      document.body.appendChild(frame);
    } catch {
      setToast({ type: 'error', title: 'Could not print ticket', message: 'Please try again in a moment.' });
    }
  };

  // ── Payment card config: driven by the MONEY, not just the booking status ──
  const refundState = paidAmount <= 0 ? 'none' : refundedTotal >= paidAmount - 1 ? 'full' : refundedTotal > 0 ? 'part' : 'pending';
  const payCfg = (() => {
    if (status === 'rejected') return { kind: 'rejected', icon: <XCircle className="h-5 w-5" />, title: 'Booking not confirmed', sub: "We couldn't verify your payment", tile: 'bg-red-50 text-red-600' };
    if (status === 'cancelled') return { kind: 'cancelled', icon: <XCircle className="h-5 w-5" />, title: 'Booking cancelled', sub: { none: 'No payment was made', full: 'Fully refunded', part: 'Partly refunded', pending: 'Refund in progress' }[refundState], tile: 'bg-gray-100 text-gray-600' };
    if (pendingCash) return { kind: 'cash', icon: <IndianRupee className="h-5 w-5" />, title: 'Pay in cash', sub: 'Your seat is confirmed once we receive it', tile: 'bg-amber-50 text-amber-600' };
    if (booking.booking_status === 'remaining_submitted' || status === 'pending' || hasPendingTxn) return { kind: 'pending', icon: <Clock className="h-5 w-5" />, title: 'Payment being verified', sub: "We'll email you as soon as it's confirmed", tile: 'bg-blue-50 text-blue-600' };
    if (showRemainingPayment && isPast) return { kind: 'seat_locked', icon: <IndianRupee className="h-5 w-5" />, title: 'Amount still to pay', sub: 'Your trip is over. Please clear the balance.', tile: 'bg-amber-50 text-amber-600' };
    if (showRemainingPayment) return { kind: 'seat_locked', icon: <Lock className="h-5 w-5" />, title: 'Seat reserved', sub: 'Pay the balance to confirm your seat', tile: 'bg-amber-50 text-amber-600' };
    if (custPaymentStatus === 'paid') return { kind: 'paid', icon: <CheckCircle className="h-5 w-5" />, title: 'Fully paid', sub: 'Thank you for your payment', tile: 'bg-green-50 text-green-600' };
    return { kind: 'partial', icon: <Clock className="h-5 w-5" />, title: 'Partly paid', sub: isPast ? 'Your trip is over. Please clear the balance.' : 'Your seat is confirmed. Pay the balance before the trip.', tile: 'bg-amber-50 text-amber-600' };
  })();
  const balanceLeft = payCfg.kind === 'seat_locked' ? remainingAmount : offlineRemaining;
  // Each payment on its own line once there is more than one (or for a cancelled booking).
  const showPaymentList = txns.length > 0;
  // What is still owed. While a payment is being verified, count it as on its way.
  const leftToPay = payCfg.kind === 'seat_locked' ? remainingAmount
    : payCfg.kind === 'pending' ? Math.max(0, finalAmount - paidAmount - submittedPending)
    : offlineRemaining;
  const dueBy = isPast ? '' : payBefore ? `Due by ${fmtDateShortD(payBefore)}` : 'Due before the trip';
  const leftNote = payCfg.kind === 'cash'
    ? (remainingAfterDueNow > 0 ? `${inr(dueNow)} in cash now, the rest ${payBefore ? `by ${fmtDateShortD(payBefore)}` : 'before the trip'}` : 'In cash, to confirm your seat')
    : dueBy;
  const showPriceDetails = payCfg.kind !== 'cancelled' && payCfg.kind !== 'rejected';
  const txnStatus = (t: any) => t.payment_status === 'verified' ? { label: 'Received', cls: 'text-green-700' }
    : t.payment_status === 'pending' ? { label: 'Being verified', cls: 'text-blue-700' }
    : { label: 'Not accepted', cls: 'text-red-600' };
  const txnRef = booking.reference_id || booking.transaction_id;

  const perPerson = pax > 0 ? Math.round(totalAmount / pax) : totalAmount;
  const subtotalRows = (
    <>
      <Row label={<span>Trip price <span className="text-gray-400">· {pax} × {inr(perPerson)}</span></span>} value={inr(totalAmount)} />
      {addonsTotal > 0 && (
        <Row label={<span className="inline-flex items-center gap-1"><Sparkles className="h-3 w-3 text-purple-600" />Add-ons &amp; upgrades</span>} value={`+${inr(addonsTotal)}`} />
      )}
      {couponDiscount > 0 && (
        <Row tone="text-green-700" label={<span className="inline-flex items-center gap-1"><Tag className="h-3 w-3" />Coupon{booking.coupon_code ? ` (${booking.coupon_code})` : ''}</span>} value={`−${inr(couponDiscount)}`} />
      )}
      {walletUsed > 0 && <Row tone="text-purple-700" label="Wallet used" value={`−${inr(walletUsed)}`} />}
      {waivedAmount > 0 && <Row tone="text-green-700" label="Discount" value={`−${inr(waivedAmount)}`} />}
    </>
  );

  const ticketReady = !isClosed && status !== 'pending' && !pendingCash;
  const quickActions: { key: string; label: string; short: string; tint: string; icon: React.ReactNode; href?: string; external?: boolean; onClick?: () => void; desktopOnly?: boolean }[] = [
    // No ticket or trip group for a cancelled / rejected booking — only support.
    ...(groupLink && !isClosed ? [{ key: 'group', label: 'Trip group', short: 'Group', tint: 'bg-green-50', icon: <MessageCircle className="h-[18px] w-[18px] text-green-600" />, href: groupLink, external: true }] : []),
    ...(!ticketReady ? [] : [{ key: 'ticket', label: 'Download ticket', short: 'Ticket', tint: 'bg-purple-50', icon: <Download className="h-[18px] w-[18px] text-purple-700" />, onClick: handleDownloadTicket }]),
    ...(!ticketReady ? [] : [{ key: 'print', label: 'Print ticket', short: 'Print', desktopOnly: true, tint: 'bg-gray-100', icon: <Printer className="h-[18px] w-[18px] text-gray-700" />, onClick: handlePrintTicket }]),
    { key: 'chat', label: 'Chat with us', short: 'Chat', tint: 'bg-emerald-50', icon: <MessageCircle className="h-[18px] w-[18px] text-emerald-600" />, href: supportWhatsapp, external: true },
    { key: 'call', label: 'Call us', short: 'Call', tint: 'bg-blue-50', icon: <Phone className="h-[18px] w-[18px] text-blue-600" />, href: supportPhone },
  ];

  const durationText = trip?.duration_text || (trip?.duration_days ? `${trip.duration_days} day${trip.duration_days > 1 ? 's' : ''}` : '—');

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 pt-16 pb-28 lg:pb-12">
      {/* Toast notification */}
      {toast && (
        <div role="status" aria-live="polite" className="fixed top-20 right-4 z-50 w-[calc(100%-2rem)] sm:w-96 animate-toast-in">
          <div className={`rounded-2xl shadow-xl border overflow-hidden bg-white ${
            toast.type === 'success' ? 'border-green-200' : toast.type === 'error' ? 'border-red-200' : 'border-blue-200'
          }`}>
            <div className={`h-1 ${toast.type === 'success' ? 'bg-green-500' : toast.type === 'error' ? 'bg-red-500' : 'bg-blue-500'}`} />
            <div className="p-4 flex items-start gap-3">
              <div className={`flex-shrink-0 w-9 h-9 rounded-full flex items-center justify-center ${
                toast.type === 'success' ? 'bg-green-100 text-green-600' : toast.type === 'error' ? 'bg-red-100 text-red-600' : 'bg-blue-100 text-blue-600'
              }`}>
                {toast.type === 'success' ? <CheckCircle className="h-5 w-5" /> : toast.type === 'error' ? <XCircle className="h-5 w-5" /> : <Clock className="h-5 w-5" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-gray-900">{toast.title}</p>
                {toast.message && <p className="text-xs text-gray-600 mt-0.5 leading-relaxed">{toast.message}</p>}
              </div>
              <button aria-label="Close" onClick={() => setToast(null)} className="flex-shrink-0 p-1 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors">
                <XCircle className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* max-w-6xl matches BookingDetailSkeleton so nothing jumps when data arrives */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6">
        <Link href="/bookings" className="inline-flex items-center text-sm font-semibold text-gray-600 hover:text-purple-700 mb-4 transition-colors">
          <ArrowLeft className="h-4 w-4 mr-1.5" /> My bookings
        </Link>

        {/* ─────────── TRIP CARD: clean photo (badges only), then name + details on white ─────────── */}
        <section className="bg-white border border-gray-200/80 rounded-2xl sm:rounded-3xl shadow-sm overflow-hidden mb-4 sm:mb-6">
          <div className="relative h-36 sm:h-60 bg-gray-200 isolate">
            {coverImage ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={IMG.hero(coverImage)}
                  alt={trip?.title || ''}
                  {...{ fetchpriority: 'high' }}
                  decoding="async"
                  className="absolute inset-0 -z-10 w-full h-full object-cover"
                />
                {/* light shade at the top only, so the badges stay readable */}
                <div className="absolute inset-x-0 top-0 h-16 -z-10 bg-gradient-to-b from-black/35 to-transparent" />
              </>
            ) : (
              <div className="absolute inset-0 -z-10 bg-gradient-to-br from-purple-600 via-purple-700 to-fuchsia-700" />
            )}
            <div className="absolute top-3 inset-x-3 sm:top-4 sm:inset-x-4 flex items-start justify-between gap-2">
              <span className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full text-[11px] sm:text-xs font-bold ring-1 shadow-sm ${statusTheme.chip}`}>
                {statusTheme.icon}
                {statusTheme.label}
              </span>
              {photoBadge && (
                <span className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1 rounded-full text-[11px] sm:text-xs font-bold bg-white/95 text-gray-900 shadow-sm">
                  {photoBadge}
                </span>
              )}
            </div>
          </div>

          <div className="px-4 sm:px-6 pt-3.5 sm:pt-5 pb-4 sm:pb-5">
            <h1 className="text-lg sm:text-3xl font-extrabold tracking-tight leading-snug text-gray-900 break-words">
              {trip?.title || 'Your trip'}
            </h1>
            {trip?.destination && (
              <p className="text-gray-500 text-sm mt-0.5 flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 flex-shrink-0" /><span className="break-words">{trip.destination}</span>
              </p>
            )}
          </div>
          {/* The trip facts live here once — not repeated on the photo or in another box */}
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-gray-100 border-t border-gray-100">
            <Detail icon={<Calendar className="h-4 w-4 text-purple-700" />} label="Dates" value={`${fmtDateShort(effectiveStart)} – ${fmtDateShort(effectiveEnd)}`} />
            <Detail icon={<Clock className="h-4 w-4 text-indigo-600" />} label="Duration" value={durationText} />
            <Detail icon={<Users className="h-4 w-4 text-blue-600" />} label="Travellers" value={String(pax)} />
            <Detail icon={<MapPin className="h-4 w-4 text-orange-600" />} label="Pickup point" value={(booking as any).pickup_point || 'To be shared'} muted={!(booking as any).pickup_point} />
          </dl>
        </section>

        {/* ─────────── ACTION NEEDED: pay remaining (shown first, not buried) ─────────── */}
        {showRemainingPayment && (
          <section className="mb-4 sm:mb-6 bg-gradient-to-br from-orange-50 via-white to-white border border-orange-200 rounded-2xl p-4 sm:p-6 shadow-sm">
            <div className="flex items-end justify-between gap-3 mb-3 sm:mb-4">
              <div className="min-w-0">
                <p className="text-[11px] sm:text-xs uppercase tracking-wide font-bold text-orange-700 truncate">{isPast ? 'Still to pay' : 'Balance due'}</p>
                <p className="text-[28px] sm:text-3xl leading-none font-extrabold text-gray-900 mt-1.5 tabular-nums">{inr(remainingAmount)}</p>
              </div>
              {fmtPay && !isPast && (
                <span className="flex-shrink-0 inline-flex items-center gap-1 rounded-full bg-orange-100 text-orange-800 px-2.5 py-1 text-xs font-semibold">
                  <Clock className="h-3.5 w-3.5" />Due {fmtDateShortD(payBefore)}
                </span>
              )}
            </div>
            {error && (
              <p role="alert" className="mb-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" /> <span className="break-words">{error}</span>
              </p>
            )}
            {!paymentSettings.paymentMode ? (
              <div className="h-12 rounded-xl bg-gray-100 animate-pulse" aria-label="Loading payment options" />
            ) : onlineBalance && !showUpiInstead ? (
              <div className="space-y-2.5">
                <button onClick={handlePayOnline} disabled={payingOnline} className="w-full bg-orange-600 hover:bg-orange-700 active:scale-[0.99] text-white px-6 py-3.5 rounded-xl font-bold flex items-center justify-center gap-2 shadow-sm shadow-orange-600/30 transition disabled:opacity-60">
                  {payingOnline
                    ? (<><span className="animate-spin rounded-full h-5 w-5 border-2 border-white border-t-transparent" /> Opening payment…</>)
                    : (<><CreditCard className="h-5 w-5" /> Pay {inr(remainingAmount)} now</>)}
                </button>
                <p className="text-[11px] sm:text-xs text-gray-500 text-center">Pay by UPI, card, net banking or wallet. Confirmed instantly.</p>
                {paymentSettings.paymentMode === 'both' && receivingUpi && (
                  <button onClick={() => { setShowUpiInstead(true); setShowPaymentSection(true); setError(''); }} className="w-full text-sm font-semibold text-purple-700 hover:underline">
                    Pay by UPI transfer instead
                  </button>
                )}
              </div>
            ) : !receivingUpi ? (
              <p className="text-sm text-gray-600">Message us on WhatsApp and we&apos;ll help you pay the balance.</p>
            ) : !showPaymentSection ? (
              <button onClick={() => setShowPaymentSection(true)} className="w-full bg-orange-600 hover:bg-orange-700 text-white px-6 py-3.5 rounded-xl font-bold flex items-center justify-center gap-2 transition-colors">
                <CreditCard className="h-5 w-5" /> Pay remaining amount
              </button>
            ) : (
              <div className="space-y-4">
                <div className="bg-orange-50 rounded-xl p-4 border border-orange-200">
                  <p className="text-sm font-bold text-gray-900 mb-3">How to pay</p>
                  <div className="mb-4">
                    <UpiPayButton amount={remainingAmount} note={upiNote('remaining', `Booking #${shortId}`)} upiId={receivingUpi.upi_id || undefined} />
                  </div>
                  <div className="flex flex-col sm:flex-row gap-4">
                    {receivingUpi.qr_image_url && (
                      <div>
                        <p className="text-xs text-gray-600 mb-2">Scan QR</p>
                        <div className="bg-white p-3 rounded-lg border border-gray-200 inline-block">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={receivingUpi.qr_image_url} alt="Payment QR code" width={192} height={192} className="w-48 h-48 object-contain" />
                        </div>
                      </div>
                    )}
                    {receivingUpi.upi_id && (
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-gray-600 mb-2">Or pay to UPI ID</p>
                        <div className="bg-white border border-gray-200 rounded-lg p-3">
                          <p className="font-mono font-semibold text-purple-900 text-sm break-all">{receivingUpi.upi_id}</p>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="mt-4">
                    <label htmlFor="txn-id" className="block text-xs font-bold text-gray-900 mb-2">UPI transaction ID (UTR) *</label>
                    <input id="txn-id" type="text" autoComplete="off" value={transactionId} onChange={(e) => setTransactionId(e.target.value)} placeholder="e.g. 412345678901" className="w-full px-4 py-3 text-base sm:text-sm text-gray-900 bg-white border border-gray-300 rounded-lg focus:border-purple-500 focus:ring-2 focus:ring-purple-100 outline-none" />
                    <p className="text-xs text-gray-500 mt-2">It&apos;s the 12-digit number on the payment receipt in your UPI app.</p>
                  </div>
                </div>
                <div className="flex flex-col-reverse sm:flex-row gap-3">
                  <button onClick={() => { setShowPaymentSection(false); setShowUpiInstead(false); setTransactionId(''); setError(''); }} disabled={submitting} className="flex-1 px-6 py-3 bg-gray-100 text-gray-700 rounded-xl font-semibold hover:bg-gray-200 transition-colors disabled:opacity-50">Cancel</button>
                  <button onClick={handlePayRemaining} disabled={submitting || !transactionId.trim()} className="flex-1 px-6 py-3 bg-orange-600 text-white rounded-xl font-semibold hover:bg-orange-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
                    {submitting ? (<><span className="animate-spin rounded-full h-5 w-5 border-2 border-white border-t-transparent" /><span>Submitting…</span></>) : (<><Save className="h-5 w-5" /><span>Submit payment</span></>)}
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* ─────────── QUICK ACTIONS ─────────── */}
        <nav aria-label="Booking actions" className="mb-4 sm:mb-6 flex gap-2 sm:gap-3">
          {quickActions.map((a) => {
            const cls = `${a.desktopOnly ? 'hidden sm:flex' : 'flex'} flex-1 basis-0 min-w-0 bg-white border border-gray-200/80 rounded-2xl shadow-sm px-1.5 sm:px-4 py-2.5 sm:py-3 shadow-sm hover:border-purple-300 active:scale-[0.97] transition flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2.5 text-center`;
            const inner = (<><span className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 ${a.tint}`}>{a.icon}</span><span className="text-xs sm:text-sm font-semibold text-gray-800 leading-tight"><span className="sm:hidden">{a.short}</span><span className="hidden sm:inline">{a.label}</span></span></>);
            return a.href ? (
              <a key={a.key} href={a.href} {...(a.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})} className={cls}>{inner}</a>
            ) : (
              <button key={a.key} type="button" onClick={a.onClick} className={cls}>{inner}</button>
            );
          })}
        </nav>

        {/* ─────────── MAIN 2-COL ─────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6 items-start">
          {/* RIGHT column — payment first on phones, sticky sidebar on desktop */}
          <aside className="order-first lg:order-last lg:sticky lg:top-20 space-y-4 sm:space-y-6">
            {/* Payment — a ticket-style receipt: status + amounts on top, details below the tear line */}
            <div className="relative rounded-2xl border border-gray-200/80 bg-white shadow-sm overflow-hidden">
              <div className="p-4 sm:p-5">
                <div className="flex items-center gap-3">
                  <span className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 ${payCfg.tile}`}>{payCfg.icon}</span>
                  <div className="min-w-0">
                    <h2 className="text-[15px] font-semibold text-gray-900 leading-tight">{payCfg.title}</h2>
                    <p className="text-xs text-gray-500 mt-0.5">{payCfg.sub}</p>
                  </div>
                </div>

                {/* The bill — always visible: price → total → paid → left */}
                {showPriceDetails && (
                  <>
                    <dl className="mt-4 space-y-2 text-sm">
                      {subtotalRows}
                      <div className="pt-2.5 border-t border-gray-100">
                        <Row strong label="Total" value={inr(finalAmount)} />
                      </div>
                      <Row tone="text-green-700" label={<span className="inline-flex items-center gap-1"><Check className="h-3.5 w-3.5" strokeWidth={3} />You&apos;ve paid</span>} value={inr(paidAmount)} />
                      {submittedPending > 0 && (
                        <Row tone="text-blue-700" label={<span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" />Being verified</span>} value={inr(submittedPending)} />
                      )}
                    </dl>
                    {leftToPay > 0 ? (
                      <div className={`mt-3 rounded-xl px-4 py-3 flex items-center justify-between gap-3 ${payCfg.kind === 'pending' ? 'bg-blue-50' : 'bg-amber-50'}`}>
                        <div className="min-w-0">
                          <p className={`text-sm font-semibold ${payCfg.kind === 'pending' ? 'text-blue-900' : 'text-amber-900'}`}>Left to pay</p>
                          {leftNote && <p className={`text-xs mt-0.5 ${payCfg.kind === 'pending' ? 'text-blue-800/80' : 'text-amber-800/80'}`}>{leftNote}</p>}
                        </div>
                        <p className={`flex-shrink-0 text-xl font-bold tabular-nums ${payCfg.kind === 'pending' ? 'text-blue-800' : 'text-amber-800'}`}>{inr(leftToPay)}</p>
                      </div>
                    ) : (
                      <div className="mt-3 rounded-xl bg-green-50 px-4 py-3 flex items-center justify-between gap-3">
                        <p className="text-sm font-semibold text-green-900 flex items-center gap-1.5">
                          <CheckCircle className="h-4 w-4 text-green-600" />
                          {payCfg.kind === 'pending' ? 'Nothing left once verified' : 'Nothing left to pay'}
                        </p>
                        <p className="flex-shrink-0 text-xl font-bold tabular-nums text-green-800">{inr(0)}</p>
                      </div>
                    )}
                  </>
                )}
                {payCfg.kind === 'cancelled' && paidAmount > 0 && (
                  <Stats items={[
                    { label: 'Paid', value: inr(paidAmount) },
                    { label: 'Refunded', value: inr(refundedTotal), tone: refundedTotal > 0 ? 'text-green-700' : 'text-gray-400' },
                  ]} />
                )}

                {/* One short note where it helps */}
                {payCfg.kind === 'cancelled' && (
                  <div className="mt-4 space-y-1.5 text-[13px] leading-relaxed text-gray-600">
                    {refundState === 'full' && <p>Your refund has been sent to the account you paid from.</p>}
                    {refundState === 'part' && <p>{inr(refundedTotal)} has been refunded to the account you paid from, as per our cancellation policy.</p>}
                    {refundState === 'pending' && <p>Your refund is being processed as per our cancellation policy. We&apos;ll email you once it&apos;s sent.</p>}
                    {booking.rejection_reason && <p><span className="text-gray-400">Reason · </span>{booking.rejection_reason}</p>}
                  </div>
                )}
                {payCfg.kind === 'rejected' && (
                  <div className="mt-4 space-y-3">
                    <p className="text-[13px] leading-relaxed text-gray-600 break-words">{booking.rejection_reason || 'We could not verify your payment.'} If you think this is a mistake, chat with us and we’ll sort it out.</p>
                    <Link href={trip?.id ? `/trips/${trip.id}` : '/trips'} className="inline-flex items-center justify-center gap-1.5 w-full px-4 py-2.5 bg-purple-700 hover:bg-purple-800 text-white rounded-xl text-sm font-semibold transition-colors">
                      Book again <ChevronRight className="h-4 w-4" />
                    </Link>
                  </div>
                )}
              </div>

              {(showPaymentList || txnRef) && (
                <div className="border-t border-gray-100">
                  <button
                    type="button"
                    onClick={() => setShowBreakdown((v) => !v)}
                    aria-expanded={showBreakdown}
                    aria-controls="pay-breakdown"
                    className="no-min-touch w-full flex items-center justify-between gap-3 px-4 sm:px-5 py-3 text-sm hover:bg-gray-50 transition-colors"
                  >
                    <span className="text-gray-600">{showPaymentList ? `Payment history${txns.length > 1 ? ` (${txns.length})` : ''}` : 'Payment reference'}</span>
                    <ChevronDown className={`h-4 w-4 text-gray-400 transition-transform duration-200 ${showBreakdown ? 'rotate-180' : ''}`} />
                  </button>
                  {showBreakdown && (
                  <div id="pay-breakdown" className="px-4 sm:px-5 pb-4 pt-1 space-y-3 animate-fade-in">
                    {showPaymentList && (
                      <div>
                                                <ul className="space-y-2 text-[13px]">
                          {[...txns].sort((x, y) => String(x.created_at).localeCompare(String(y.created_at))).map((t, i) => {
                            const st = txnStatus(t);
                            const refunded = parseFloat(String(t.amount_refunded || 0)) || 0;
                            return (
                              <li key={t.id || i} className="flex items-start justify-between gap-3">
                                <span className="min-w-0">
                                  <span className="block text-gray-700">{t.created_at ? fmtDate(t.created_at) : `Payment ${i + 1}`}</span>
                                  <span className={`block text-[11px] font-medium leading-tight mt-0.5 ${st.cls}`}>{st.label}{refunded > 0 ? ` · ${inr(refunded)} refunded` : ''}</span>
                                </span>
                                <span className={`flex-shrink-0 tabular-nums font-semibold ${t.payment_status === 'rejected' ? 'text-gray-400 line-through' : 'text-gray-900'}`}>{inr(parseFloat(String(t.amount || 0)) || 0)}</span>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}
                    {txnRef && (
                      <p className="flex items-center justify-between gap-3 text-xs">
                        <span className="text-gray-400 flex-shrink-0">Transaction ID</span>
                        <span className="font-mono text-gray-600 truncate" title={txnRef}>{txnRef}</span>
                      </p>
                    )}
                  </div>
                  )}
                </div>
              )}
            </div>

            {/* What's next — only useful while the trip is ahead */}
            {!isClosed && !isPast && (
              <div className="hidden lg:block bg-white border border-gray-200/80 rounded-2xl shadow-sm p-5">
                <h2 className="font-bold text-gray-900 mb-3 flex items-center gap-2"><Sparkles className="h-4 w-4 text-purple-700" />Before you go</h2>
                <ul className="space-y-2.5 text-sm text-gray-700">
                  {groupLink && (
                    <li className="flex items-start gap-2.5">
                      <Check className="h-4 w-4 text-green-600 mt-0.5 flex-shrink-0" />
                      <span><a href={groupLink} target="_blank" rel="noopener noreferrer" className="text-purple-700 font-semibold underline underline-offset-2">Join the trip WhatsApp group</a> to meet your fellow travellers</span>
                    </li>
                  )}
                  <li className="flex items-start gap-2.5"><Check className="h-4 w-4 text-green-600 mt-0.5 flex-shrink-0" /><span>Carry a valid government ID (Aadhaar, Driving Licence or Passport)</span></li>
                  <li className="flex items-start gap-2.5"><Check className="h-4 w-4 text-green-600 mt-0.5 flex-shrink-0" /><span>Reach the pickup point at least 30 minutes early</span></li>
                  <li className="flex items-start gap-2.5"><Check className="h-4 w-4 text-green-600 mt-0.5 flex-shrink-0" /><span>We&apos;ll send you packing tips a week before the trip</span></li>
                </ul>
              </div>
            )}
          </aside>

          {/* LEFT column */}
          <div className="lg:col-span-2 space-y-4 sm:space-y-6 min-w-0">

            {/* Trip status */}
            {isClosed ? null : (
              <section aria-label="Trip status" className="bg-white border border-gray-200/80 rounded-2xl shadow-sm p-4 sm:p-5">
                <div className="flex items-start gap-2.5">
                  <span aria-hidden className="relative mt-1.5 flex h-2.5 w-2.5 flex-shrink-0">
                    {!isPast && <span className={`absolute inline-flex h-full w-full rounded-full opacity-60 animate-ping motion-reduce:animate-none ${toneCls.dot}`} />}
                    <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${toneCls.dot}`} />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-base sm:text-lg font-bold text-gray-900 leading-snug">{journey.title}</h2>
                    <p className="text-sm text-gray-500 mt-0.5">{journey.sub}</p>
                  </div>
                </div>
                <ol className="mt-4 sm:mt-5 grid grid-cols-4 gap-1.5 sm:gap-2">
                  {milestones.map((m) => (
                    <li key={m.key} className="min-w-0">
                      <span aria-hidden className={`block h-1.5 rounded-full ${m.done ? toneCls.bar : m.current ? toneCls.soft : 'bg-gray-100'}`} />
                      <p className={`mt-2 text-xs sm:text-[13px] font-semibold truncate ${m.done ? 'text-gray-900' : m.current ? toneCls.text : 'text-gray-400'}`}>
                        {m.label}{m.done && <span className="sr-only"> (done)</span>}{m.current && <span className="sr-only"> (next)</span>}
                      </p>
                      <p className={`text-[11px] sm:text-xs tabular-nums truncate ${m.done || m.current ? 'text-gray-500' : 'text-gray-400'}`}>{m.date || ' '}</p>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {/* Rejection reason (payment-level) */}
            {booking.payment_status === 'rejected' && booking.rejection_reason && status !== 'rejected' && status !== 'cancelled' && (
              <section className="bg-red-50 border border-red-200 rounded-2xl p-5">
                <p className="text-sm font-bold text-red-900 mb-1">Payment not accepted</p>
                <p className="text-sm text-red-800 break-words">{booking.rejection_reason}</p>
              </section>
            )}

            {/* Travellers */}
            <section className="bg-white border border-gray-200/80 rounded-2xl shadow-sm p-5">
              <h2 className="font-bold text-gray-900 mb-4 flex items-center gap-2"><User className="h-4 w-4 text-purple-700" />Travellers</h2>
              <div className="flex items-start gap-3">
                <Avatar src={primaryIsAccount ? accountAvatar : null} name={booking.primary_passenger_name} tone="primary" size="lg" />
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-gray-900 break-words">
                    {booking.primary_passenger_name || 'Traveller'}
                    <span className="ml-2 align-middle inline-block text-[10px] font-bold uppercase tracking-wider text-purple-700 bg-purple-100 rounded px-1.5 py-0.5">Primary</span>
                  </p>
                  {booking.primary_passenger_email && (
                    <p className="text-sm text-gray-600 flex items-center gap-1.5 mt-0.5 min-w-0"><Mail className="h-3.5 w-3.5 flex-shrink-0 text-gray-400" /><span className="break-all">{booking.primary_passenger_email}</span></p>
                  )}
                  {booking.primary_passenger_phone && (
                    <p className="text-sm text-gray-600 flex items-center gap-1.5 mt-0.5"><Phone className="h-3.5 w-3.5 flex-shrink-0 text-gray-400" />{booking.primary_passenger_phone}</p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-gray-500">
                    {booking.primary_passenger_gender && <span>Gender <strong className="text-gray-800 font-semibold capitalize">{booking.primary_passenger_gender}</strong></span>}
                    {booking.primary_passenger_age ? <span>Age <strong className="text-gray-800 font-semibold">{booking.primary_passenger_age}</strong></span> : null}
                    {booking.aadhaar_id && <span>Aadhaar <strong className="text-gray-800 font-semibold font-mono">{maskAadhaar(booking.aadhaar_id)}</strong></span>}
                  </div>
                </div>
              </div>

              {additionalPassengers.length > 0 && (
                <ul className="mt-4 pt-4 border-t border-gray-100 space-y-2">
                  {additionalPassengers.map((p: any, i: number) => (
                    <li key={i} className="flex items-center gap-3 p-2.5 rounded-xl bg-gray-50">
                      <Avatar name={p?.name} tone="guest" />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-gray-900 text-sm break-words">{p?.name || 'Traveller'}</p>
                        <p className="text-xs text-gray-500">
                          {[p?.age ? `${p.age} yrs` : null, p?.gender ? String(p.gender).charAt(0).toUpperCase() + String(p.gender).slice(1) : null, p?.phone || null].filter(Boolean).join(' · ') || '—'}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Emergency contact */}
            {(booking.emergency_contact_name || booking.emergency_contact_phone) && (
              <section className="bg-white border border-gray-200/80 rounded-2xl shadow-sm p-5 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <div className="w-10 h-10 rounded-full bg-pink-50 flex items-center justify-center flex-shrink-0"><Heart className="h-4 w-4 text-pink-600" /></div>
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-wider font-bold text-gray-500">Emergency contact</p>
                    <p className="font-bold text-gray-900 break-words">{booking.emergency_contact_name || '—'}</p>
                    {booking.emergency_contact_phone && <p className="text-sm text-gray-600">{booking.emergency_contact_phone}</p>}
                  </div>
                </div>
                {booking.emergency_contact_phone && (
                  <div className="flex gap-2">
                    <a href={`tel:${booking.emergency_contact_phone}`} className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-white border border-gray-200 hover:border-pink-300 text-gray-800 rounded-lg text-sm font-semibold">
                      <Phone className="h-4 w-4 text-pink-600" /> Call
                    </a>
                    <a href={`https://wa.me/91${String(booking.emergency_contact_phone).replace(/\D/g, '').slice(-10)}`} target="_blank" rel="noopener noreferrer" className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-white border border-gray-200 hover:border-green-300 text-gray-800 rounded-lg text-sm font-semibold">
                      <MessageCircle className="h-4 w-4 text-green-600" /> WhatsApp
                    </a>
                  </div>
                )}
              </section>
            )}

            {/* Add-ons & Upgrades (only shown when the booking has add-ons) */}
            <AddonsSummary addons={(booking as any).booking_addons} />

            {/* Included / Excluded */}
            {(trip?.included_features?.length || trip?.excluded_features?.length) ? (
              <section className="bg-white border border-gray-200/80 rounded-2xl shadow-sm p-5 grid grid-cols-1 sm:grid-cols-2 gap-6">
                {trip?.included_features && trip.included_features.length > 0 && (
                  <div>
                    <h2 className="font-bold text-gray-900 mb-3 flex items-center gap-2"><CheckCircle className="h-4 w-4 text-green-600" />What&apos;s included</h2>
                    <ul className="space-y-2">
                      {trip.included_features.map((f, i) => (
                        <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                          <Check className="h-4 w-4 text-green-600 mt-0.5 flex-shrink-0" /><span className="break-words min-w-0">{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {trip?.excluded_features && trip.excluded_features.length > 0 && (
                  <div>
                    <h2 className="font-bold text-gray-900 mb-3 flex items-center gap-2"><XCircle className="h-4 w-4 text-orange-500" />Not included</h2>
                    <ul className="space-y-2">
                      {trip.excluded_features.map((f, i) => (
                        <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                          <span className="h-4 w-4 mt-0.5 flex-shrink-0 flex items-center justify-center"><span className="h-1.5 w-1.5 rounded-full bg-orange-400" /></span><span className="break-words min-w-0">{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            ) : null}

            {/* Phones: "Before you go" sits at the end instead of pushing trip details down */}
            {!isClosed && !isPast && (
              <div className="lg:hidden bg-white border border-gray-200/80 rounded-2xl shadow-sm p-5">
                <h2 className="font-bold text-gray-900 mb-3 flex items-center gap-2"><Sparkles className="h-4 w-4 text-purple-700" />Before you go</h2>
                <ul className="space-y-2.5 text-sm text-gray-700">
                  {groupLink && (
                    <li className="flex items-start gap-2.5">
                      <Check className="h-4 w-4 text-green-600 mt-0.5 flex-shrink-0" />
                      <span><a href={groupLink} target="_blank" rel="noopener noreferrer" className="text-purple-700 font-semibold underline underline-offset-2">Join the trip WhatsApp group</a> to meet your fellow travellers</span>
                    </li>
                  )}
                  <li className="flex items-start gap-2.5"><Check className="h-4 w-4 text-green-600 mt-0.5 flex-shrink-0" /><span>Carry a valid government ID (Aadhaar, Driving Licence or Passport)</span></li>
                  <li className="flex items-start gap-2.5"><Check className="h-4 w-4 text-green-600 mt-0.5 flex-shrink-0" /><span>Reach the pickup point at least 30 minutes early</span></li>
                  <li className="flex items-start gap-2.5"><Check className="h-4 w-4 text-green-600 mt-0.5 flex-shrink-0" /><span>We&apos;ll send you packing tips a week before the trip</span></li>
                </ul>
              </div>
            )}
          </div>
        </div>

        {/* ─────────── Footer info ─────────── */}
        <div className="mt-6 border-t border-gray-200 pt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-gray-600">
          <span>Booking ID <button onClick={copyBookingId} className="font-mono font-semibold text-gray-900 hover:text-purple-700">#{shortId}</button></span>
          <span>Booked on {fmtDate(booking.created_at)}</span>
          <a href="mailto:support@ghumakkars.in" className="text-purple-700 font-semibold hover:underline">support@ghumakkars.in</a>
        </div>
      </div>

    </div>
  );
}

/** One or two amounts side by side, divided by a hairline. */
function Stats({ items }: { items: { label: string; value: string; tone?: string; note?: string; big?: boolean }[] }) {
  if (items.length === 0) return null;
  return (
    <div className={`mt-4 grid ${items.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
      {items.map((it, i) => (
        <div key={it.label} className={items.length > 1 ? (i === 0 ? 'pr-4' : 'pl-4 text-right') : ''}>
          <p className="text-xs text-gray-500">{it.label}</p>
          <p className={`${it.big ? 'text-2xl leading-tight' : 'text-lg mt-0.5'} font-semibold tracking-tight tabular-nums ${it.tone || 'text-gray-900'}`}>{it.value}</p>
          {it.note && <p className="text-[11px] text-gray-500 mt-0.5">{it.note}</p>}
        </div>
      ))}
    </div>
  );
}

function Row({ label, value, tone, strong }: { label: React.ReactNode; value: string; tone?: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between items-baseline gap-3 ${tone || ''}`}>
      <dt className={`min-w-0 ${tone ? '' : strong ? 'text-gray-900 font-semibold' : 'text-gray-600'}`}>{label}</dt>
      <dd className={`flex-shrink-0 tabular-nums ${strong ? 'font-bold' : 'font-semibold'} ${tone ? '' : 'text-gray-900'}`}>{value}</dd>
    </div>
  );
}

function Detail({ icon, label, value, muted }: { icon: React.ReactNode; label: string; value: string; muted?: boolean }) {
  return (
    <div className="min-w-0 bg-white p-4">
      <dt className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider font-semibold text-gray-500">{icon}{label}</dt>
      <dd className={`mt-1 text-sm sm:text-[15px] font-bold leading-snug break-words ${muted ? 'text-gray-500 font-semibold' : 'text-gray-900'}`}>{value}</dd>
    </div>
  );
}

/** Profile photo when we have one, otherwise a default person avatar (never a bare letter). */
function Avatar({ src, name, tone, size }: { src?: string | null; name?: string; tone: 'primary' | 'guest'; size?: 'lg' }) {
  const [broken, setBroken] = useState(false);
  const box = size === 'lg' ? 'w-12 h-12' : 'w-9 h-9';
  if (src && !broken) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={name || 'Traveller'} onError={() => setBroken(true)} className={`${box} rounded-full object-cover flex-shrink-0 ring-2 ring-white shadow-sm`} />
    );
  }
  const colors = tone === 'primary' ? 'bg-purple-100 text-purple-600' : 'bg-blue-50 text-blue-500';
  return (
    <div aria-hidden className={`${box} rounded-full ${colors} flex items-end justify-center overflow-hidden flex-shrink-0 ring-2 ring-white`}>
      {/* simple head-and-shoulders silhouette */}
      <svg viewBox="0 0 24 24" className={size === 'lg' ? 'w-10 h-10' : 'w-7 h-7'} fill="currentColor">
        <circle cx="12" cy="9" r="4.2" />
        <path d="M3.5 24c0-5 3.8-8.6 8.5-8.6s8.5 3.6 8.5 8.6z" />
      </svg>
    </div>
  );
}
