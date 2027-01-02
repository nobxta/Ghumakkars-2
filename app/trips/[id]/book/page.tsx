'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { createClient, getSessionUser } from '@/lib/supabase/client';
import { durationLabel } from '@/lib/regions';
import { lengthInWords } from '@/lib/trip-text';
import { ArrowLeft, ArrowRight, ChevronUp, CalendarDays, Clock, Plus, X, User, Mail, Phone, Users, AlertCircle, CreditCard, QrCode, IndianRupee, Save, ChevronDown, CheckCircle, Check, MapPin, Tag, Lock, Shield, Zap, Headphones, Info, Sparkles } from 'lucide-react';
import { inrAmount } from '@/lib/booking-money';
import { tripDepartures, formatDeparture, type DateSettings } from '@/lib/recurrence';
import { hasSeatLimit, isClosedForBooking, seatLimitOn, seatsLeftOn } from '@/lib/trip-seats';
import { listPriceOn, priceRange } from '@/lib/trip-price';
import UpiPayButton from '@/components/UpiPayButton';
import BrandWordmark from '@/components/BrandWordmark';
import { upiNote } from '@/lib/upi';
import { reportClientError } from '@/lib/report-error';
import { effectivePerPersonPrice } from '@/lib/early-bird';
import CustomizeTripStep from '@/components/booking/CustomizeTripStep';
import { balanceDueOn, resolveDueDays } from '@/lib/payment-due';
import {
  addonsOn,
  computeSelections,
  withRequiredSelections,
  validateSelection,
  validateRoomUpgradeConflicts,
  type AddonSelection,
  type TripAddon,
} from '@/lib/addons';
import { BookTripSkeleton } from '@/components/ui/Skeleton';

interface Passenger {
  name: string;
  phone: string;
  age: string;
  gender: string;
  aadhaar_id: string;
  pid?: string;
}

type StepKey = 'passenger' | 'customize' | 'id' | 'payment';
const STEP_TITLE: Record<StepKey, string> = {
  passenger: 'Passenger Details',
  customize: 'Customize Your Trip',
  id: 'ID Verification',
  payment: 'Complete Payment',
};
const STEP_SUB: Record<StepKey, string> = {
  passenger: 'Fill in traveller information for your trip',
  customize: 'Add optional upgrades and activities to your booking.',
  id: 'Verify your identity to proceed to payment',
  payment: 'Choose your option and confirm your booking',
};
const STEP_SHORT: Record<StepKey, string> = {
  passenger: 'Passenger Details',
  customize: 'Customize Trip',
  id: 'ID Verification',
  payment: 'Payment',
};
const makePid = () =>
  `pax_${typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}_${Math.random().toString(36).slice(2)}`}`;

interface Trip {
  id: string;
  title: string;
  destination: string;
  discounted_price: number;
  seat_lock_price?: number;
  payment_due_days_before?: number | null;
  max_participants: number;
  current_participants: number;
  is_recurring?: boolean;
  recurrence_day?: number;
  custom_dates?: string[] | null;
  date_settings?: DateSettings | null;
  early_bird_price?: number | null;
  early_bird_conditions?: any;
  recurrence_weeks_ahead?: number;
  duration_days?: number;
  duration_text?: string | null;
  pickup_points?: string[];
  addons_enabled?: boolean;
  cover_image_url?: string | null;
  image_url?: string | null;
  start_date?: string | null;
  postponed_to_date?: string | null;
  booking_disabled?: boolean | null;
  is_active?: boolean | null;
  status?: string | null;
}

// Removed college list — no longer needed

// ── Booking redesign tokens ──
const PURPLE_GRAD = 'linear-gradient(135deg,#7C3AED,#9333EA)';
const BOOK_CARD = 'rounded-2xl sm:rounded-[20px] bg-white border border-[#E2E8F0]';
const BOOK_CARD_SHADOW = { boxShadow: '0 4px 16px rgba(15,23,42,0.05)' } as const;
const BOOK_FIELD = 'w-full h-11 px-4 text-sm rounded-[14px] bg-white border-2 border-gray-200 text-gray-900 placeholder-gray-400 outline-none transition-all focus:border-purple-500 focus:ring-4 focus:ring-purple-100';
const BOOK_LABEL = 'block text-sm font-semibold text-[#0F172A] mb-1.5';
const BOOK_SECTION_TITLE = 'text-[11px] sm:text-xs font-bold text-[#475569] mb-2 sm:mb-3 uppercase tracking-wider';
const BOOK_INVALID = '!border-red-400 !ring-[3px] !ring-red-100';
const BOOK_INPUT = 'w-full h-11 sm:h-12 pr-3 sm:pr-4 text-[15px] rounded-xl sm:rounded-[14px] bg-white border-[1.5px] border-[#E2E8F0] text-[#0F172A] placeholder-[#94a3b8] outline-none transition-all focus:border-[#7C3AED] focus:ring-[3px] focus:ring-[rgba(124,58,237,0.1)]';

// Normalise an Indian mobile number to its 10 digits. Profiles / pasted values
// often carry a country code or trunk prefix ("+91 98765 43210", "09876543210"),
// which otherwise failed the 10-digit check or got truncated to the wrong number.
function normalizePhone(raw: string | null | undefined): string {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return d.slice(0, 10);
}

// Labelled input with an optional leading icon (mockup "Field").
function BookField({ label, value, onChange, placeholder, type = 'text', Icon, maxLength, inputMode, autoComplete, fieldId, invalid }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string;
  type?: string; Icon?: React.ElementType; maxLength?: number; inputMode?: 'numeric' | 'text' | 'email' | 'tel';
  autoComplete?: string; fieldId?: string; invalid?: boolean;
}) {
  const id = fieldId ? `bk-${fieldId}` : undefined;
  return (
    <div className={`space-y-1 sm:space-y-1.5 scroll-mt-24 ${invalid ? 'bk-shake' : ''}`}>
      <label htmlFor={id} className="text-[13px] sm:text-sm font-semibold text-[#334155] sm:text-[#0F172A]">{label}</label>
      <div className="relative">
        {Icon && <Icon className={`absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none ${invalid ? 'text-red-400' : 'text-[#94a3b8]'}`} />}
        <input
          id={id}
          type={type} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
          maxLength={maxLength} inputMode={inputMode} autoComplete={autoComplete}
          aria-invalid={invalid || undefined}
          className={`${BOOK_INPUT} ${Icon ? 'pl-10' : 'pl-4'} ${invalid ? BOOK_INVALID : ''}`}
        />
      </div>
    </div>
  );
}

// Labelled native select (mockup "SelectField").
function BookSelect({ label, value, onChange, children, fieldId, invalid }: {
  label: string; value: string; onChange: (v: string) => void; children: React.ReactNode;
  fieldId?: string; invalid?: boolean;
}) {
  const id = fieldId ? `bk-${fieldId}` : undefined;
  return (
    <div className={`space-y-1 sm:space-y-1.5 scroll-mt-24 ${invalid ? 'bk-shake' : ''}`}>
      <label htmlFor={id} className="text-[13px] sm:text-sm font-semibold text-[#334155] sm:text-[#0F172A]">{label}</label>
      <div className="relative">
        <select
          id={id}
          value={value} onChange={(e) => onChange(e.target.value)}
          aria-invalid={invalid || undefined}
          className={`${BOOK_INPUT} pl-3 sm:pl-4 !pr-8 appearance-none truncate ${value ? '' : 'text-[#94a3b8]'} ${invalid ? BOOK_INVALID : ''}`}
        >
          {children}
        </select>
        <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#94a3b8] pointer-events-none" />
      </div>
    </div>
  );
}

export default function BookTripPage() {
  const params = useParams();
  // Picked on the trip page: ?date=2027-01-16&pickup=Delhi
  const query = useSearchParams();
  const chosen = query.get('date') || '';
  const chosenPickup = query.get('pickup') || '';
  const router = useRouter();
  const supabase = createClient();
  
  const [currentStep, setCurrentStep] = useState(1);
  const [allAddons, setAddons] = useState<TripAddon[]>([]);
  const [addonSelections, setAddonSelections] = useState<AddonSelection[]>([]);
  const [showPaymentDetails, setShowPaymentDetails] = useState(false); // For showing QR/Txn ID after clicking Pay
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [trip, setTrip] = useState<Trip | null>(null);
  const [seatsTaken, setSeatsTaken] = useState<Record<string, number> | null>(null);
  const [bookingsClosed, setBookingsClosed] = useState(false);

  // Primary Passenger Details (pre-filled from profile if logged in)
  const [primaryName, setPrimaryName] = useState('');
  const [primaryEmail, setPrimaryEmail] = useState('');
  const [primaryPhone, setPrimaryPhone] = useState('');
  const [primaryGender, setPrimaryGender] = useState('');
  const [primaryAge, setPrimaryAge] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [aadhaarId, setAadhaarId] = useState('');
  const [departureDate, setDepartureDate] = useState('');
  const [pickupPoint, setPickupPoint] = useState('');
  const [pickupOpen, setPickupOpen] = useState(false);
  const [pickupSearch, setPickupSearch] = useState('');
  const [couponOpen, setCouponOpen] = useState(false);
  const [seatLockModal, setSeatLockModal] = useState(false);

  // Additional Passengers
  const [passengers, setPassengers] = useState<Passenger[]>([]);

  // Payment
  const [transactionId, setTransactionId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'full' | 'seat_lock'>('full');

  // Force full payment when early bird is active
  useEffect(() => {
    if (trip && paymentMethod === 'seat_lock') {
      if (effectivePerPersonPrice(trip, departureDate) < listPriceOn(trip, departureDate)) setPaymentMethod('full');
    }
  }, [trip, paymentMethod, departureDate]);
  const [paymentMode, setPaymentMode] = useState<'manual' | 'razorpay' | 'both'>('manual');
  const [paymentSettings, setPaymentSettings] = useState<{ 
    qrUrl?: string; 
    upiId?: string; 
    paymentMode?: 'manual' | 'razorpay' | 'both';
    allowCashPayment?: boolean;
    dueDaysBefore?: number;
    manualMethods?: Array<{
      id: string;
      upi_id: string;
      qr_image_url?: string | null;
    }>;
  }>({});
  const [selectedManualMethodId, setSelectedManualMethodId] = useState('');
  const [payVia, setPayVia] = useState<PayVia | ''>('');
  const [errField, setErrField] = useState(''); // field that failed validation
  const [errTick, setErrTick] = useState(0); // bumps on every failed attempt (re-scroll / re-shake)
  const [kbOpen, setKbOpen] = useState(false); // on-screen keyboard showing (touch devices)
  const [priceOpen, setPriceOpen] = useState(false); // price breakdown sheet
  const [processingRazorpay, setProcessingRazorpay] = useState(false);
  const [paymentOverlay, setPaymentOverlay] = useState<'idle' | 'preparing' | 'processing'>('idle');
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [showCashConfirm, setShowCashConfirm] = useState(false);
  const razorpayPaymentCompletedRef = useRef(false);
  const paymentTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prefilledRef = useRef(false); // ensures profile pre-fill runs once, never wiping typed input

  // Coupon
  const [couponCode, setCouponCode] = useState('');
  const [couponApplied, setCouponApplied] = useState<any>(null);
  const [couponError, setCouponError] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);

  // Wallet
  const [walletBalance, setWalletBalance] = useState(0);
  const [useWallet, setUseWallet] = useState(false);
  const [walletAmount, setWalletAmount] = useState(0);

  // Whenever the coupon changes (applied or removed), re-cap the wallet
  // amount so users don't over-spend wallet when a deep discount kicks in.
  useEffect(() => {
    if (!useWallet || !trip) return;
    const cappedWallet = Math.min(walletBalance, getAmountToPayBeforeWallet());
    if (walletAmount > cappedWallet) {
      setWalletAmount(cappedWallet);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [couponApplied, trip, passengers.length, paymentMethod, useWallet, walletBalance]);

  useEffect(() => {
    checkUser(fetchTrip());
    fetchPaymentSettings();
  }, [params.id]);

  // Calculate age from date of birth
  const calculateAge = (dateOfBirth: string): string => {
    if (!dateOfBirth) return '';
    const birthDate = new Date(dateOfBirth);
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    return age > 0 ? age.toString() : '';
  };

  useEffect(() => {
    // Pre-fill ONCE, and only into fields the user hasn't touched. Without this
    // guard a re-fired effect (e.g. an auth/session refresh changing the `user`
    // reference) would re-run the setters and wipe what the user already typed —
    // which then failed validation as "please fill in all details".
    if (prefilledRef.current) return;
    const fillIfEmpty = (current: string, value: string, setter: (v: string) => void) => {
      if (!current && value) setter(value);
    };

    if (profile) {
      prefilledRef.current = true;
      fillIfEmpty(primaryName, `${profile.first_name || ''} ${profile.last_name || ''}`.trim() || profile.full_name || '', setPrimaryName);
      fillIfEmpty(primaryEmail, profile.email || user?.email || '', setPrimaryEmail);
      fillIfEmpty(primaryPhone, normalizePhone(profile.phone || profile.phone_number), setPrimaryPhone);
      // Normalise gender so it matches the <select> option values (male/female/…).
      if (profile.gender) {
        const g = String(profile.gender).trim().toLowerCase().replace(/[\s-]+/g, '_');
        const mapped = g === 'm' ? 'male' : g === 'f' ? 'female' : g;
        if (['male', 'female', 'other', 'prefer_not_to_say'].includes(mapped)) fillIfEmpty(primaryGender, mapped, setPrimaryGender);
      }
      if (profile.date_of_birth) {
        const age = calculateAge(profile.date_of_birth);
        if (age) fillIfEmpty(primaryAge, age, setPrimaryAge);
      }
      if (profile.aadhaar_id) fillIfEmpty(aadhaarId, profile.aadhaar_id, setAadhaarId);
      if (profile.emergency_contact_name) fillIfEmpty(emergencyContactName, profile.emergency_contact_name, setEmergencyContactName);
      if (profile.emergency_contact) fillIfEmpty(emergencyContactPhone, normalizePhone(profile.emergency_contact), setEmergencyContactPhone);
    } else if (user?.email) {
      // Profile not loaded yet — only seed the email; keep the guard open so the
      // full pre-fill still runs once the profile arrives.
      fillIfEmpty(primaryEmail, user.email, setPrimaryEmail);
    }
  }, [profile, user]); // eslint-disable-line react-hooks/exhaustive-deps

  const showToast = (message: string, type: 'success' | 'error' | 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4500);
  };

  const clearPaymentTimeout = () => {
    if (paymentTimeoutRef.current) {
      clearTimeout(paymentTimeoutRef.current);
      paymentTimeoutRef.current = null;
    }
  };

  // ───────── Draft autosave: survive accidental close / refresh (kept 24h) ─────────
  // Saved to this browser only (localStorage). People often close or refresh the
  // page mid-booking; this brings their passenger/Aadhaar details back so they
  // just click through to payment instead of re-filling everything.
  const DRAFT_TTL_MS = 24 * 60 * 60 * 1000;
  const draftKey = () => `gk_booking_draft_${params.id}_${user?.id || 'anon'}`;
  const draftRestoredRef = useRef(false);
  const draftSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearDraft = () => {
    try { if (typeof window !== 'undefined') localStorage.removeItem(draftKey()); } catch { /* ignore */ }
  };

  // Restore a saved draft once we know the user + trip.
  useEffect(() => {
    if (draftRestoredRef.current || !user || !trip) return;
    draftRestoredRef.current = true;
    // A trip with only one date or pickup sends it along: it wins over the one in an old draft.
    const chosenDate = tripDepartures(trip).includes(chosen) ? chosen : '';
    if (chosenDate) setDepartureDate(chosenDate);
    const keepPickup = !!chosenPickup && (trip.pickup_points || []).includes(chosenPickup);
    if (keepPickup) setPickupPoint(chosenPickup);
    try {
      const raw = localStorage.getItem(draftKey());
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed?.savedAt || Date.now() - parsed.savedAt > DRAFT_TTL_MS) { clearDraft(); return; }
      const d = parsed.data || {};
      if (d.primaryName) setPrimaryName(d.primaryName);
      if (d.primaryEmail) setPrimaryEmail(d.primaryEmail);
      if (d.primaryPhone) setPrimaryPhone(normalizePhone(d.primaryPhone));
      if (d.primaryGender) setPrimaryGender(d.primaryGender);
      if (d.primaryAge) setPrimaryAge(d.primaryAge);
      if (d.emergencyContactName) setEmergencyContactName(d.emergencyContactName);
      if (d.emergencyContactPhone) setEmergencyContactPhone(normalizePhone(d.emergencyContactPhone));
      if (d.aadhaarId) setAadhaarId(d.aadhaarId);
      // Only restore a date / pickup that is still offered — a saved draft can
      // outlive its departure (or the admin may have edited the list), and a
      // stale value is invisible in the UI but rejected on submit.
      if (!chosenDate && d.departureDate && tripDepartures(trip).includes(d.departureDate)) setDepartureDate(d.departureDate);
      if (!keepPickup && d.pickupPoint && (trip.pickup_points || []).includes(d.pickupPoint)) setPickupPoint(d.pickupPoint);
      if (Array.isArray(d.passengers)) setPassengers(d.passengers.map((p: any) => ({ ...p, phone: normalizePhone(p.phone), pid: p.pid || makePid() })));
      if (Array.isArray(d.addonSelections)) setAddonSelections(d.addonSelections);
      if (d.paymentMethod) setPaymentMethod(d.paymentMethod);
      // Stop the profile pre-fill from overriding what we just restored.
      prefilledRef.current = true;
      showToast('We brought back your saved details — kept for 24 hours.', 'info');
    } catch { /* corrupt draft — ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, trip]);

  // Save the draft whenever the form changes (debounced).
  useEffect(() => {
    if (!draftRestoredRef.current || !user) return; // never save before a restore attempt
    const hasData = !!(primaryName || primaryPhone || aadhaarId || passengers.length);
    if (!hasData) return;
    if (draftSaveTimer.current) clearTimeout(draftSaveTimer.current);
    draftSaveTimer.current = setTimeout(() => {
      try {
        localStorage.setItem(draftKey(), JSON.stringify({
          savedAt: Date.now(),
          data: {
            primaryName, primaryEmail, primaryPhone, primaryGender, primaryAge,
            emergencyContactName, emergencyContactPhone, aadhaarId,
            departureDate, pickupPoint, passengers, paymentMethod, addonSelections,
          },
        }));
      } catch { /* storage disabled / full — ignore */ }
    }, 400);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [primaryName, primaryEmail, primaryPhone, primaryGender, primaryAge,
      emergencyContactName, emergencyContactPhone, aadhaarId, departureDate,
      pickupPoint, passengers, paymentMethod, addonSelections, user]);

  // ── Dynamic booking steps: the "Customize Trip" step only exists when the trip
  //    has active add-ons; otherwise the classic 3-step flow is used. ──
  const leavesOn = (trip?.is_recurring ? departureDate : trip?.postponed_to_date || trip?.start_date) || '';
  // Some extras are only for some dates, like a New Year charge.
  const addons = useMemo(() => addonsOn(allAddons, leavesOn), [allAddons, leavesOn]);
  const hasAddons = !!trip?.addons_enabled && addons.length > 0;
  const stepKeys: StepKey[] = hasAddons
    ? ['passenger', 'customize', 'id', 'payment']
    : ['passenger', 'id', 'payment'];
  const totalSteps = stepKeys.length;
  const stepKey: StepKey = stepKeys[Math.min(Math.max(currentStep, 1), totalSteps) - 1];
  const stepIndexOf = (k: StepKey) => {
    const i = stepKeys.indexOf(k);
    return i < 0 ? 1 : i + 1;
  };

  // Stable traveller list (pids) for add-on selection. Primary is always 'primary'.
  const paxList = [
    { pid: 'primary', name: primaryName, age: primaryAge, isPrimary: true },
    ...passengers.map((p, i) => ({ pid: p.pid || `pax_idx_${i}`, name: p.name, age: p.age })),
  ];

  // Keep add-on selections coherent: auto-select required add-ons, drop removed
  // travellers, and drop selections whose add-on is gone/inactive.
  useEffect(() => {
    if (!hasAddons) return;
    const pids = ['primary', ...passengers.map((p, i) => p.pid || `pax_idx_${i}`)];
    const pidSet = new Set(pids);
    const addonIds = new Set(addons.map((a) => a.id));
    const next = withRequiredSelections(addons, addonSelections, pids)
      .filter((s) => addonIds.has(s.addon_id))
      .map((s) => (s.passenger_ids ? { ...s, passenger_ids: s.passenger_ids.filter((pid) => pidSet.has(pid)) } : s));
    if (JSON.stringify(next) !== JSON.stringify(addonSelections)) setAddonSelections(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasAddons, addons, addonSelections, passengers, primaryName]);

  // Authoritative-on-client add-on total (server re-validates before charging).
  const addonsTotalClient = hasAddons
    ? computeSelections(addons, addonSelections, {
        paxCount: 1 + passengers.length,
        tripDurationDays: trip?.duration_days || 1,
      }).total
    : 0;

  // Passenger array (with stable pids) sent to the server + stored on the booking.
  const buildPassengerList = () => [
    {
      pid: 'primary',
      name: primaryName,
      email: primaryEmail,
      phone: primaryPhone.replace(/\D/g, ''),
      age: parseInt(primaryAge),
      gender: primaryGender,
      is_primary: true,
    },
    ...passengers.map((p, i) => ({
      pid: p.pid || `pax_idx_${i}`,
      name: p.name,
      phone: p.phone.replace(/\D/g, ''),
      age: parseInt(p.age),
      gender: p.gender,
      is_primary: false,
    })),
  ];

  // Returns true when the server found the booking was actually paid (e.g. the
  // UPI payment went through but the checkout window closed before reporting it).
  const abandonRazorpayBooking = async (bookingId: string): Promise<boolean> => {
    try {
      const res = await fetch('/api/bookings/abandon-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookingId }),
      });
      const data = await res.json().catch(() => ({}));
      return !!data?.paid;
    } catch (e) {
      console.error('Abandon payment API error:', e);
      return false;
    }
  };

  const checkUser = async (tripOpen: Promise<boolean>) => {
    const { data: { user: currentUser } } = await getSessionUser(supabase);
    if (!currentUser) {
      // Nobody should sign in only to find out the trip can't be booked.
      if (!(await tripOpen)) return;
      router.push(`/auth/signin?redirect=${encodeURIComponent(`/trips/${params.id}/book${query.size ? `?${query}` : ''}`)}`);
      return;
    }
    setUser(currentUser);

    // Fetch user profile with all fields
    const { data: profileData } = await supabase
      .from('profiles')
      .select('*, wallet_balance')
      .eq('id', currentUser.id)
      .single();
    
    setProfile(profileData);
    setWalletBalance(profileData?.wallet_balance || 0);
    setLoading(false);
  };

  /** Loads the trip. False when it can't be booked, and the visitor is on the way to another page. */
  const fetchTrip = async (): Promise<boolean> => {
    try {
      const idOrSlug = String(params.id);
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);
      const query = supabase.from('trips').select('id, title, destination, discounted_price, seat_lock_price, max_participants, current_participants, early_bird_price, early_bird_conditions, is_recurring, recurrence_day, recurrence_weeks_ahead, custom_dates, date_settings, duration_days, duration_text, pickup_points, addons_enabled, payment_due_days_before, cover_image_url, image_url, start_date, postponed_to_date, booking_deadline_date, booking_disabled, is_active, status');
      const { data, error } = isUuid
        ? await query.eq('id', idOrSlug).single()
        : await query.eq('slug', idOrSlug).single();

      if (error) throw error;
      // Paused, ended or cancelled: the trip's own page says so and offers a way to ask us.
      if (isClosedForBooking(data)) {
        setBookingsClosed(true);
        router.replace(`/trips/${params.id}`);
        return false;
      }
      setTrip(data);
      // Seats left on each date. Without them every date stays open and the server decides.
      if (data.is_recurring && hasSeatLimit(data)) {
        fetch(`/api/trips/${data.id}/seats`, { cache: 'no-store' })
          .then((r) => (r.ok ? r.json() : null))
          .then((r) => r?.seats_taken && setSeatsTaken(r.seats_taken))
          .catch(() => {});
      }

      // Load active add-ons for this trip (only when the feature is on).
      if (data?.addons_enabled && data?.id) {
        const { data: addonRows } = await supabase
          .from('trip_addons')
          .select('*')
          .eq('trip_id', data.id)
          .eq('is_active', true)
          .order('display_order', { ascending: true })
          .order('created_at', { ascending: true });
        setAddons((addonRows || []) as TripAddon[]);
      }
      return true;
    } catch (error) {
      console.error('Error fetching trip:', error);
      router.push('/trips');
      return false;
    }
  };

  const fetchPaymentSettings = async () => {
    try {
      const res = await fetch('/api/payment/settings');
      if (!res.ok) return;
      const data = await res.json();
      const mode = (data.paymentMode ?? data.payment_mode ?? 'manual') as 'manual' | 'razorpay' | 'both';
      const manualMethods = Array.isArray(data.manualMethods) ? data.manualMethods : [];
      setPaymentMode(mode);
      setSelectedManualMethodId((current) => current || manualMethods[0]?.id || '');
      setPaymentSettings({
        qrUrl: data.qrUrl ?? data.payment_qr_url ?? undefined,
        upiId: data.upiId ?? data.payment_upi_id ?? undefined,
        paymentMode: mode,
        allowCashPayment: data.allowCashPayment !== false,
        dueDaysBefore: data.dueDaysBefore,
        manualMethods,
      });
    } catch (error) {
      console.error('Error fetching payment settings:', error);
    }
  };

  const retryKey = useRef<{ body: string; key: string } | null>(null);
  const createBooking = async (options: RequestInit) => {
    if (!couponApplied) return fetch('/api/bookings', options);
    const body = String(options.body);
    if (retryKey.current?.body !== body) retryKey.current = { body, key: crypto.randomUUID() };
    const attempt = retryKey.current;
    const response = await fetch('/api/bookings', {
      ...options, headers: { ...options.headers, 'Idempotency-Key': attempt.key },
    });
    if (response.status < 500 && retryKey.current === attempt) retryKey.current = null;
    return response;
  };

  const handleApplyCoupon = async () => {
    if (!couponCode.trim()) {
      setCouponError('Please enter a coupon code');
      return;
    }

    setApplyingCoupon(true);
    setCouponError('');
    
    try {
      const totalAmount = getBasePrice();
      const response = await fetch('/api/payment/validate-coupon', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: couponCode.trim(),
          amount: totalAmount,
          tripId: trip?.id,
          passengerCount: 1 + passengers.length,
          departureDate: trip?.is_recurring ? departureDate : null,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setCouponError(data.error || 'Invalid coupon code');
        setCouponApplied(null);
        return;
      }

      setCouponApplied({ ...data, basis: couponBasis });
      setCouponError('');
      
      // If discounted price <= seat lock price, switch to full payment
      if (trip && trip.seat_lock_price) {
        const totalPassengers = 1 + passengers.length;
        const seatLockPrice = trip.seat_lock_price * totalPassengers;
        if (data.final_amount <= seatLockPrice && paymentMethod === 'seat_lock') {
          setPaymentMethod('full');
        }
      }
    } catch (error: any) {
      console.error('Error applying coupon:', error);
      setCouponError('Failed to validate coupon. Please try again.');
      setCouponApplied(null);
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setCouponCode('');
    setCouponApplied(null);
    setCouponError('');
  };

  const handleRazorpayPayment = async () => {
    if (applyingCoupon || (couponApplied && couponApplied.basis !== couponBasis)) return;
    if (!trip || !user) return;
    
    setProcessingRazorpay(true);
    setPaymentOverlay('preparing');
    setError('');

    // Booking created but checkout never opened (order/zero-confirm failed):
    // cancel it so the wallet money, coupon and seats are released right away.
    let pendingBookingId: string | null = null;

    try {
      // First create booking
      const totalPassengers = 1 + passengers.length;
      const basePrice = getBasePrice();
      const couponDiscount = couponApplied ? couponApplied.discount_amount : 0;
      const amountToPayNowBeforeWallet = getAmountToPayBeforeWallet();

      // CAP wallet to what's actually needed after coupon.
      // Prevents over-deduction when user toggled wallet BEFORE applying coupon.
      const walletToUse = (useWallet && walletAmount > 0)
        ? Math.min(walletAmount, walletBalance, amountToPayNowBeforeWallet)
        : 0;
      const finalAmount = Math.max(0, amountToPayNowBeforeWallet - walletToUse);
      // The server checks the balance and debits the wallet when it creates the booking.
      const walletAmountUsed = walletToUse;

      const allPassengers = buildPassengerList();

      // Add-ons roll into the FULL total; for seat-lock they go to the remaining
      // balance (nothing extra collected now). Server re-validates before charge.
      const addonsTotal = hasAddons ? addonsTotalClient : 0;
      const addonsNow = paymentMethod === 'seat_lock' ? 0 : addonsTotal;
      const chargeNow = inrAmount(finalAmount + addonsNow);

      const bookingPayload = {
        trip_id: trip.id,
        number_of_participants: totalPassengers,
        total_price: basePrice,
        final_amount: finalAmount,
        coupon_code: couponApplied?.coupon?.code || null,
        coupon_discount: couponDiscount,
        wallet_amount_used: walletAmountUsed,
        primary_passenger_name: primaryName,
        primary_passenger_email: primaryEmail,
        primary_passenger_phone: primaryPhone.replace(/\D/g, ''),
        primary_passenger_gender: primaryGender,
        primary_passenger_age: parseInt(primaryAge),
        emergency_contact_name: emergencyContactName,
        emergency_contact_phone: emergencyContactPhone.replace(/\D/g, ''),
        aadhaar_id: aadhaarId || null,
        passengers: allPassengers,
        addon_selections: hasAddons ? addonSelections : [],
        addons_total: addonsTotal,
        payment_method: paymentMethod === 'seat_lock' ? 'seat_lock' : 'full',
        payment_mode: 'razorpay',
        payment_status: 'pending',
        booking_status: 'pending',
        amount_paid: 0,
        departure_date: trip.is_recurring ? departureDate : null,
        pickup_point: pickupPoint || null,
      };

      const bookingRes = await createBooking({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bookingPayload),
      });
      const bookingData = await bookingRes.json();
      if (!bookingRes.ok) {
        throw new Error(bookingData.error || 'Failed to create booking');
      }
      pendingBookingId = bookingData.id;
      if (Number(bookingData.wallet_amount_used) > 0) {
        setWalletBalance((b) => Math.max(0, b - Number(bookingData.wallet_amount_used)));
      }

      // Zero-amount case: wallet + coupon fully cover the trip (and no add-ons due now).
      // Razorpay can't process < ₹1, so skip the gateway and confirm directly.
      if (chargeNow < 1) {
        const confirmRes = await fetch('/api/bookings/confirm-zero-payment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ bookingId: bookingData.id }),
        });
        const confirmData = await confirmRes.json().catch(() => ({}));
        if (!confirmRes.ok) {
          throw new Error(confirmData.error || 'Failed to confirm booking');
        }
        // (The server sends the confirmation email/WhatsApp.)
        setPaymentOverlay('idle');
        setProcessingRazorpay(false);
        pendingBookingId = null;
        showToast('Booking confirmed! Fully covered by wallet + coupon.', 'success');
        clearDraft();
      router.push(`/booking-success/${bookingData.id}`);
        return;
      }

      // Create Razorpay order (only for remaining amount after wallet)
      const orderResponse = await fetch('/api/payment/create-razorpay-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: chargeNow, // base (after wallet/coupon) + add-ons due now
          bookingId: bookingData.id,
          tripId: trip.id,
        }),
      });

      const orderData = await orderResponse.json();

      if (!orderResponse.ok) {
        throw new Error(orderData.error || 'Failed to create payment order');
      }

      // Load Razorpay script dynamically
      razorpayPaymentCompletedRef.current = false;
      clearPaymentTimeout();

      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = () => {
        const options = {
          key: orderData.keyId,
          amount: orderData.amount,
          currency: orderData.currency,
          name: 'Ghumakkars',
          description: `Booking for ${trip.title}`,
          order_id: orderData.orderId,
          handler: async function (response: any) {
            clearPaymentTimeout();
            razorpayPaymentCompletedRef.current = true;
            try {
              const verifyResponse = await fetch('/api/payment/verify-razorpay-payment', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_signature: response.razorpay_signature,
                  bookingId: bookingData.id,
                }),
              });

              const verifyData = await verifyResponse.json().catch(() => ({}));

              if (!verifyResponse.ok) {
                throw new Error(verifyData.error || 'Payment verification failed');
              }

              // (The server sends the confirmation email/WhatsApp.)
              setPaymentOverlay('idle');
              setProcessingRazorpay(false);
              showToast(
                paymentMethod === 'seat_lock'
                  ? 'Payment successful! Your seat is locked.'
                  : 'Payment successful! Your booking is confirmed.',
                'success'
              );
              clearDraft();
              router.push(`/booking-success/${bookingData.id}`);
            } catch (error: any) {
              // Razorpay already took the money, so never ask the customer to pay
              // again. The webhook confirms the booking in the background; send
              // them to the booking page, which shows the real status.
              console.error('Payment verification error:', error);
              reportClientError({
                category: 'payment',
                process: 'Verify Razorpay payment (browser)',
                message: error?.message || 'Payment verification failed',
                bookingId: bookingData.id,
                details: { razorpay_payment_id: response?.razorpay_payment_id, razorpay_order_id: response?.razorpay_order_id },
              });
              setPaymentOverlay('idle');
              setProcessingRazorpay(false);
              showToast('Payment received. We are confirming your booking, this can take a minute.', 'info');
              clearDraft();
              router.push(`/booking-success/${bookingData.id}`);
            }
          },
          prefill: {
            name: primaryName,
            email: primaryEmail,
            contact: primaryPhone,
          },
          theme: {
            color: '#7c3aed',
          },
          modal: {
            ondismiss: function () {
              clearPaymentTimeout();
              setProcessingRazorpay(false);
              setPaymentOverlay('idle');
              if (!razorpayPaymentCompletedRef.current) {
                // Ask the server before telling the customer anything: the
                // payment may have gone through in their UPI app.
                abandonRazorpayBooking(bookingData.id).then((paid) => {
                  if (paid) {
                    showToast('Payment received! Your booking is confirmed.', 'success');
                    clearDraft();
                    router.push(`/booking-success/${bookingData.id}`);
                  } else {
                    showToast('Payment not completed. If money was deducted, it will show on your booking within a few minutes.', 'error');
                  }
                });
              }
            },
          },
        };

        const razorpay = new (window as any).Razorpay(options);
        razorpay.open();
        setPaymentOverlay('processing');

        // No client-side timeout: a UPI payment can still be going through while
        // the window is open. Closing the window cancels the booking; checkouts
        // left open are cancelled by the server after 30 minutes if unpaid.

        razorpay.on('payment.failed', function (response: any) {
          const rzpError = response?.error || {};
          reportClientError({
            category: 'payment',
            process: 'Razorpay checkout',
            message: rzpError.description || 'Payment failed',
            code: rzpError.code,
            bookingId: bookingData.id,
            details: {
              reason: rzpError.reason,
              source: rzpError.source,
              step: rzpError.step,
              amount: chargeNow,
              razorpay_payment_id: rzpError.metadata?.payment_id,
              razorpay_order_id: rzpError.metadata?.order_id,
            },
          });
          // Razorpay keeps its window open so the customer can retry with
          // another method, so don't cancel the booking here. Closing the window
          // (ondismiss) cancels it if nothing was paid.
          showToast('Payment failed. You can try again or use another method.', 'error');
        });
      };
      script.onerror = () => {
        reportClientError({
          category: 'payment',
          process: 'Load Razorpay checkout',
          message: 'Razorpay checkout script failed to load (network, ad blocker or firewall)',
          bookingId: bookingData.id,
        });
        abandonRazorpayBooking(bookingData.id);
        setPaymentOverlay('idle');
        setProcessingRazorpay(false);
        showToast('Could not open the payment window. Check your connection or ad blocker and try again.', 'error');
      };
      pendingBookingId = null; // from here, ondismiss / onerror handle cleanup
      document.body.appendChild(script);
    } catch (error: any) {
      console.error('Razorpay payment error:', error);
      if (pendingBookingId) abandonRazorpayBooking(pendingBookingId);
      setPaymentOverlay('idle');
      setError(error.message || 'Failed to initiate payment');
      setProcessingRazorpay(false);
      showToast(error?.message || 'Failed to initiate payment.', 'error');
    }
  };

  const handleCashPaymentConfirm = async () => {
    setShowCashConfirm(false);
    if (!trip || !user) return;
    if (paymentSettings.allowCashPayment === false) {
      setError('Pay in Person is currently not available. Please choose another payment option.');
      return;
    }

    if (applyingCoupon || (couponApplied && couponApplied.basis !== couponBasis)) return;
    setSubmitting(true);
    setError('');

    try {
      const totalPassengers = 1 + passengers.length;
      const basePrice = getBasePrice();
      const couponDiscount = couponApplied ? couponApplied.discount_amount : 0;
      const amountToPayNowBeforeWallet = getAmountToPayBeforeWallet();
      
      // The server checks the balance and debits the wallet when it creates the booking.
      const walletAmountUsed = (useWallet && walletAmount > 0)
        ? Math.min(walletAmount, walletBalance, amountToPayNowBeforeWallet)
        : 0;

      // Calculate final amount after wallet
      const finalAmount = Math.max(0, amountToPayNowBeforeWallet - walletAmountUsed);

      const allPassengers = buildPassengerList();

      const cashBookingPayload = {
        trip_id: trip.id,
        number_of_participants: totalPassengers,
        total_price: basePrice,
        final_amount: finalAmount,
        coupon_code: couponApplied?.coupon?.code || null,
        coupon_discount: couponDiscount,
        wallet_amount_used: walletAmountUsed,
        primary_passenger_name: primaryName,
        primary_passenger_email: primaryEmail,
        primary_passenger_phone: primaryPhone.replace(/\D/g, ''),
        primary_passenger_gender: primaryGender,
        primary_passenger_age: parseInt(primaryAge),
        emergency_contact_name: emergencyContactName,
        emergency_contact_phone: emergencyContactPhone.replace(/\D/g, ''),
        aadhaar_id: aadhaarId || null,
        passengers: allPassengers,
        addon_selections: hasAddons ? addonSelections : [],
        addons_total: hasAddons ? addonsTotalClient : 0,
        payment_method: paymentMethod === 'seat_lock' ? 'seat_lock' : 'full',
        payment_mode: 'cash',
        payment_status: 'cash_pending',
        booking_status: 'pending',
        amount_paid: 0,
        reference_id: null,
        departure_date: trip.is_recurring ? departureDate : null,
        pickup_point: pickupPoint || null,
      };

      const cashBookingRes = await createBooking({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cashBookingPayload),
      });
      const bookingData = await cashBookingRes.json();
      if (!cashBookingRes.ok) {
        throw new Error(bookingData.error || 'Failed to create booking');
      }
      if (Number(bookingData.wallet_amount_used) > 0) {
        setWalletBalance((b) => Math.max(0, b - Number(bookingData.wallet_amount_used)));
      }

      // (The server sends the "booking received" email/WhatsApp + admin alert.)
      showToast('Booking created! Admin will contact you to collect payment and confirm.', 'success');
      clearDraft();
      router.push(`/booking-success/${bookingData.id}`);
    } catch (error: any) {
      console.error('Error creating cash payment booking:', error);
      setError(error.message || 'Failed to create booking');
      showToast(error?.message || 'Failed to create booking.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCashPayment = () => {
    if (!trip || !user) return;
    if (paymentSettings.allowCashPayment === false) {
      setError('Pay in Person is currently not available. Please choose another payment option.');
      return;
    }
    // Ensure every data-entry step (passenger, customize, id) is valid first.
    for (const k of stepKeys) {
      if (k === 'payment') break;
      if (!validateStep(stepIndexOf(k))) { setCurrentStep(stepIndexOf(k)); return; }
    }
    setShowCashConfirm(true);
  };

  const addPassenger = () => {
    setPassengers([...passengers, { name: '', phone: '', age: '', gender: '', aadhaar_id: '', pid: makePid() }]);
  };

  const removePassenger = (index: number) => {
    setPassengers(passengers.filter((_, i) => i !== index));
  };

  const updatePassenger = (index: number, field: keyof Passenger, value: string) => {
    const updated = [...passengers];
    updated[index] = { ...updated[index], [field]: value };
    setPassengers(updated);
  };


  const validateCustomize = (): boolean => {
    setError('');
    if (!hasAddons) return true;
    const pids = paxList.map((p) => p.pid);
    const ctx = { paxCount: pids.length, tripDurationDays: trip?.duration_days || 1 };
    const withReq = withRequiredSelections(addons, addonSelections, pids);
    for (const s of withReq) {
      const a = addons.find((x) => x.id === s.addon_id);
      if (!a) continue;
      const err = validateSelection(a, s, ctx);
      if (err) { setError(err); return false; }
    }
    const byId: Record<string, TripAddon> = {};
    addons.forEach((a) => { byId[a.id] = a; });
    const conflict = validateRoomUpgradeConflicts(withReq, byId);
    if (conflict) { setError(conflict); return false; }
    return true;
  };

  // Show an error and remember which field caused it (it gets a red outline,
  // the screen scrolls to it, and the phone gives a short buzz).
  const fail = (msg: string, field = ''): false => {
    setError(msg);
    setErrField(field);
    setErrTick((t) => t + 1);
    haptic('error');
    return false;
  };
  // Editing the field that failed clears its error.
  const clearErr = () => { if (errField) { setErrField(''); setError(''); } };
  const ed = <T,>(fn: (v: T) => void) => (v: T) => { fn(v); clearErr(); };
  const isPhone = (v: string) => /^\d{10}$/.test(v.replace(/\D/g, ''));
  const badAge = (v: string) => parseInt(v) < 1 || parseInt(v) > 120;

  const validateStep = (step: number): boolean => {
    setError('');
    setErrField('');
    const key = stepKeys[step - 1];
    if (key === 'payment' && showPaymentDetails) {
      // Don't validate payment step while showing payment details — that happens on submit.
      return true;
    }
    switch (key) {
      case 'passenger': {
        if (trip?.is_recurring && (!departureDate || !tripDepartures(trip).includes(departureDate))) {
          if (departureDate) setDepartureDate('');
          return fail('Please choose a departure date for this trip', 'departure');
        }
        if (trip?.pickup_points && trip.pickup_points.length > 0 && (!pickupPoint || !trip.pickup_points.includes(pickupPoint))) {
          if (pickupPoint) setPickupPoint('');
          return fail('Please choose a pickup point', 'pickup');
        }
        const missing = !primaryName ? 'name' : !primaryEmail ? 'email' : !primaryPhone ? 'phone' : !primaryGender ? 'gender' : !primaryAge ? 'age' : '';
        if (missing) return fail('Please fill in all primary passenger details', missing);
        if (!/^\S+@\S+\.\S+$/.test(primaryEmail.trim())) return fail('Please enter a valid email address', 'email');
        if (!isPhone(primaryPhone)) return fail('Please enter a valid 10-digit phone number', 'phone');
        if (badAge(primaryAge)) return fail('Please enter a valid age', 'age');
        if (!emergencyContactName) return fail('Please provide emergency contact details', 'ecName');
        if (!emergencyContactPhone) return fail('Please provide emergency contact details', 'ecPhone');
        if (!isPhone(emergencyContactPhone)) return fail('Please enter a valid 10-digit emergency contact number', 'ecPhone');
        // Validate additional passengers
        for (let i = 0; i < passengers.length; i++) {
          const p = passengers[i];
          const m = !p.name ? 'name' : !p.phone ? 'phone' : !p.gender ? 'gender' : !p.age ? 'age' : '';
          if (m) return fail(`Please fill in all details for passenger ${i + 2}`, `pax${i}-${m}`);
          if (!isPhone(p.phone)) return fail(`Please enter a valid phone number for passenger ${i + 2}`, `pax${i}-phone`);
          if (badAge(p.age)) return fail(`Please enter a valid age for passenger ${i + 2}`, `pax${i}-age`);
        }
        return true;
      }
      case 'customize': {
        const ok = validateCustomize();
        if (!ok) { setErrTick((t) => t + 1); haptic('error'); }
        return ok;
      }
      case 'id':
        // Aadhaar is optional, but if entered it must be a valid 12-digit number.
        if (aadhaarId && aadhaarId.replace(/\D/g, '').length !== 12) {
          return fail('Please enter a valid 12-digit Aadhaar number', 'aadhaar');
        }
        return true;
      case 'payment':
        if (!transactionId.trim()) return fail('Please enter your transaction ID', 'utr');
        if (transactionId.trim().length < 5) return fail('Please enter a valid transaction ID', 'utr');
        return true;
      default:
        return true;
    }
  };

  // ── Step history: each step is its own browser-history entry, so the phone's
  //    back button / swipe-back moves between steps instead of leaving checkout.
  const pushScreen = (step: number, upi = false) => {
    try { window.history.pushState({ bkStep: step, bkUpi: upi }, ''); } catch { /* ignore */ }
  };
  const onOurEntry = () => typeof window !== 'undefined' && typeof window.history.state?.bkStep === 'number';

  const nextStep = () => {
    if (validateStep(currentStep)) {
      if (currentStep < totalSteps) {
        setCurrentStep(currentStep + 1);
        pushScreen(currentStep + 1);
        haptic('tap');
        scrollTopNow();
      }
    }
  };

  const openUpiDetails = () => {
    setShowPaymentDetails(true);
    pushScreen(currentStep, true);
    haptic('tap');
    scrollTopNow();
  };

  const prevStep = () => {
    // Prefer real history so the browser stack stays in step with the screens.
    if (onOurEntry() && (window.history.state.bkStep > 1 || window.history.state.bkUpi)) {
      window.history.back();
      return;
    }
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
      setShowPaymentDetails(false);
      scrollTopNow();
    }
  };

  // Same rule the server checks (lib/early-bird.ts). A date can have its own price.
  const priceOn = (date?: string | null): number => (trip ? effectivePerPersonPrice(trip, date) : 0);
  const isEarlyBirdActive = (): boolean => !!trip && priceOn(departureDate) < listPriceOn(trip, departureDate);
  // Until a date is picked, the lowest price.
  const prices = trip ? priceRange(trip, priceOn) : { from: 0, varies: false };
  const fromPrice = prices.varies && !departureDate;
  const getEffectivePrice = (): number => (fromPrice ? prices.from : priceOn(departureDate));

  const getBasePrice = () => {
    if (!trip) return 0;
    const totalPassengers = 1 + passengers.length;
    return inrAmount(getEffectivePrice() * totalPassengers);
  };

  const couponBasis = JSON.stringify([trip?.id, departureDate, passengers.length, getBasePrice()]);
  useEffect(() => {
    if (couponApplied && couponApplied.basis !== couponBasis && !applyingCoupon) {
      void handleApplyCoupon();
    }
  }, [couponBasis, couponApplied, applyingCoupon]);

  const getAmountToPayBeforeWallet = () => {
    if (!trip) return 0;
    const totalPassengers = 1 + passengers.length;
    const fullPrice = getBasePrice();
    let finalFullPrice = fullPrice;
    if (couponApplied) {
      finalFullPrice = Math.max(0, fullPrice - couponApplied.discount_amount);
    }
    if (paymentMethod === 'seat_lock' && trip.seat_lock_price) {
      return inrAmount(Math.min(trip.seat_lock_price * totalPassengers, finalFullPrice));
    }
    return inrAmount(finalFullPrice);
  };

  const calculateTotalPrice = () => {
    let finalAmount = getAmountToPayBeforeWallet();
    if (useWallet && walletAmount > 0) {
      finalAmount = Math.max(0, finalAmount - walletAmount);
    }
    return inrAmount(finalAmount);
  };

  // Add-ons collected NOW: full-pay collects them; seat-lock rolls them into the
  // remaining balance (Due Later). getPayableNow() is the true amount charged today.
  const getAddonsNow = () => (hasAddons && paymentMethod !== 'seat_lock' ? addonsTotalClient : 0);
  const getPayableNow = () => calculateTotalPrice() + getAddonsNow();

  const handleSubmit = async () => {
    if (!validateStep(currentStep) || !trip || !user) return;

    if (applyingCoupon || (couponApplied && couponApplied.basis !== couponBasis)) return;
    setSubmitting(true);
    setError('');

    try {
      const totalPassengers = 1 + passengers.length;
      const totalPrice = calculateTotalPrice();

      // Prepare passengers array (with stable pids)
      const allPassengers = buildPassengerList();

      // Get base price and calculate final amount
      const basePrice = getBasePrice();
      const couponDiscount = couponApplied ? couponApplied.discount_amount : 0;
      
      // Calculate amount to pay before wallet
      const amountToPayNowBeforeWallet = getAmountToPayBeforeWallet();
      
      // The server checks the balance and debits the wallet when it creates the booking.
      const walletAmountUsed = (useWallet && walletAmount > 0)
        ? Math.min(walletAmount, walletBalance, amountToPayNowBeforeWallet)
        : 0;

      // Calculate final amount after wallet
      const finalAmount = Math.max(0, amountToPayNowBeforeWallet - walletAmountUsed);

      // Add-ons: full-pay collects them now; seat-lock rolls them into the balance.
      const addonsTotal = hasAddons ? addonsTotalClient : 0;
      const selectedManualMethod = (paymentSettings.manualMethods || []).find((m) => m.id === selectedManualMethodId) || paymentSettings.manualMethods?.[0];
      if (!selectedManualMethod) {
        setError('Manual payment is not available. Please choose another payment option.');
        setSubmitting(false);
        return;
      }
      // Create the booking through the server so prices, coupon, wallet and
      // status are all validated there (the browser never writes bookings directly).
      // The server also saves add-ons, the payment reference and coupon usage.
      const manualBookingRes = await createBooking({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trip_id: trip.id,
          number_of_participants: totalPassengers,
          total_price: basePrice, // Base price before coupon
          final_amount: finalAmount, // Base amount due now (excludes add-ons)
          addons_total: addonsTotal,
          addon_selections: hasAddons ? addonSelections : [],
          coupon_code: couponApplied?.coupon?.code || null,
          coupon_discount: couponDiscount,
          wallet_amount_used: walletAmountUsed,
          primary_passenger_name: primaryName,
          primary_passenger_email: primaryEmail,
          primary_passenger_phone: primaryPhone.replace(/\D/g, ''),
          primary_passenger_gender: primaryGender,
          primary_passenger_age: parseInt(primaryAge),
          emergency_contact_name: emergencyContactName,
          emergency_contact_phone: emergencyContactPhone.replace(/\D/g, ''),
          aadhaar_id: aadhaarId || null,
          passengers: allPassengers,
          payment_method: paymentMethod === 'seat_lock' ? 'seat_lock' : 'full',
          payment_mode: 'manual',
          reference_id: transactionId.trim(),
          manual_payment_method_id: selectedManualMethod.id,
          departure_date: trip.is_recurring ? departureDate : null,
          pickup_point: pickupPoint || null,
        }),
      });
      const bookingData = await manualBookingRes.json();
      if (!manualBookingRes.ok) {
        throw new Error(bookingData.error || 'Failed to create booking');
      }
      if (Number(bookingData.wallet_amount_used) > 0) {
        setWalletBalance((b) => Math.max(0, b - Number(bookingData.wallet_amount_used)));
      }

      // (The server sends the "booking received" email/WhatsApp + admin alert.)

      // Update trip participants count (but don't increment until payment is verified)
      // We'll do this when admin confirms payment

      clearDraft();
      router.push(`/booking-success/${bookingData.id}`);
    } catch (err: any) {
      console.error('Error creating booking:', err);
      setError(err.message || 'Failed to create booking. Please try again.');
      showToast(err?.message || 'Failed to create booking. Please try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  // ── App-shell side effects (must run before any early return) ──

  // The balance is due some days before they leave, or by the day itself when they book later than that.
  const dueDays = resolveDueDays(trip?.payment_due_days_before, paymentSettings.dueDaysBefore);
  const dueKnown = trip?.payment_due_days_before != null || paymentSettings.dueDaysBefore != null;
  const balanceDue = dueKnown ? balanceDueOn(leavesOn, dueDays) : '';

  // Seat lock is only offered when the (discounted) total is more than the
  // seat-lock amount — switch back to full payment when it no longer applies.
  useEffect(() => {
    if (!trip || paymentMethod !== 'seat_lock') return;
    const seat = (trip.seat_lock_price || 0) * (1 + passengers.length);
    const discounted = Math.max(0, getBasePrice() - (couponApplied ? couponApplied.discount_amount : 0));
    if (!trip.seat_lock_price || discounted <= seat) setPaymentMethod('full');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip, paymentMethod, passengers.length, couponApplied]);

  // Bring a new error into view: the field that failed (focused, so the user
  // can fix it straight away), otherwise the banner under the app bar.
  useEffect(() => {
    if (!error || typeof window === 'undefined') return;
    const el = errField ? document.getElementById(`bk-${errField}`) : null;
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const input = el.matches('input,select,button') ? el : el.querySelector('input,select,button');
      // Focus without a second jump; skip on touch so the keyboard doesn't pop
      // up for dates / pickup buttons.
      if (input && !(input as HTMLElement).matches('button')) (input as HTMLElement).focus({ preventScroll: true });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error, errTick]);

  // Step history: tag the entry we arrived on as step 1, then follow the
  // browser's back / forward buttons between steps.
  useEffect(() => {
    if (!trip) return;
    if (!onOurEntry()) {
      try { window.history.replaceState({ ...(window.history.state || {}), bkStep: 1, bkUpi: false }, ''); } catch { /* ignore */ }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip?.id]);
  const stepRef = useRef(currentStep);
  stepRef.current = currentStep;
  const validateRef = useRef(validateStep);
  validateRef.current = validateStep;
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const target = e.state?.bkStep;
      if (typeof target !== 'number') return; // left the checkout — Next handles it
      setSeatLockModal(false); setShowCashConfirm(false); setPickupOpen(false); setPriceOpen(false);
      // Going forward again (browser ▶): re-check each step on the way.
      let dest = Math.min(Math.max(target, 1), totalSteps);
      for (let st = stepRef.current; st < dest; st++) {
        if (!validateRef.current(st)) { dest = st; break; }
      }
      setCurrentStep(dest);
      setShowPaymentDetails(dest === target && !!e.state?.bkUpi);
      scrollTopNow();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [totalSteps]);

  // Hide the bottom action bar while the on-screen keyboard is up, so it never
  // floats over the field being typed in.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia('(pointer: coarse)').matches) return;
    const isTyping = () => {
      const a = document.activeElement as HTMLElement | null;
      if (!a) return false;
      if (a.tagName === 'TEXTAREA') return true;
      if (a.tagName !== 'INPUT') return false;
      return !['checkbox', 'radio', 'button', 'submit', 'range', 'color', 'file'].includes((a as HTMLInputElement).type);
    };
    let t: ReturnType<typeof setTimeout> | null = null;
    const update = () => {
      if (t) clearTimeout(t);
      // focusout fires before the next focusin when hopping fields — wait a beat.
      t = setTimeout(() => setKbOpen(isTyping()), 60);
    };
    document.addEventListener('focusin', update);
    document.addEventListener('focusout', update);
    return () => {
      if (t) clearTimeout(t);
      document.removeEventListener('focusin', update);
      document.removeEventListener('focusout', update);
    };
  }, []);

  // Lock the page behind open sheets / overlays so it can't scroll underneath.
  const anySheetOpen = seatLockModal || showCashConfirm || pickupOpen || priceOpen || paymentOverlay !== 'idle';
  useEffect(() => {
    if (!anySheetOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [anySheetOpen]);

  if (loading || bookingsClosed) {
    return <BookTripSkeleton />;
  }

  if (!trip) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center px-6 bg-[#F6F5FB]">
        <div className="text-center">
          <p className="text-gray-600 mb-4">Trip not found</p>
          <Link href="/trips" className="text-purple-600 font-semibold hover:underline">Back to Trips</Link>
        </div>
      </div>
    );
  }

  const totalPassengers = 1 + passengers.length;
  // If max_participants is null/0 → unlimited seats mode
  const seatLimit = seatLimitOn(trip, departureDate);
  const unlimitedSeats = !seatLimit;
  // The limit is per departure, so a trip with several dates has seats once a date is chosen.
  const seatsOn = (date: string) => seatsLeftOn({ ...trip, seats_taken: seatsTaken }, date) ?? Infinity;
  const availableSpots = unlimitedSeats ? Infinity
    : trip.is_recurring ? (departureDate ? seatsOn(departureDate) : Infinity)
      : Math.max(0, trip.max_participants - trip.current_participants);
  const canBook = unlimitedSeats || availableSpots >= totalPassengers;
  const selectedManualMethod = (paymentSettings.manualMethods || []).find((m) => m.id === selectedManualMethodId) || paymentSettings.manualMethods?.[0];

  // Ways to pay that are switched on in admin settings, in display order.
  const payOptions: PayVia[] = [
    ...(paymentMode === 'razorpay' || paymentMode === 'both' ? (['online'] as PayVia[]) : []),
    ...((paymentMode === 'manual' || paymentMode === 'both') && (paymentSettings.manualMethods || []).length ? (['upi'] as PayVia[]) : []),
    ...(paymentSettings.allowCashPayment !== false ? (['cash'] as PayVia[]) : []),
  ];
  const activePay: PayVia | undefined = payVia && payOptions.includes(payVia) ? payVia : payOptions[0];

  const inUpiDetails = stepKey === 'payment' && showPaymentDetails && (paymentMode === 'manual' || paymentMode === 'both');
  const headerTitle = inUpiDetails ? 'Pay by UPI' : STEP_SHORT[stepKey];
  const busy = paymentOverlay !== 'idle';

  const goBack = () => {
    if (inUpiDetails || currentStep > 1) {
      if (onOurEntry() && (window.history.state.bkStep > 1 || window.history.state.bkUpi)) { window.history.back(); return; }
      if (inUpiDetails) { setShowPaymentDetails(false); scrollTopNow(); return; }
      prevStep(); return;
    }
    router.push(`/trips/${params.id}`);
  };

  // ── Bottom action bar: what it shows and does on each screen ──
  let bar: { caption: string; amount: number | null; label: React.ReactNode; onClick: () => void; disabled?: boolean } | null = null;
  if (stepKey === 'passenger') {
    bar = {
      caption: `${fromPrice ? 'Trip total from' : 'Trip total'} · ${totalPassengers} ${totalPassengers === 1 ? 'traveller' : 'travellers'}`,
      amount: getBasePrice(),
      label: <>Continue <ArrowRight className="w-4 h-4" /></>,
      onClick: nextStep,
      disabled: !canBook,
    };
  } else if (stepKey === 'customize') {
    bar = {
      caption: addonsTotalClient > 0 ? 'Add-ons selected' : 'No add-ons yet',
      amount: addonsTotalClient,
      label: <>Continue <ArrowRight className="w-4 h-4" /></>,
      onClick: nextStep,
    };
  } else if (stepKey === 'id') {
    bar = {
      caption: `${fromPrice ? 'Trip total from' : 'Trip total'} · ${totalPassengers} ${totalPassengers === 1 ? 'traveller' : 'travellers'}`,
      amount: getBasePrice() + (hasAddons ? addonsTotalClient : 0),
      label: <>Go to payment <ArrowRight className="w-4 h-4" /></>,
      onClick: nextStep,
    };
  } else if (inUpiDetails) {
    bar = {
      caption: 'Amount to pay',
      amount: getPayableNow(),
      label: submitting
        ? <><span className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" />Submitting…</>
        : <><Save className="h-4 w-4" />Submit booking</>,
      onClick: handleSubmit,
      disabled: submitting || !transactionId.trim(),
    };
  } else if (stepKey === 'payment') {
    const payNow = getPayableNow();
    const caption = paymentMethod === 'seat_lock' ? 'Paying today' : 'Total to pay';
    if (activePay === 'online') {
      bar = {
        caption, amount: payNow,
        label: payNow < 1
          ? <><CheckCircle className="h-4 w-4" />Confirm booking</>
          : <><Lock className="h-4 w-4" />Pay ₹{payNow.toLocaleString('en-IN')}</>,
        onClick: handleRazorpayPayment,
        disabled: processingRazorpay || busy,
      };
    } else if (activePay === 'upi') {
      bar = {
        caption, amount: payNow,
        label: <>Continue to UPI <ArrowRight className="w-4 h-4" /></>,
        onClick: openUpiDetails,
        disabled: busy,
      };
    } else if (activePay === 'cash') {
      bar = {
        caption, amount: payNow,
        label: submitting
          ? <><span className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" />Creating booking…</>
          : <><IndianRupee className="h-4 w-4 shrink-0" />Confirm booking</>,
        onClick: handleCashPayment,
        disabled: submitting || busy,
      };
    }
  }

  // Content width per screen; the app bar and bottom bar line up with it.
  // Phones/tablets: one centred column sized per screen. Desktop (lg): a wide
  // two-column layout (form + sticky booking summary) for every step.
  const widthClass = (
    stepKey === 'passenger' ? 'max-w-[680px]'
      : stepKey === 'id' ? 'max-w-[560px]'
      : inUpiDetails ? 'max-w-[520px]'
      : 'max-w-5xl'
  ) + ' lg:max-w-6xl';
  const sideTotal = stepKey === 'payment' ? getPayableNow() : getBasePrice() + (hasAddons ? addonsTotalClient : 0);
  const sideTotalLabel = stepKey === 'payment' ? (paymentMethod === 'seat_lock' ? 'Paying today' : 'Total to pay') : 'Trip total';

  const PAY_META: Record<PayVia, { Icon: React.ElementType; title: string; sub: string }> = {
    online: { Icon: CreditCard, title: 'Pay online', sub: 'UPI apps, cards & net banking · instant confirmation' },
    upi: { Icon: QrCode, title: 'UPI / QR transfer', sub: 'Pay to our UPI ID, then enter the reference number' },
    cash: { Icon: IndianRupee, title: 'Pay in person', sub: 'Our team contacts you to collect payment' },
  };

  const tripDateLabel = (() => {
    const d = trip.is_recurring ? departureDate : trip.start_date;
    if (!d) return trip.is_recurring ? 'Pick a date' : '';
    try { return formatDeparture(String(d).slice(0, 10), { weekday: 'short', day: 'numeric', month: 'short' }); } catch { return ''; }
  })();

  // Price lines shared by the order summary and the bottom-bar breakdown sheet.
  const couponOff = couponApplied ? Number(couponApplied.discount_amount) || 0 : 0;
  const dueLater = paymentMethod === 'seat_lock' && trip.seat_lock_price
    ? Math.max(0, (getBasePrice() - couponOff) - getAmountToPayBeforeWallet()) + (hasAddons ? addonsTotalClient : 0)
    : 0;
  const priceRows = (
    <div className="space-y-3 text-sm">
      <SummaryRow label={`${fromPrice ? 'Base fare from' : 'Base fare'} · ₹${getEffectivePrice().toLocaleString('en-IN')} × ${totalPassengers}`} value={`₹${getBasePrice().toLocaleString('en-IN')}`} />
      {hasAddons && addonsTotalClient > 0 && <SummaryRow label={<><Sparkles className="w-3 h-3 text-[#7C3AED]" />Add-ons &amp; upgrades</>} value={`₹${addonsTotalClient.toLocaleString('en-IN')}`} />}
      {couponApplied && <SummaryRow tone="good" label={<><Tag className="w-3 h-3" />Discount{couponApplied.coupon?.code ? ` (${couponApplied.coupon.code})` : ''}</>} value={`−₹${couponOff.toLocaleString('en-IN')}`} />}
      {useWallet && walletAmount > 0 && <SummaryRow tone="good" label="Wallet used" value={`−₹${walletAmount.toLocaleString('en-IN')}`} />}
      {dueLater > 0 && <SummaryRow tone="warn" label="Due later (before departure)" value={`₹${dueLater.toLocaleString('en-IN')}`} />}
    </div>
  );

  const pickupFiltered = (trip.pickup_points || []).filter((c) => c.toLowerCase().includes(pickupSearch.toLowerCase()));

  return (
    <div className="bk-app relative min-h-[100dvh] overflow-x-clip -mb-16 md:mb-0" style={{ background: '#F6F5FB' }}>
      {/* ───────── App bar ───────── */}
      <header className="bk-safe-top fixed top-0 inset-x-0 z-40 bg-white/90 backdrop-blur-xl" style={{ borderBottom: '1px solid rgba(15,23,42,0.06)' }}>
        {/* Desktop bar: brand · labelled steps · exit */}
        <div className={`bk-safe-x ${widthClass} mx-auto h-16 hidden lg:grid grid-cols-[minmax(max-content,1fr)_auto_minmax(max-content,1fr)] items-center gap-4`}>
          <div className="flex items-center gap-3 justify-self-start">
            <button type="button" onClick={goBack} aria-label="Go back"
              className="w-10 h-10 shrink-0 rounded-full flex items-center justify-center text-[#0F172A] border border-[#E2E8F0] hover:bg-slate-50 transition-colors">
              <ArrowLeft className="w-[18px] h-[18px]" />
            </button>
            <Link href="/" aria-label="Ghumakkars home" className="shrink-0"><BrandWordmark className="h-5" /></Link>
          </div>
          <ol className="flex items-center justify-center gap-1" aria-label="Booking steps">
            {stepKeys.map((k, i) => {
              const n = i + 1;
              const done = currentStep > n;
              const active = currentStep === n;
              return (
                <li key={k} className="flex items-center gap-1" aria-current={active ? 'step' : undefined}>
                  <span className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center shrink-0 transition-colors ${done ? 'bg-emerald-500 text-white' : active ? 'text-white' : 'bg-slate-100 text-slate-400'}`}
                    style={active ? { background: PURPLE_GRAD, boxShadow: '0 4px 12px rgba(124,58,237,0.35)' } : undefined}>
                    {done ? <Check className="w-3.5 h-3.5" strokeWidth={3} /> : n}
                  </span>
                  <span className={`ml-1 text-[13px] font-semibold whitespace-nowrap ${active ? 'text-[#0F172A]' : `hidden xl:inline ${done ? 'text-emerald-600' : 'text-slate-400'}`}`}>{STEP_SHORT[k]}</span>
                  {i < stepKeys.length - 1 && <span className={`w-6 xl:w-8 h-px mx-1.5 ${done ? 'bg-emerald-400' : 'bg-slate-200'}`} />}
                </li>
              );
            })}
          </ol>
          <div className="flex justify-self-end">
            <Link href={`/trips/${params.id}`}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full text-sm font-semibold text-[#64748B] border border-[#E2E8F0] hover:text-red-600 hover:border-red-200 hover:bg-red-50 transition-colors">
              <X className="w-4 h-4" /> Exit
            </Link>
          </div>
        </div>

        {/* Phone / tablet app bar */}
        <div className={`bk-safe-x ${widthClass} mx-auto h-12 sm:h-14 flex lg:hidden items-center gap-2`}>
          <button type="button" onClick={goBack} aria-label="Go back"
            className="no-min-touch -ml-2 w-10 h-10 shrink-0 rounded-full flex items-center justify-center text-[#0F172A] hover:bg-slate-100 active:bg-slate-200 transition-colors">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex-1 min-w-0 text-center">
            <p className="text-sm sm:text-[15px] font-bold text-[#0F172A] leading-tight truncate">{trip.title}</p>
            <p className="text-[11px] font-medium text-[#7C3AED] leading-tight truncate mt-0.5">
              Step {currentStep} of {totalSteps} · {headerTitle}
            </p>
          </div>
          <Link href={`/trips/${params.id}`} aria-label="Cancel booking"
            className="no-min-touch -mr-2 w-10 h-10 shrink-0 rounded-full flex items-center justify-center text-[#64748B] hover:bg-slate-100 hover:text-red-500 active:bg-slate-200 transition-colors">
            <X className="w-5 h-5" />
          </Link>
        </div>
        {/* Segmented progress */}
        <div className={`bk-safe-x ${widthClass} mx-auto pb-2 flex lg:hidden gap-1`} aria-hidden="true">
          {stepKeys.map((k, i) => (
            <span key={k} className="h-1 flex-1 rounded-full overflow-hidden bg-[#E9E5F5]">
              <span className="block h-full rounded-full transition-all duration-500 ease-out"
                style={{ width: currentStep > i ? '100%' : '0%', background: PURPLE_GRAD }} />
            </span>
          ))}
        </div>
      </header>

      {/* Toast — just under the app bar so it never sits behind the action bar */}
      {toast && (
        <div className="bk-toast-wrap fixed inset-x-0 z-[70] flex justify-center pointer-events-none px-4">
          <div
            role="alert"
            className={`bk-step-in pointer-events-auto w-full max-w-md rounded-2xl shadow-xl border px-4 py-3 flex items-center justify-between gap-3 ${
              toast.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : toast.type === 'error'
                ? 'bg-red-50 border-red-200 text-red-800'
                : 'bg-sky-50 border-sky-200 text-sky-800'
            }`}
          >
            <p className="text-sm font-medium flex-1 min-w-0 break-words">{toast.message}</p>
            <button type="button" onClick={() => setToast(null)} className="no-min-touch p-1 rounded-lg opacity-70 hover:opacity-100 transition-opacity shrink-0" aria-label="Dismiss">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Payment overlay — while Razorpay is preparing or open */}
      {paymentOverlay !== 'idle' && (
        <div className="bk-backdrop fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm px-6">
          <div className="bk-sheet bg-white rounded-3xl shadow-2xl p-8 w-full max-w-sm text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-4 border-purple-200 border-t-purple-700 mx-auto mb-4" />
            <p className="text-gray-900 font-semibold text-lg">
              {paymentOverlay === 'preparing' ? 'Preparing payment…' : 'Complete payment in the window'}
            </p>
            <p className="text-gray-500 text-sm mt-1">
              {paymentOverlay === 'preparing' ? 'Do not close this page.' : 'You can close this overlay after paying.'}
            </p>
          </div>
        </div>
      )}

      {/* Seat-lock agreement sheet */}
      {seatLockModal && (() => {
        const net = Math.max(0, getBasePrice() - (couponApplied ? couponApplied.discount_amount : 0));
        const lockNow = Math.min((trip?.seat_lock_price || 0) * totalPassengers, net);
        const remaining = Math.max(0, net - lockNow) + (hasAddons ? addonsTotalClient : 0);
        return (
          <Sheet onClose={() => setSeatLockModal(false)} labelledBy="seatlock-title">
            <div className="w-12 h-12 rounded-2xl flex items-center justify-center mb-4" style={{ background: '#fffbeb', border: '1px solid #fde68a' }}>
              <AlertCircle className="w-6 h-6 text-amber-500" />
            </div>
            <h3 id="seatlock-title" className="text-lg font-bold text-[#0F172A] mb-2">Before you lock your seat</h3>
            <div className="text-sm text-[#64748B] space-y-2.5 mb-6">
              <p>You&apos;ll pay <strong className="text-[#0F172A]">₹{lockNow.toLocaleString('en-IN')}</strong> now to reserve your seat.</p>
              <p>The remaining <strong className="text-[#0F172A]">₹{remaining.toLocaleString('en-IN')}</strong> must be paid <strong>{balanceDue ? `by ${formatDeparture(balanceDue)}` : 'before you leave'}</strong>.</p>
              <p className="flex items-start gap-1.5"><span className="text-amber-500 mt-0.5">•</span><span>The seat-lock amount is <strong className="text-[#0F172A]">non-refundable</strong>.</span></p>
            </div>
            <div className="flex gap-3">
              <button type="button" onClick={() => setSeatLockModal(false)}
                className="flex-1 h-12 rounded-2xl text-sm font-semibold bg-white transition-colors hover:bg-gray-50" style={{ border: '1.5px solid #E2E8F0', color: '#64748B' }}>
                Cancel
              </button>
              <button type="button" onClick={() => { setPaymentMethod('seat_lock'); setSeatLockModal(false); }}
                className="flex-1 h-12 rounded-2xl text-sm font-bold text-white transition-all hover:opacity-95" style={{ background: PURPLE_GRAD }}>
                I agree
              </button>
            </div>
          </Sheet>
        );
      })()}

      {/* Pay in Person confirmation sheet */}
      {showCashConfirm && (
        <Sheet onClose={() => setShowCashConfirm(false)} labelledBy="cash-confirm-title">
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center mb-4 bg-emerald-50 border border-emerald-200">
            <IndianRupee className="w-6 h-6 text-emerald-600" />
          </div>
          <h3 id="cash-confirm-title" className="text-lg font-bold text-[#0F172A] mb-2">Pay in person</h3>
          <p className="text-sm text-[#64748B] mb-6">
            You will need to meet and pay the amount in person. Our team will contact you to collect payment and confirm your booking.
          </p>
          <div className="flex gap-3">
            <button type="button" onClick={() => setShowCashConfirm(false)}
              className="flex-1 h-12 rounded-2xl text-sm font-semibold bg-white transition-colors hover:bg-gray-50" style={{ border: '1.5px solid #E2E8F0', color: '#64748B' }}>
              Cancel
            </button>
            <button type="button" onClick={handleCashPaymentConfirm}
              className="flex-1 h-12 rounded-2xl text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors">
              Confirm
            </button>
          </div>
        </Sheet>
      )}

      {/* Pickup picker sheet */}
      {pickupOpen && (
        <Sheet onClose={() => { setPickupOpen(false); setPickupSearch(''); }} labelledBy="pickup-title" flush>
          <div className="px-5 pt-1 pb-3">
            <h3 id="pickup-title" className="text-lg font-bold text-[#0F172A]">Pickup location</h3>
            <p className="text-xs text-[#64748B] mt-0.5">Where should we pick you up?</p>
            {(trip.pickup_points || []).length > 6 && (
              <input value={pickupSearch} onChange={(e) => setPickupSearch(e.target.value)} placeholder="Search city…"
                className="mt-3 w-full h-11 px-4 text-sm rounded-2xl outline-none bg-[#F6F5FB] text-[#0F172A] border border-[#E2E8F0] focus:border-[#7C3AED]" />
            )}
          </div>
          <div className="max-h-[min(55dvh,420px)] overflow-y-auto overscroll-contain px-2 pb-2">
            {pickupFiltered.map((city) => {
              const on = city === pickupPoint;
              return (
                <button key={city} type="button" onClick={() => { setPickupPoint(city); setPickupOpen(false); setPickupSearch(''); haptic('tap'); if (errField === 'pickup') clearErr(); }}
                  className={`w-full flex items-center gap-3 px-3 py-3.5 rounded-2xl text-sm text-left transition-colors ${on ? 'bg-[#f5f3ff] text-[#7C3AED] font-semibold' : 'text-[#0F172A] hover:bg-slate-50 active:bg-slate-100'}`}>
                  <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${on ? 'bg-white' : 'bg-[#F6F5FB]'}`}><MapPin className="w-4 h-4 text-[#7C3AED]" /></span>
                  <span className="flex-1 min-w-0 break-words">{city}</span>
                  {on && <Check className="w-4 h-4 text-[#7C3AED] shrink-0" strokeWidth={3} />}
                </button>
              );
            })}
            {pickupFiltered.length === 0 && <p className="px-4 py-6 text-sm text-center text-[#64748B]">No cities found</p>}
          </div>
        </Sheet>
      )}

      {/* Price breakdown sheet (tap the amount in the bottom bar) */}
      {priceOpen && (
        <Sheet onClose={() => setPriceOpen(false)} labelledBy="price-title">
          <h3 id="price-title" className="text-lg font-bold text-[#0F172A]">Price details</h3>
          <p className="text-xs text-[#64748B] mt-0.5 mb-4">{totalPassengers} {totalPassengers === 1 ? 'traveller' : 'travellers'} · {trip.title}</p>
          {priceRows}
          <div className="h-px bg-[#f1f5f9] my-4" />
          <div className="flex justify-between items-center gap-3">
            <span className="text-sm font-semibold text-[#0F172A]">{paymentMethod === 'seat_lock' ? 'Paying today' : 'Total amount'}</span>
            <span className="text-2xl font-extrabold text-[#7C3AED] whitespace-nowrap">₹{getPayableNow().toLocaleString('en-IN')}</span>
          </div>
          <p className="text-[11px] text-[#94a3b8] mt-2">All taxes &amp; fees included · No hidden charges{stepKey !== 'payment' ? ' · Coupons & wallet can be applied at payment' : ''}</p>
          <button type="button" onClick={() => setPriceOpen(false)}
            className="mt-5 w-full h-12 rounded-2xl text-sm font-semibold bg-[#F6F5FB] text-[#0F172A] hover:bg-slate-100 transition-colors">
            Close
          </button>
        </Sheet>
      )}

      {/* ───────── Screen content ───────── */}
      <div
        className={`bk-safe-x bk-content ${widthClass} mx-auto lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-10 lg:items-start`}
        style={{
          paddingTop: 'calc(env(safe-area-inset-top, 0px) + var(--bk-top, 70px))',
          paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + var(--bk-bottom, 92px))',
        }}
      >
       <div className="min-w-0">
        {!canBook && (
          <div className="mb-5 p-4 rounded-2xl" style={{ background: '#fef2f2', border: '1px solid #fecaca' }}>
            <p className="font-semibold text-sm text-red-800">{availableSpots > 0 ? 'Not enough seats' : trip.is_recurring ? 'This date is fully booked' : 'Fully booked'}</p>
            <p className="text-xs mt-1 text-red-600">
              {availableSpots > 0 && <>Only {availableSpots} {availableSpots === 1 ? 'seat is' : 'seats are'} left{trip.is_recurring ? ' on this date' : ''}, and you&apos;re booking for {totalPassengers}. </>}
              {trip.is_recurring && 'Please choose another date.'}
            </p>
          </div>
        )}

        {error && (
          <div role="alert" className="bk-step-in mb-4 sm:mb-5 p-3 sm:p-3.5 rounded-xl sm:rounded-2xl text-[13px] sm:text-sm flex items-start gap-2" style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b' }}>
            <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5" /><span className="break-words min-w-0">{error}</span>
          </div>
        )}

        <div key={inUpiDetails ? 'upi' : stepKey} className="bk-step-in">
          <div className="mb-4 sm:mb-5">
            <h1 className="text-lg sm:text-2xl lg:text-[28px] font-extrabold text-[#0F172A] leading-tight">{inUpiDetails ? 'Complete your payment' : STEP_TITLE[stepKey]}</h1>
            <p className="text-[#64748B] mt-0.5 sm:mt-1 text-[13px] sm:text-sm">{inUpiDetails ? 'Pay via UPI, then enter the reference number.' : STEP_SUB[stepKey]}</p>
          </div>

          {/* ── Passenger details ── */}
          {stepKey === 'passenger' && (
            <div className="space-y-5 sm:space-y-6">
              {/* Trip at a glance (desktop shows this in the sidebar) */}
              <div className={`${BOOK_CARD} lg:hidden p-2.5 sm:p-3 flex items-center gap-2.5 sm:gap-3`} style={BOOK_CARD_SHADOW}>
                <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-xl sm:rounded-2xl overflow-hidden shrink-0 bg-gradient-to-br from-purple-100 to-purple-200 flex items-center justify-center">
                  {trip.cover_image_url || trip.image_url
                    ? <img src={(trip.cover_image_url || trip.image_url) as string} alt="" className="w-full h-full object-cover" loading="lazy" />
                    : <MapPin className="w-6 h-6 text-purple-700" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] sm:text-sm font-bold text-[#0F172A] leading-snug line-clamp-2">{trip.title}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[#64748B]">
                    {durationLabel(trip.duration_text, trip.duration_days) && <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" />{durationLabel(trip.duration_text, trip.duration_days)}</span>}
                    {tripDateLabel && <span className="inline-flex items-center gap-1"><CalendarDays className="w-3 h-3" />{tripDateLabel}</span>}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-extrabold text-[#7C3AED] whitespace-nowrap">₹{getEffectivePrice().toLocaleString('en-IN')}</p>
                  <p className="text-[10px] text-[#94a3b8]">{fromPrice ? 'lowest, per person' : 'per person'}</p>
                </div>
              </div>

              {trip?.is_recurring && (
                <section id="bk-departure" className={`scroll-mt-28 ${errField === 'departure' ? 'bk-shake' : ''}`}>
                  <h2 className={`${BOOK_SECTION_TITLE} ${errField === 'departure' ? '!text-red-600' : ''}`}>Departure date</h2>
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(64px,1fr))] sm:grid-cols-[repeat(auto-fill,minmax(72px,1fr))] gap-1.5 sm:gap-2">
                    {tripDepartures(trip).length === 0 && (
                      <p className="col-span-full text-sm text-gray-500">No upcoming departures are open right now.</p>
                    )}
                    {tripDepartures(trip).map((d) => {
                      const selected = departureDate === d;
                      const full = seatsOn(d) === 0;
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => { setDepartureDate(d); haptic('tap'); if (errField === 'departure') clearErr(); }}
                          aria-pressed={selected}
                          disabled={full}
                          className={`no-min-touch flex flex-col items-center justify-center gap-0.5 sm:gap-1 ${prices.varies ? 'h-[62px] sm:h-[74px]' : 'h-12 sm:h-[60px]'} rounded-xl sm:rounded-2xl transition-all enabled:active:scale-[0.97] disabled:cursor-not-allowed`}
                          style={full
                            ? { background: '#f1f0f4', border: '1.5px solid #e4e1ea', color: '#6c6875' }
                            : selected
                            ? { background: PURPLE_GRAD, color: '#fff', boxShadow: '0 6px 16px rgba(124,58,237,0.3)' }
                            : { background: '#fff', border: `1.5px solid ${errField === 'departure' ? '#f87171' : '#E2E8F0'}`, color: '#0F172A' }}
                        >
                          <span className="text-[10px] font-semibold uppercase tracking-wide" style={{ opacity: full ? 1 : 0.75 }}>{full ? 'Full' : formatDeparture(d, { weekday: 'short' })}</span>
                          <span className="text-xs sm:text-[13px] font-bold leading-none whitespace-nowrap">{formatDeparture(d, { day: 'numeric', month: 'short' })}</span>
                          {prices.varies && <span className="text-[11px] font-semibold leading-none tabular-nums" style={{ opacity: full ? 1 : 0.85 }}>₹{priceOn(d).toLocaleString('en-IN')}</span>}
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {trip?.pickup_points && trip.pickup_points.length > 0 && (
                <section className={`scroll-mt-28 ${errField === 'pickup' ? 'bk-shake' : ''}`}>
                  <h2 className={`${BOOK_SECTION_TITLE} ${errField === 'pickup' ? '!text-red-600' : ''}`}>Pickup location</h2>
                  <button
                    id="bk-pickup"
                    type="button"
                    onClick={() => setPickupOpen(true)}
                    className="w-full min-h-[46px] sm:min-h-[52px] px-3 sm:px-4 py-2 sm:py-3 flex items-center gap-2.5 sm:gap-3 text-left text-sm rounded-xl sm:rounded-2xl bg-white transition-all active:scale-[0.995]"
                    style={{ border: `1.5px solid ${errField === 'pickup' ? '#f87171' : '#E2E8F0'}`, boxShadow: errField === 'pickup' ? '0 0 0 3px #fee2e2' : '0 4px 14px rgba(15,23,42,0.04)' }}
                  >
                    <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl flex items-center justify-center shrink-0" style={{ background: 'rgba(124,58,237,0.08)' }}><MapPin className="w-4 h-4 text-[#7C3AED]" /></span>
                    <span className={`flex-1 min-w-0 truncate ${pickupPoint ? 'text-[#0F172A] font-semibold' : 'text-[#94a3b8]'}`}>{pickupPoint || 'Select your pickup city'}</span>
                    <ChevronDown className="w-4 h-4 text-[#64748B] shrink-0" />
                  </button>
                </section>
              )}

              <section>
                <h2 className={BOOK_SECTION_TITLE}>Primary passenger</h2>
                <div className={`${BOOK_CARD} p-3.5 sm:p-5 space-y-3 sm:space-y-4`} style={BOOK_CARD_SHADOW}>
                  <CardHead Icon={User} title="Passenger 1 (Primary)" />
                  <div className="grid grid-cols-2 gap-3 sm:gap-4">
                    <div className="col-span-2"><BookField fieldId="name" invalid={errField === 'name'} label="Full Name" value={primaryName} onChange={ed(setPrimaryName)} placeholder="Rahul Sharma" Icon={User} autoComplete="name" /></div>
                    <div className="col-span-2 sm:col-span-1"><BookField fieldId="email" invalid={errField === 'email'} label="Email Address" value={primaryEmail} onChange={ed(setPrimaryEmail)} placeholder="rahul@example.com" type="email" Icon={Mail} inputMode="email" autoComplete="email" /></div>
                    <div className="col-span-2 sm:col-span-1"><BookField fieldId="phone" invalid={errField === 'phone'} label="Mobile Number" value={primaryPhone} onChange={ed((v) => setPrimaryPhone(normalizePhone(v)))} placeholder="98765 43210" Icon={Phone} maxLength={16} inputMode="tel" type="tel" autoComplete="tel-national" /></div>
                    <BookSelect fieldId="gender" invalid={errField === 'gender'} label="Gender" value={primaryGender} onChange={ed(setPrimaryGender)}>
                      <option value="">Select gender</option>
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                      <option value="prefer_not_to_say">Prefer not to say</option>
                    </BookSelect>
                    <BookField fieldId="age" invalid={errField === 'age'} label="Age" value={primaryAge} onChange={ed((v) => setPrimaryAge(v.replace(/\D/g, '').slice(0, 3)))} placeholder="25" inputMode="numeric" />
                  </div>
                </div>
              </section>

              <section>
                <h2 className={BOOK_SECTION_TITLE}>Emergency contact</h2>
                <div className={`${BOOK_CARD} p-3.5 sm:p-5 space-y-3 sm:space-y-4`} style={BOOK_CARD_SHADOW}>
                  <CardHead Icon={Phone} title="Someone we can reach" />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                    <BookField fieldId="ecName" invalid={errField === 'ecName'} label="Contact Name" value={emergencyContactName} onChange={ed(setEmergencyContactName)} placeholder="Contact name" Icon={User} />
                    <BookField fieldId="ecPhone" invalid={errField === 'ecPhone'} label="Contact Number" value={emergencyContactPhone} onChange={ed((v) => setEmergencyContactPhone(normalizePhone(v)))} placeholder="10-digit number" Icon={Phone} maxLength={16} inputMode="tel" type="tel" />
                  </div>
                </div>
              </section>

              <section>
                <div className="flex items-center justify-between gap-3 mb-3">
                  <div className="min-w-0">
                    <h2 className="text-xs font-bold text-[#475569] uppercase tracking-wider">More travellers</h2>
                    <p className="text-xs text-[#64748B] mt-1">{totalPassengers} of {seatLimit || 5} total</p>
                  </div>
                  {(!seatLimit || totalPassengers < seatLimit) ? (
                    <button type="button" onClick={addPassenger}
                      className="shrink-0 flex items-center gap-1.5 h-10 px-4 text-sm font-semibold text-[#7C3AED] bg-white hover:bg-purple-50 active:bg-purple-100 transition-colors rounded-full" style={{ border: '1.5px solid #7C3AED' }}>
                      <Plus className="w-4 h-4" /> Add
                    </button>
                  ) : (
                    <span className="shrink-0 text-xs font-semibold text-[#D97706] bg-amber-50 px-3 py-1.5 rounded-full border border-amber-200">Max reached</span>
                  )}
                </div>

                {passengers.length === 0 ? (
                  <button type="button" onClick={addPassenger}
                    className="w-full rounded-[20px] flex flex-col items-center py-7 gap-1.5 transition-colors hover:bg-white active:bg-white"
                    style={{ border: '2px dashed #DDD6FE', background: 'rgba(255,255,255,0.5)' }}
                    disabled={!!seatLimit && totalPassengers >= seatLimit}>
                    <Users className="w-7 h-7 text-[#C4B5FD]" />
                    <p className="text-sm font-medium text-[#64748B]">Travelling with friends?</p>
                    <p className="text-xs text-[#94a3b8]">Tap to add another traveller</p>
                  </button>
                ) : (
                  <div className="space-y-4">
                    {passengers.map((passenger, index) => (
                      <div key={passenger.pid || index} className={`${BOOK_CARD} p-3.5 sm:p-5 space-y-3 sm:space-y-4`} style={BOOK_CARD_SHADOW}>
                        <div className="flex items-center justify-between gap-2">
                          <CardHead Icon={User} title={`Passenger ${index + 2}`} />
                          <button type="button" onClick={() => removePassenger(index)} aria-label={`Remove passenger ${index + 2}`}
                            className="no-min-touch w-9 h-9 rounded-full flex items-center justify-center text-[#EF4444] hover:bg-red-50 active:bg-red-100 transition-colors shrink-0">
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-3 sm:gap-4">
                          <div className="col-span-2"><BookField fieldId={`pax${index}-name`} invalid={errField === `pax${index}-name`} label="Full Name" value={passenger.name} onChange={ed((v) => updatePassenger(index, 'name', v))} placeholder="Full name" Icon={User} /></div>
                          <div className="col-span-2 sm:col-span-1"><BookField fieldId={`pax${index}-phone`} invalid={errField === `pax${index}-phone`} label="Mobile Number" value={passenger.phone} onChange={ed((v) => updatePassenger(index, 'phone', normalizePhone(v)))} placeholder="10-digit number" Icon={Phone} maxLength={16} inputMode="tel" type="tel" /></div>
                          <BookSelect fieldId={`pax${index}-gender`} invalid={errField === `pax${index}-gender`} label="Gender" value={passenger.gender} onChange={ed((v) => updatePassenger(index, 'gender', v))}>
                            <option value="">Select gender</option>
                            <option value="male">Male</option>
                            <option value="female">Female</option>
                            <option value="other">Other</option>
                            <option value="prefer_not_to_say">Prefer not to say</option>
                          </BookSelect>
                          <BookField fieldId={`pax${index}-age`} invalid={errField === `pax${index}-age`} label="Age" value={passenger.age} onChange={ed((v) => updatePassenger(index, 'age', v.replace(/\D/g, '').slice(0, 3)))} placeholder="25" inputMode="numeric" />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* ── Customize trip (only when the trip has active add-ons) ── */}
          {stepKey === 'customize' && (
            <CustomizeTripStep
              addons={addons}
              passengers={paxList}
              selections={addonSelections}
              onSelectionsChange={setAddonSelections}
              tripDurationDays={trip.duration_days || 1}
              basePackageLabel={`₹${getEffectivePrice().toLocaleString('en-IN')} × ${totalPassengers} traveller${totalPassengers === 1 ? '' : 's'}`}
              baseGrandTotal={Math.max(0, getBasePrice() - (couponApplied ? couponApplied.discount_amount : 0) - (useWallet ? walletAmount : 0))}
              amountPayableNowBase={calculateTotalPrice()}
              paymentMethod={paymentMethod}
              onBack={prevStep}
              onContinue={nextStep}
              hideNav
            />
          )}

          {/* ── ID verification ── */}
          {stepKey === 'id' && (
            <div className="space-y-4">
              <div className={`${BOOK_CARD} p-3.5 sm:p-5 space-y-3 sm:space-y-4`} style={BOOK_CARD_SHADOW}>
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0" style={{ background: 'rgba(124,58,237,0.08)' }}>
                    <Shield className="h-5 w-5 text-[#7C3AED]" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold text-[#0F172A]">Aadhaar number</h2>
                    <p className="text-sm text-[#64748B]">Optional · 12 digits</p>
                  </div>
                </div>
                <input
                  id="bk-aadhaar"
                  type="text"
                  value={aadhaarId}
                  aria-invalid={errField === 'aadhaar' || undefined}
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, '').slice(0, 12);
                    setAadhaarId(val.replace(/(\d{4})(?=\d)/g, '$1 ').trim());
                    clearErr();
                  }}
                  placeholder="XXXX XXXX XXXX"
                  maxLength={14}
                  inputMode="numeric"
                  autoComplete="off"
                  className={`${errField === 'aadhaar' ? `bk-shake ${BOOK_INVALID}` : ''} w-full h-12 sm:h-14 px-3 sm:px-4 text-base sm:text-lg font-mono tracking-[0.15em] sm:tracking-[0.2em] text-center rounded-2xl bg-white border-[1.5px] border-[#E2E8F0] text-[#0F172A] placeholder-[#cbd5e1] outline-none transition-all focus:border-[#7C3AED] focus:ring-[3px] focus:ring-[rgba(124,58,237,0.1)]`}
                />
                {/* digit progress */}
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#64748B]">{aadhaarId.replace(/\D/g, '').length}/12 digits</span>
                  {aadhaarId.replace(/\D/g, '').length === 12 && <span className="inline-flex items-center gap-1 font-semibold text-emerald-600"><Check className="w-3.5 h-3.5" strokeWidth={3} />Looks good</span>}
                </div>
                <p className="text-xs text-[#64748B]">Your Aadhaar is kept confidential and used only for identity verification.</p>
              </div>

              <div className="flex items-start gap-3 px-4 py-3.5 rounded-2xl" style={{ background: '#eff6ff', border: '1px solid #bfdbfe' }}>
                <Info className="w-4 h-4 text-blue-500 flex-shrink-0 mt-0.5" />
                <p className="text-xs text-blue-700">We follow strict privacy protocols and never share your information with third parties.</p>
              </div>
            </div>
          )}

          {/* ── Payment: options, wallet, coupon, summary, pay method ── */}
          {stepKey === 'payment' && !inUpiDetails && (
            <div className="grid grid-cols-1 gap-6">
              <div className="space-y-5 sm:space-y-6 min-w-0">
                <section>
                  <h3 className={BOOK_SECTION_TITLE}>Payment option</h3>
                  {(() => {
                    const fullPrice = getBasePrice();
                    const seatLockPrice = trip.seat_lock_price ? trip.seat_lock_price * totalPassengers : 0;
                    const discountedPrice = couponApplied ? Math.max(0, fullPrice - couponApplied.discount_amount) : fullPrice;
                    const showSeatLock = trip.seat_lock_price && discountedPrice > seatLockPrice;

                    if (showSeatLock) {
                      return (
                        <div className="space-y-3 pt-2">
                          <OptionCard selected={paymentMethod === 'full'} onClick={() => setPaymentMethod('full')}
                            badge="Recommended"
                            title="Full payment"
                            sub="Pay the complete amount now and secure your seat."
                            note={couponApplied ? `✓ Coupon applied: save ₹${couponApplied.discount_amount.toLocaleString('en-IN')}` : undefined}
                            price={`₹${discountedPrice.toLocaleString('en-IN')}`} />
                          {!isEarlyBirdActive() ? (
                            <OptionCard selected={paymentMethod === 'seat_lock'}
                              onClick={() => { if (paymentMethod === 'seat_lock') setPaymentMethod('full'); else setSeatLockModal(true); }}
                              title="Seat lock"
                              titleExtra="(Partial)"
                              sub={`Pay ₹${seatLockPrice.toLocaleString('en-IN')} now to reserve your seat${balanceDue ? `, the rest by ${formatDeparture(balanceDue, { day: 'numeric', month: 'short' })}` : ''}.`}
                              price={`₹${seatLockPrice.toLocaleString('en-IN')}`} />
                          ) : (
                            <div className="p-4 rounded-2xl flex items-start gap-2" style={{ background: '#fffbeb', border: '1px solid #fde68a' }}>
                              <span className="mt-0.5">✨</span>
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-amber-900">Seat lock unavailable during early bird</p>
                                <p className="text-xs text-amber-800 mt-0.5">You&apos;re saving so much already — just pay the early bird amount in full.</p>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    }
                    return (
                      <div className={`${BOOK_CARD} p-3.5 sm:p-5`} style={BOOK_CARD_SHADOW}>
                        <div className="flex items-center justify-between gap-3">
                          <span className="font-semibold text-[#0F172A]">Full payment</span>
                          <span className="text-lg font-bold text-[#7C3AED] shrink-0">₹{discountedPrice.toLocaleString('en-IN')}</span>
                        </div>
                        {couponApplied && (
                          <p className="text-xs text-emerald-600 font-medium mt-1">✓ Coupon applied: save ₹{couponApplied.discount_amount.toLocaleString('en-IN')}</p>
                        )}
                        {trip.seat_lock_price && discountedPrice <= seatLockPrice && (
                          <p className="text-xs text-blue-600 mt-2">Seat lock isn&apos;t available because the discounted amount (₹{discountedPrice.toLocaleString('en-IN')}) is not more than the seat-lock price (₹{seatLockPrice.toLocaleString('en-IN')}).</p>
                        )}
                      </div>
                    );
                  })()}
                </section>

                {/* Wallet */}
                {walletBalance > 0 && (
                  <section>
                    <h3 className={BOOK_SECTION_TITLE}>Wallet</h3>
                    <div className={`${BOOK_CARD} p-3.5 sm:p-5`} style={BOOK_CARD_SHADOW}>
                      <label className="flex items-center justify-between gap-3 cursor-pointer">
                        <span className="flex items-center gap-3 min-w-0">
                          <span className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 bg-emerald-50 border border-emerald-100"><IndianRupee className="w-4 h-4 text-emerald-600" /></span>
                          <span className="min-w-0">
                            <span className="block text-sm font-semibold text-[#0F172A]">Use wallet balance</span>
                            <span className="block text-xs text-[#64748B]">Available <strong className="text-emerald-600">₹{walletBalance.toLocaleString('en-IN')}</strong></span>
                          </span>
                        </span>
                        <input
                          type="checkbox"
                          role="switch"
                          checked={useWallet}
                          onChange={(e) => {
                            setUseWallet(e.target.checked);
                            if (e.target.checked) {
                              // Cap to the actual amount due AFTER coupon
                              const amountToPayNowBeforeWallet = getAmountToPayBeforeWallet();
                              setWalletAmount(Math.min(walletBalance, amountToPayNowBeforeWallet));
                            } else {
                              setWalletAmount(0);
                            }
                          }}
                          className="bk-switch shrink-0"
                        />
                      </label>
                      {useWallet && (
                        <div className="mt-4 pt-4 border-t border-[#f1f5f9]">
                          <label className="block text-sm font-semibold text-[#0F172A] mb-1.5">
                            Amount to use
                          </label>
                          <div className="relative">
                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-[#64748B] pointer-events-none">₹</span>
                            <input
                              type="number"
                              inputMode="numeric"
                              min="0"
                              max={Math.min(walletBalance, calculateTotalPrice() + walletAmount)}
                              step="1"
                              value={walletAmount}
                              onChange={(e) => {
                                const value = Math.max(0, Math.min(
                                  parseFloat(e.target.value) || 0,
                                  Math.min(walletBalance, calculateTotalPrice() + walletAmount)
                                ));
                                setWalletAmount(value);
                              }}
                              className={`${BOOK_INPUT} pl-8`}
                            />
                          </div>
                          <p className="text-xs text-[#64748B] mt-1.5">
                            You can use up to ₹{Math.min(walletBalance, calculateTotalPrice() + walletAmount).toLocaleString('en-IN')} from your wallet
                          </p>
                        </div>
                      )}
                    </div>
                  </section>
                )}

                {/* Coupon — collapsible */}
                <section className={`${BOOK_CARD} overflow-hidden`} style={BOOK_CARD_SHADOW}>
                  <button type="button" onClick={() => setCouponOpen(!couponOpen)} aria-expanded={couponOpen}
                    className="w-full flex items-center justify-between gap-3 px-4 sm:px-5 py-4 hover:bg-[#faf9ff] transition-colors">
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Tag className="w-4 h-4 text-[#7C3AED] shrink-0" />
                      <span className="text-sm font-semibold text-[#0F172A] truncate">Have a coupon code?</span>
                      {couponApplied && <span className="shrink-0 text-xs font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">₹{couponApplied.discount_amount.toLocaleString('en-IN')} off</span>}
                    </span>
                    <ChevronDown className={`w-4 h-4 text-[#64748B] shrink-0 transition-transform ${couponOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {couponOpen && (
                    <div className="px-4 sm:px-5 pb-5 pt-4 border-t border-[#f1f5f9]">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={couponCode}
                          onChange={(e) => {
                            setCouponCode(e.target.value.toUpperCase());
                            setCouponError('');
                            if (couponApplied) setCouponApplied(null);
                          }}
                          onKeyDown={(e) => { if (e.key === 'Enter' && !couponApplied) handleApplyCoupon(); }}
                          placeholder="Enter code"
                          autoCapitalize="characters"
                          className={`${BOOK_INPUT} pl-4 flex-1 min-w-0 font-semibold uppercase tracking-wide`}
                          disabled={applyingCoupon || !!couponApplied}
                        />
                        {couponApplied ? (
                          <button type="button" onClick={handleRemoveCoupon}
                            className="shrink-0 h-11 px-4 rounded-[14px] text-sm font-semibold text-red-600 bg-red-50 border border-red-200 hover:bg-red-100 transition-colors">
                            Remove
                          </button>
                        ) : (
                          <button type="button" onClick={handleApplyCoupon} disabled={applyingCoupon || !couponCode.trim()}
                            className="shrink-0 h-11 px-5 rounded-[14px] text-sm font-bold text-white transition-opacity disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                            style={{ background: PURPLE_GRAD }}>
                            {applyingCoupon ? <span className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" /> : 'Apply'}
                          </button>
                        )}
                      </div>
                      {couponError && (
                        <p className="mt-2 text-xs text-red-600 flex items-start gap-1">
                          <AlertCircle className="h-3.5 w-3.5 mt-px flex-shrink-0" />
                          <span>{couponError}</span>
                        </p>
                      )}
                      {couponApplied && (
                        <div className="mt-3 p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                          <p className="text-xs text-emerald-700 font-medium">✓ Coupon applied! You saved ₹{couponApplied.discount_amount.toLocaleString('en-IN')}</p>
                          {couponApplied.coupon?.description && (
                            <p className="text-xs text-emerald-600 mt-1">{couponApplied.coupon.description}</p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </section>

                {/* Pay with */}
                {payOptions.length > 0 && (
                  <section>
                    <h3 className={BOOK_SECTION_TITLE}>Pay with</h3>
                    <div className="space-y-3" role="radiogroup" aria-label="Payment method">
                      {payOptions.map((opt) => {
                        const meta = PAY_META[opt];
                        const on = activePay === opt;
                        return (
                          <button key={opt} type="button" role="radio" aria-checked={on} onClick={() => setPayVia(opt)}
                            className="w-full flex items-center gap-3 p-3.5 sm:p-5 rounded-2xl sm:rounded-[20px] text-left transition-all active:scale-[0.995]"
                            style={on
                              ? { background: 'linear-gradient(135deg,rgba(124,58,237,0.06),rgba(147,51,234,0.02))', border: '2px solid #7C3AED', boxShadow: '0 0 0 4px rgba(124,58,237,0.08)' }
                              : { background: '#fff', border: '2px solid #E2E8F0', boxShadow: '0 4px 16px rgba(15,23,42,0.05)' }}>
                            <Radio on={on} />
                            <span className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl flex items-center justify-center shrink-0 ${on ? 'bg-white' : 'bg-[#F6F5FB]'}`} style={on ? { border: '1px solid rgba(124,58,237,0.2)' } : undefined}>
                              <meta.Icon className={`w-[18px] h-[18px] ${on ? 'text-[#7C3AED]' : 'text-[#64748B]'}`} />
                            </span>
                            <span className="flex-1 min-w-0">
                              <span className="block text-sm font-semibold text-[#0F172A]">{meta.title}</span>
                              <span className="block text-xs sm:text-[13px] text-[#64748B] mt-0.5">{meta.sub}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}
                {payOptions.length === 0 && (
                  <div className="p-4 rounded-2xl text-sm text-amber-900 bg-amber-50 border border-amber-200">
                    Online booking is paused right now. Please contact us to book this trip.
                  </div>
                )}
              </div>

              {/* Order summary for phones/tablets (desktop has the sidebar) */}
              <aside className="lg:hidden min-w-0">
                <div className="rounded-[20px] bg-white overflow-hidden" style={{ boxShadow: '0 8px 32px rgba(124,58,237,0.10)', border: '1px solid rgba(124,58,237,0.14)' }}>
                  <div className="px-4 sm:px-5 py-3.5" style={{ background: 'linear-gradient(135deg,rgba(124,58,237,0.07),rgba(147,51,234,0.02))', borderBottom: '1px solid rgba(124,58,237,0.08)' }}>
                    <p className="text-sm font-bold text-[#0F172A]">Order summary</p>
                  </div>
                  <div className="px-4 sm:px-5 py-4 space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-xs text-[#64748B] min-w-0"><MapPin className="w-3.5 h-3.5 text-[#7C3AED] flex-shrink-0" /><span className="truncate">{trip.title}</span></div>
                      <div className="flex items-center gap-2 text-xs text-[#64748B]"><Users className="w-3.5 h-3.5 text-[#7C3AED] flex-shrink-0" />{totalPassengers} {totalPassengers === 1 ? 'Traveller' : 'Travellers'}</div>
                    </div>
                    <div className="h-px bg-[#f1f5f9]" />
                    {priceRows}
                    <div className="h-px bg-[#f1f5f9]" />
                    <div className="flex justify-between items-center gap-3">
                      <span className="text-sm font-semibold text-[#0F172A]">{paymentMethod === 'seat_lock' ? 'Paying today' : 'Total amount'}</span>
                      <span className="text-2xl font-bold text-[#7C3AED] whitespace-nowrap">₹{getPayableNow().toLocaleString('en-IN')}</span>
                    </div>
                    <p className="text-[11px] text-[#94a3b8] text-center">All taxes &amp; fees included · No hidden charges</p>
                  </div>
                </div>
                <div className="mt-4 rounded-[20px] bg-white px-3 py-4 grid grid-cols-3 gap-2 border border-[#E2E8F0]" style={BOOK_CARD_SHADOW}>
                  {[{ Icon: Lock, label: 'Secure' }, { Icon: Zap, label: 'Instant' }, { Icon: Headphones, label: '24/7 Help' }].map((t) => (
                    <div key={t.label} className="flex flex-col items-center text-center gap-1.5">
                      <div className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: 'rgba(124,58,237,0.08)' }}><t.Icon className="w-4 h-4 text-[#7C3AED]" /></div>
                      <p className="text-[10px] font-semibold text-[#0F172A] leading-tight">{t.label}</p>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-[#94a3b8] text-center leading-relaxed mt-4 px-2">
                  By booking, you agree to our{' '}
                  <a href="/terms" target="_blank" rel="noopener noreferrer" className="text-[#7C3AED] hover:underline">Terms &amp; Conditions</a>,{' '}
                  <a href="/privacy-policy" target="_blank" rel="noopener noreferrer" className="text-[#7C3AED] hover:underline">Privacy Policy</a>{' '}and{' '}
                  <a href="/refund-policy" target="_blank" rel="noopener noreferrer" className="text-[#7C3AED] hover:underline">Refund &amp; Cancellation Policy</a>, and confirm you have read them.
                </p>
              </aside>
            </div>
          )}

          {/* ── UPI / QR payment details (manual mode) ── */}
          {inUpiDetails && (
            <div className="space-y-4">
              <div className="rounded-[20px] px-4 sm:px-5 py-4 flex items-center justify-between gap-3" style={{ background: 'linear-gradient(135deg,rgba(124,58,237,0.08),rgba(147,51,234,0.02))', border: '1px solid rgba(124,58,237,0.14)' }}>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#64748B]">Amount to pay</p>
                  <p className="text-[11px] text-[#94a3b8] truncate">{trip.title}</p>
                </div>
                <span className="text-2xl font-extrabold text-[#7C3AED] whitespace-nowrap">₹{getPayableNow().toLocaleString('en-IN')}</span>
              </div>

              {(paymentSettings.manualMethods || []).length > 1 && (
                <div className="flex gap-2 overflow-x-auto bk-no-scrollbar -mx-1 px-1 pb-1">
                  {(paymentSettings.manualMethods || []).map((m) => {
                    const on = m.id === selectedManualMethod?.id;
                    return (
                      <button key={m.id} type="button" onClick={() => setSelectedManualMethodId(m.id)}
                        className="no-min-touch shrink-0 h-9 px-3.5 rounded-full text-xs font-semibold font-mono transition-colors"
                        style={on ? { background: '#7C3AED', color: '#fff' } : { background: '#fff', color: '#475569', border: '1px solid #E2E8F0' }}>
                        {m.upi_id}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className={`${BOOK_CARD} p-3.5 sm:p-5`} style={BOOK_CARD_SHADOW}>
                <UpiPayButton
                  amount={getPayableNow()}
                  note={upiNote(paymentMethod === 'seat_lock' ? 'seat_lock' : 'full', trip?.title || 'Ghumakkars')}
                  upiId={selectedManualMethod?.upi_id}
                />
              </div>

              <div className={`${BOOK_CARD} p-3.5 sm:p-5`} style={BOOK_CARD_SHADOW}>
                {selectedManualMethod?.qr_image_url ? (
                  <div className="flex flex-col items-center">
                    <p className="text-xs font-semibold text-[#64748B] mb-3">Scan QR</p>
                    <div className="w-48 h-48 max-w-full rounded-2xl bg-white flex items-center justify-center overflow-hidden" style={{ border: '1px solid #E2E8F0' }}>
                      <img src={selectedManualMethod.qr_image_url} alt="Payment QR" className="w-full h-full object-contain p-1.5" />
                    </div>
                  </div>
                ) : (
                  <div className="w-44 h-44 mx-auto rounded-2xl bg-[#FAFAFC] flex flex-col items-center justify-center gap-2" style={{ border: '1px dashed #E2E8F0' }}>
                    <QrCode className="h-8 w-8 text-[#cbd5e1]" />
                    <p className="text-xs text-[#94a3b8]">QR not configured</p>
                  </div>
                )}

                {selectedManualMethod?.upi_id && (
                  <>
                    <div className="flex items-center gap-3 my-4">
                      <div className="flex-1 h-px bg-[#E2E8F0]" /><span className="text-xs text-[#94a3b8]">or pay on UPI ID</span><div className="flex-1 h-px bg-[#E2E8F0]" />
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 rounded-[14px] px-3.5 h-11 flex items-center justify-center bg-[#FAFAFC] min-w-0" style={{ border: '1px solid #E2E8F0' }}>
                        <p className="font-mono text-sm font-bold text-[#7C3AED] truncate">{selectedManualMethod.upi_id}</p>
                      </div>
                      <button type="button" onClick={() => { navigator.clipboard?.writeText(selectedManualMethod.upi_id || '').then(() => showToast('UPI ID copied!', 'success')).catch(() => showToast('Could not copy — please copy it manually.', 'error')); }}
                        className="shrink-0 h-11 px-4 rounded-[14px] text-sm font-semibold text-white transition-all hover:opacity-95" style={{ background: PURPLE_GRAD }}>Copy</button>
                    </div>
                  </>
                )}
              </div>

              <div className="flex items-start gap-2.5 px-4 py-3 rounded-2xl" style={{ background: '#eff6ff', border: '1px solid #bfdbfe' }}>
                <Info className="w-4 h-4 text-blue-500 flex-shrink-0 mt-0.5" />
                <p className="text-xs text-blue-700 leading-relaxed">Pay using the QR or UPI ID above. After paying, your UPI app shows a <strong>UTR / reference number</strong> — enter it below to confirm your booking.</p>
              </div>

              <div className={`${BOOK_CARD} p-3.5 sm:p-5`} style={BOOK_CARD_SHADOW}>
                <label htmlFor="bk-utr" className="block text-sm font-semibold text-[#0F172A] mb-1.5">UTR / Transaction reference no.</label>
                <input
                  id="bk-utr"
                  type="text"
                  value={transactionId}
                  aria-invalid={errField === 'utr' || undefined}
                  onChange={(e) => { setTransactionId(e.target.value); setError(''); setErrField(''); }}
                  placeholder="e.g. 4012 3456 7890"
                  inputMode="numeric"
                  autoComplete="off"
                  className={`${BOOK_INPUT} pl-4 font-mono ${errField === 'utr' ? BOOK_INVALID : ''}`}
                />
                <p className="text-xs text-[#94a3b8] mt-1.5">The 12-digit UTR / UPI reference number — shown in your payment app and confirmation SMS.</p>
              </div>
            </div>
          )}
        </div>
       </div>

        {/* ───────── Desktop booking summary (sticky) ───────── */}
        <aside className="hidden lg:block sticky top-[88px] min-w-0">
          <div className="rounded-3xl bg-white overflow-hidden" style={{ boxShadow: '0 12px 40px rgba(15,23,42,0.08)', border: '1px solid #ECE9F6' }}>
            <div className="relative h-36 bg-gradient-to-br from-purple-200 via-purple-100 to-white">
              {(trip.cover_image_url || trip.image_url) && (
                <img src={(trip.cover_image_url || trip.image_url) as string} alt="" className="absolute inset-0 w-full h-full object-cover" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
              <p className="absolute left-5 right-5 bottom-4 text-white font-bold text-[15px] leading-snug line-clamp-2 [text-shadow:0_1px_3px_rgba(0,0,0,0.6)]">{trip.title}</p>
            </div>
            <div className="p-5 space-y-4">
              <dl className="grid grid-cols-2 gap-x-3 gap-y-3 text-xs">
                <SideFact Icon={CalendarDays} label="Departure" value={tripDateLabel || '—'} />
                <SideFact Icon={Clock} label="Duration" value={lengthInWords(trip.duration_text, trip.duration_days) || '—'} />
                <SideFact Icon={MapPin} label="Pickup" value={pickupPoint || ((trip.pickup_points || []).length ? 'Not chosen' : '—')} />
                <SideFact Icon={Users} label="Travellers" value={`${totalPassengers}`} />
              </dl>
              <div className="h-px bg-[#f1f5f9]" />
              {priceRows}
              <div className="h-px bg-[#f1f5f9]" />
              <div className="flex justify-between items-baseline gap-3">
                <span className="text-sm font-semibold text-[#0F172A]">{sideTotalLabel}</span>
                <span key={sideTotal} className="bk-pop-num text-[26px] leading-none font-extrabold text-[#7C3AED] whitespace-nowrap">₹{sideTotal.toLocaleString('en-IN')}</span>
              </div>
              {bar && (
                <button type="button" onClick={bar.onClick} disabled={bar.disabled}
                  className="w-full h-12 px-5 rounded-2xl text-white font-bold text-[15px] whitespace-nowrap flex items-center justify-center gap-2 transition-all hover:opacity-95 hover:-translate-y-px active:translate-y-0 disabled:opacity-50 disabled:hover:translate-y-0"
                  style={{ background: PURPLE_GRAD, boxShadow: '0 10px 24px rgba(124,58,237,0.3)' }}>
                  {bar.label}
                </button>
              )}
              {(currentStep > 1 || inUpiDetails) && (
                <button type="button" onClick={goBack}
                  className="w-full h-10 rounded-xl text-sm font-medium text-[#64748B] hover:text-[#0F172A] hover:bg-slate-50 transition-colors flex items-center justify-center gap-1.5">
                  <ArrowLeft className="w-4 h-4" /> Back
                </button>
              )}
              <p className="text-[11px] text-[#94a3b8] text-center">All taxes &amp; fees included · No hidden charges</p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {[{ Icon: Lock, label: 'Secure payment' }, { Icon: Zap, label: 'Instant confirmation' }, { Icon: Headphones, label: '24/7 support' }].map((t) => (
              <div key={t.label} className="rounded-2xl bg-white border border-[#ECE9F6] px-2 py-3 flex flex-col items-center text-center gap-1.5">
                <t.Icon className="w-4 h-4 text-[#7C3AED]" />
                <p className="text-[10px] font-semibold text-[#475569] leading-tight">{t.label}</p>
              </div>
            ))}
          </div>
          {stepKey === 'payment' && (
            <p className="text-[11px] text-[#94a3b8] text-center leading-relaxed mt-4 px-2">
              By booking, you agree to our{' '}
              <a href="/terms" target="_blank" rel="noopener noreferrer" className="text-[#7C3AED] hover:underline">Terms &amp; Conditions</a>,{' '}
              <a href="/privacy-policy" target="_blank" rel="noopener noreferrer" className="text-[#7C3AED] hover:underline">Privacy Policy</a>{' '}and{' '}
              <a href="/refund-policy" target="_blank" rel="noopener noreferrer" className="text-[#7C3AED] hover:underline">Refund &amp; Cancellation Policy</a>, and confirm you have read them.
            </p>
          )}
        </aside>
      </div>

      {/* ───────── Bottom action bar ───────── */}
      {bar && (
        <div className={`bk-safe-bottom lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-xl transition-transform duration-200 ${kbOpen ? 'translate-y-full' : ''}`} aria-hidden={kbOpen || undefined} style={{ borderTop: '1px solid rgba(15,23,42,0.06)', boxShadow: '0 -8px 24px rgba(15,23,42,0.06)' }}>
          <div className={`bk-safe-x ${widthClass} mx-auto py-2 sm:py-3 flex items-center gap-3`}>
            {bar.amount !== null && (
              <button type="button" onClick={() => setPriceOpen(true)} aria-label="View price details"
                className="no-min-touch shrink-0 max-w-[45%] sm:max-w-none sm:flex-1 sm:min-w-0 text-left rounded-xl -ml-1 px-1 py-0.5 hover:bg-slate-50 active:bg-slate-100 transition-colors">
                <span className="block text-[11px] text-[#64748B] leading-tight truncate">{bar.caption}</span>
                <span className="flex items-center gap-1">
                  <span key={bar.amount} className="bk-pop-num text-base sm:text-xl font-extrabold text-[#0F172A] leading-tight whitespace-nowrap">₹{bar.amount.toLocaleString('en-IN')}</span>
                  <ChevronUp className="w-4 h-4 text-[#7C3AED] shrink-0" />
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={bar.onClick}
              disabled={bar.disabled}
              className="flex-1 min-w-0 sm:flex-none sm:min-w-[240px] h-11 sm:h-12 px-4 sm:px-6 rounded-xl sm:rounded-2xl text-white font-bold text-sm sm:text-[15px] whitespace-nowrap flex items-center justify-center gap-2 transition-all hover:opacity-95 active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100"
              style={{ background: PURPLE_GRAD, boxShadow: '0 8px 20px rgba(124,58,237,0.3)' }}
            >
              {bar.label}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Small presentational pieces for the booking screens ──

type PayVia = 'online' | 'upi' | 'cash';

// Tiny vibration on supporting phones (Android); silently ignored elsewhere.
function haptic(kind: 'tap' | 'error') {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator && window.matchMedia('(pointer: coarse)').matches) {
      navigator.vibrate(kind === 'error' ? [30, 50, 30] : 8);
    }
  } catch { /* ignore */ }
}

function scrollTopNow() {
  if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
}

function CardHead({ Icon, title }: { Icon: React.ElementType; title: string }) {
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl flex items-center justify-center shrink-0" style={{ background: 'rgba(124,58,237,0.08)' }}><Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#7C3AED]" /></div>
      <span className="text-sm sm:text-base font-semibold text-[#0F172A] truncate">{title}</span>
    </div>
  );
}

function SideFact({ Icon, label, value }: { Icon: React.ElementType; label: string; value: string }) {
  return (
    <div className="flex items-start gap-2 min-w-0">
      <span className="w-7 h-7 rounded-lg bg-[#F6F5FB] flex items-center justify-center shrink-0"><Icon className="w-3.5 h-3.5 text-[#7C3AED]" /></span>
      <div className="min-w-0">
        <dt className="text-[10px] uppercase tracking-wide font-semibold text-[#94a3b8]">{label}</dt>
        <dd className="text-[13px] font-semibold text-[#0F172A] truncate">{value}</dd>
      </div>
    </div>
  );
}

function Radio({ on }: { on: boolean }) {
  return (
    <span className="w-5 h-5 rounded-full border-2 flex-shrink-0 flex items-center justify-center transition-colors"
      style={{ borderColor: on ? '#7C3AED' : '#cbd5e1', background: on ? '#7C3AED' : '#fff' }}>
      {on && <span className="w-2 h-2 rounded-full bg-white" />}
    </span>
  );
}

function OptionCard({ selected, onClick, badge, title, titleExtra, sub, note, price }: {
  selected: boolean; onClick: () => void; badge?: string; title: string; titleExtra?: string;
  sub: string; note?: string; price: string;
}) {
  return (
    <button type="button" onClick={onClick} role="radio" aria-checked={selected}
      className="w-full text-left p-3.5 sm:p-5 transition-all relative rounded-2xl sm:rounded-[20px] active:scale-[0.995]"
      style={selected
        ? { background: 'linear-gradient(135deg,rgba(124,58,237,0.06),rgba(147,51,234,0.02))', border: '2px solid #7C3AED', boxShadow: '0 0 0 4px rgba(124,58,237,0.08)' }
        : { background: '#fff', border: '2px solid #E2E8F0', boxShadow: '0 8px 24px rgba(15,23,42,0.05)' }}>
      {badge && <span className="absolute -top-2.5 left-4 sm:left-5 text-[11px] font-bold px-3 py-0.5 rounded-full text-white" style={{ background: PURPLE_GRAD }}>{badge}</span>}
      <div className="flex items-start gap-3">
        <span className="mt-0.5"><Radio on={selected} /></span>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-3">
            <p className="font-semibold text-[#0F172A]">{title}{titleExtra && <span className="text-sm font-normal text-[#64748B]"> {titleExtra}</span>}</p>
            <p className={`text-base sm:text-xl font-bold shrink-0 whitespace-nowrap ${selected ? 'text-[#7C3AED]' : 'text-[#0F172A]'}`}>{price}</p>
          </div>
          <p className="text-[13px] sm:text-sm text-[#64748B] mt-0.5">{sub}</p>
          {note && <p className="text-xs text-emerald-600 mt-1 font-medium">{note}</p>}
        </div>
      </div>
    </button>
  );
}

function SummaryRow({ label, value, tone }: { label: React.ReactNode; value: string; tone?: 'good' | 'warn' }) {
  const color = tone === 'good' ? 'text-emerald-600' : tone === 'warn' ? 'text-amber-600' : '';
  return (
    <div className="flex justify-between gap-3">
      <span className={`flex items-center gap-1 min-w-0 ${color || 'text-[#64748B]'}`}>{label}</span>
      <span className={`font-semibold whitespace-nowrap ${color || 'text-[#0F172A]'}`}>{value}</span>
    </div>
  );
}

// Bottom sheet on phones, centred dialog on larger screens.
function Sheet({ children, onClose, labelledBy, flush }: { children: React.ReactNode; onClose: () => void; labelledBy: string; flush?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="bk-backdrop fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] sm:p-4"
      onClick={onClose} role="presentation">
      <div role="dialog" aria-modal="true" aria-labelledby={labelledBy} onClick={(e) => e.stopPropagation()}
        className={`bk-sheet w-full sm:max-w-md bg-white rounded-t-[28px] sm:rounded-[28px] shadow-2xl max-h-[90dvh] overflow-y-auto overscroll-contain ${flush ? 'pt-3' : 'px-5 sm:px-6 pt-3'}`}
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}>
        <div className="w-10 h-1 rounded-full bg-slate-200 mx-auto mb-4 sm:hidden" aria-hidden="true" />
        <div className={flush ? '' : 'sm:pt-3'}>{children}</div>
      </div>
    </div>
  );
}
