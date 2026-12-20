'use client';

import { ValuePlaceholder } from '@/components/admin/SkeletonParts';
import { BookingRows, BookingCards } from '@/components/admin/BookingTripSkeletons';
import { AdminPageReveal } from '@/components/admin/AdminPageReveal';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  type LucideIcon,
  AlertCircle,
  ArrowUpDown,
  Copy,
  Loader2,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Phone,
  Plus,
  AlertTriangle,
  Banknote,
  Calendar,
  CheckCircle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Eye,
  Gift,
  IndianRupee,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { bookingStatusLabel, effectiveBookingStatus } from '@/lib/booking-status-labels';
import { moneyOf } from '@/lib/booking-money';
import { isPartnerBooking, partnerMoneyOf } from '@/lib/partner-money';
import OfflineBookingForm from '@/components/admin/OfflineBookingForm';
import styles from './bookings-page.module.css';

type Booking = any;
type FilterKey =
  | 'all'
  | 'needs_review'
  | 'pending'
  | 'seat_locked'
  | 'confirmed'
  | 'cancelled'
  | 'referrals'
  | 'upcoming'
  | 'today'
  | 'week';

type Toast = { type: 'success' | 'error'; message: string } | null;

const bookingStatuses = [
  'pending',
  'seat_locked',
  'confirmed',
  'cancelled',
  'rejected',
  'referred',
  'on_trip',
  'completed',
  'remaining_submitted',
];

const paymentStates = [
  'paid',
  'partial',
  'unpaid',
  'pending_verification',
  'failed',
  'rejected',
  'refunded',
  'partially_refunded',
  'pending',
  'cash_pending',
];

const paymentMethods = ['razorpay', 'manual', 'cash', 'wallet'];
const paymentOptions = ['seat_lock', 'full'];
const activeBookingStatuses = ['pending', 'seat_locked', 'confirmed', 'remaining_submitted'];

const rejectionReasons = [
  { value: 'fake_payment', label: 'Fake Payment / Invalid Transaction ID' },
  { value: 'fake_details', label: 'Fake Details / Invalid Information' },
  { value: 'seats_full', label: 'Seats Full' },
  { value: 'other', label: 'Other (specify in notes)' },
];

const fmtMoney = (value: number) =>
  `\u20B9${Math.round(Number(value) || 0).toLocaleString('en-IN')}`;

const fmtDate = (value?: string | null, includeTime = false) => {
  if (!value) return 'Not set';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not set';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(includeTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
};

const titleCase = (value?: string | null) =>
  String(value || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

function customerName(booking: Booking) {
  const profileName = `${booking.profiles?.first_name || ''} ${booking.profiles?.last_name || ''}`.trim();
  return booking.primary_passenger_name || profileName || 'Unknown customer';
}

function customerInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'BK';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function customerContact(booking: Booking) {
  return (
    booking.primary_passenger_email ||
    booking.profiles?.email ||
    booking.primary_passenger_phone ||
    booking.profiles?.phone ||
    'No contact'
  );
}

function departureDate(booking: Booking) {
  return booking.departure_date || booking.trips?.start_date || null;
}

function pickup(booking: Booking) {
  return booking.pickup_point || booking.pickup_location || '';
}

function optionLabel(booking: Booking) {
  if (booking.payment_mode === 'cash') return 'Pay in Person';
  if (
    booking.payment_method === 'seat_lock' ||
    booking.booking_status === 'seat_locked' ||
    booking.booking_status === 'remaining_submitted'
  )
    return 'Seat Lock';
  if (booking.payment_method === 'full') return 'Full Payment';
  return booking.payment_method ? titleCase(booking.payment_method) : 'Not selected';
}

function optionKey(booking: Booking) {
  if (booking.payment_mode === 'cash') return 'cash';
  if (
    booking.payment_method === 'seat_lock' ||
    booking.booking_status === 'seat_locked' ||
    booking.booking_status === 'remaining_submitted'
  )
    return 'seat_lock';
  if (booking.payment_method === 'full') return 'full';
  return String(booking.payment_method || '').toLowerCase();
}

function methodKey(booking: Booking) {
  return String(
    booking.payment_mode || booking.payment_transactions?.[0]?.payment_mode || ''
  ).toLowerCase();
}

function methodLabel(booking: Booking) {
  const key = methodKey(booking);
  if (key === 'razorpay') return 'Razorpay';
  if (key === 'manual') return 'Manual UPI / QR';
  if (key === 'cash') return 'Cash / Offline';
  if (key === 'wallet') return 'Wallet';
  return key ? titleCase(key) : 'Not recorded';
}

function latestTxn(booking: Booking) {
  return [...(booking.payment_transactions || [])].sort(
    (a: any, b: any) =>
      new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
  )[0];
}

function hasPendingTransaction(booking: Booking) {
  return (booking.payment_transactions || []).some(
    (p: any) => p.payment_status === 'pending'
  );
}

function needsReview(booking: Booking) {
  return (
    hasPendingTransaction(booking) ||
    (booking.payment_mode === 'cash' &&
      ['cash_pending', 'pending_cash'].includes(String(booking.payment_status)))
  );
}

function isReferralBooking(booking: Booking) {
  return Boolean(
    isPartnerBooking(booking) ||
      booking.referral_partner ||
      Number(booking.referral_commission || 0) > 0
  );
}

function partnerLabel(booking: Booking) {
  return booking.partner?.name || booking.referral_partner || 'Partner not set';
}

function partnerMoney(booking: Booking) {
  return partnerMoneyOf(booking, booking.trips, booking.partner_settlements || []);
}

/** Our margin on a partner booking (customer price − partner price). */
function commissionAmount(booking: Booking) {
  const m = partnerMoney(booking);
  if (m.isLegacy && (booking.referral_commission == null || booking.referral_commission === '')) return null;
  return m.margin;
}

/** One-line settlement state for a partner booking. */
function settlementLine(booking: Booking): { text: string; tone: string } {
  const m = partnerMoney(booking);
  if (m.state === 'untracked') return { text: 'Settlement not tracked', tone: 'text-slate-500' };
  if (m.state === 'they_owe') return { text: `Partner owes you ${fmtMoney(-m.balance)}`, tone: 'text-emerald-700' };
  if (m.state === 'we_owe') return { text: `You owe partner ${fmtMoney(m.balance)}`, tone: 'text-amber-700' };
  return { text: 'Settled with partner', tone: 'text-slate-600' };
}

function paymentState(booking: Booking) {
  const pendingTxn = (booking.payment_transactions || []).find(
    (p: any) => p.payment_status === 'pending'
  );
  if (pendingTxn) return 'pending_verification';
  const rejectedTxn = latestTxn(booking)?.payment_status === 'rejected';
  if (rejectedTxn || booking.payment_status === 'rejected') return 'rejected';
  if (['failed', 'cancelled'].includes(String(booking.payment_status)))
    return String(booking.payment_status);
  if (['cash_pending', 'pending_cash'].includes(String(booking.payment_status)))
    return 'unpaid';
  const money = moneyOf(booking);
  if (money.refunded > 0 && money.paid <= 0.5) return 'refunded';
  if (money.refunded > 0) return 'partially_refunded';
  if (money.status === 'pending') return money.paid > 0 ? 'partial' : 'unpaid';
  return money.status;
}

function badgeClasses(kind: 'booking' | 'payment', status: string) {
  if (['paid', 'confirmed', 'verified'].includes(status))
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (['partial', 'seat_locked', 'remaining_submitted', 'pending'].includes(status))
    return 'bg-amber-50 text-amber-700 border-amber-200';
  if (['pending_verification', 'referred', 'on_trip', 'completed'].includes(status))
    return 'bg-[#F3EEFF] text-[#7541F5] border-[#DDD6FE]';
  if (['failed', 'rejected', 'cancelled'].includes(status))
    return 'bg-rose-50 text-rose-700 border-rose-200';
  if (['refunded', 'partially_refunded'].includes(status))
    return 'bg-rose-50 text-rose-700 border-rose-200';
  return kind === 'payment'
    ? 'bg-slate-50 text-slate-700 border-slate-200'
    : 'bg-slate-100 text-slate-700 border-slate-200';
}

function statusLabel(status: string, kind: 'booking' | 'payment' = 'payment') {
  if (kind === 'booking')
    return status === 'referred' ? 'Partner Booking' : bookingStatusLabel(status);
  if (status === 'pending_verification') return 'Pending Verification';
  if (status === 'unpaid') return 'Not Collected';
  if (status === 'partial') return 'Partial';
  return titleCase(status || 'pending');
}

function bookingStatus(booking: Booking) {
  if (isReferralBooking(booking) && booking.booking_status === 'referred')
    return 'confirmed';
  return effectiveBookingStatus(
    booking.booking_status || 'pending',
    departureDate(booking),
    booking.trips?.end_date
  );
}

function actionLabel(booking: Booking) {
  if (hasPendingTransaction(booking)) return 'Review Payment';
  if (
    booking.payment_mode === 'cash' &&
    ['cash_pending', 'pending_cash'].includes(String(booking.payment_status))
  )
    return 'Review Booking';
  return 'View';
}

function compactActionLabel(booking: Booking) {
  return actionLabel(booking).startsWith('Review') ? 'Review' : 'View';
}

function actionHref(booking: Booking) {
  return `/admin/bookings/${booking.id}`;
}

const selectClass =
  'h-9 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 shadow-none outline-none transition focus:border-[#7541F5] focus:ring-1 focus:ring-[#7541F5]/20 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400';

function SortIcon() {
  return (
    <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
  );
}

export default function AdminBookingsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [advancedFiltersOpen, setAdvancedFiltersOpen] = useState(false);
  const [rowMenu, setRowMenu] = useState<string | null>(null);
  // Phone/tablet: the booking whose action sheet is open.
  const [sheetBooking, setSheetBooking] = useState<Booking | null>(null);
  const [deleteBooking, setDeleteBooking] = useState<Booking | null>(null);
  // Set when the booking turned out to have money paid (needs typed DELETE).
  const [paidDelete, setPaidDelete] = useState<{ message: string; held: number } | null>(null);
  const [deleteTyped, setDeleteTyped] = useState('');
  const [deletingBookingId, setDeletingBookingId] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast>(null);

  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [selectedTransaction, setSelectedTransaction] = useState<any>(null);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showCashPaymentModal, setShowCashPaymentModal] = useState(false);
  const [showOfflineModal, setShowOfflineModal] = useState(false);

  const [reviewNotes, setReviewNotes] = useState('');
  const [rejectionReason, setRejectionReason] = useState('fake_payment');
  const [reviewing, setReviewing] = useState(false);
  const [cashAmountPaid, setCashAmountPaid] = useState('');
  const [cashNotes, setCashNotes] = useState('');
  const [approvingCash, setApprovingCash] = useState(false);

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const initial = (key: string, fallback = '') => searchParams.get(key) || fallback;
  const [search, setSearch] = useState(initial('q'));
  const [debouncedSearch, setDebouncedSearch] = useState(search);
  const [tripId, setTripId] = useState(initial('trip', 'all'));
  // Dashboard counts are based on creation in IST, independent of departure filters.
  const [cohort, setCohort] = useState(() => {
    const from = initial('createdFrom'), to = initial('createdTo');
    const start = Date.parse(from + 'T00:00:00+05:30');
    const end = Date.parse(to + 'T23:59:59.999+05:30');
    return start <= end ? { from, to, start, end, seated: initial('seated') === '1' } : null;
  });
  const [dateFrom, setDateFrom] = useState(initial('from'));
  const [dateTo, setDateTo] = useState(initial('to'));
  const [bookingFilter, setBookingFilter] = useState(initial('bookingStatus', 'all'));
  const [paymentFilter, setPaymentFilter] = useState(initial('paymentStatus', 'all'));
  const [methodFilter, setMethodFilter] = useState(initial('paymentMethod', 'all'));
  const [optionFilter, setOptionFilter] = useState(initial('paymentOption', 'all'));
  const [sourceFilter, setSourceFilter] = useState(initial('source', 'all'));
  const [sortBy, setSortBy] = useState(initial('sort', 'created_desc'));
  const [quick, setQuick] = useState<FilterKey>(
    (initial('quick', 'all') as FilterKey) || 'all'
  );

  const fetchBookings = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/admin/bookings', { cache: 'no-store' });
      const payload = await response.json();
      if (!response.ok)
        throw new Error(payload.error || 'Failed to fetch bookings');
      setBookings(payload.bookings || []);
      setSummary(payload.summary || null);
    } catch (err: any) {
      setError(err.message || 'Bookings could not be loaded');
      setBookings([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBookings();
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(t);
  }, [search]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!rowMenu) return;
    const close = () => setRowMenu(null);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [rowMenu]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (debouncedSearch) params.set('q', debouncedSearch);
    if (tripId !== 'all') params.set('trip', tripId);
    if (cohort) {
      params.set('createdFrom', cohort.from);
      params.set('createdTo', cohort.to);
      if (cohort.seated) params.set('seated', '1');
    }
    if (dateFrom) params.set('from', dateFrom);
    if (dateTo) params.set('to', dateTo);
    if (bookingFilter !== 'all') params.set('bookingStatus', bookingFilter);
    if (paymentFilter !== 'all') params.set('paymentStatus', paymentFilter);
    if (methodFilter !== 'all') params.set('paymentMethod', methodFilter);
    if (optionFilter !== 'all') params.set('paymentOption', optionFilter);
    if (sourceFilter !== 'all') params.set('source', sourceFilter);
    if (sortBy !== 'created_desc') params.set('sort', sortBy);
    if (quick !== 'all') params.set('quick', quick);
    const next = params.toString()
      ? `/admin/bookings?${params.toString()}`
      : '/admin/bookings';
    router.replace(next, { scroll: false });
  }, [
    debouncedSearch,
    tripId,
    cohort,
    dateFrom,
    dateTo,
    bookingFilter,
    paymentFilter,
    methodFilter,
    optionFilter,
    sourceFilter,
    sortBy,
    quick,
    router,
  ]);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [
    debouncedSearch,
    tripId,
    cohort,
    dateFrom,
    dateTo,
    bookingFilter,
    paymentFilter,
    methodFilter,
    optionFilter,
    sourceFilter,
    sortBy,
    quick,
  ]);

  const trips = useMemo(() => {
    const map = new Map<string, { id: string; label: string }>();
    bookings.forEach((b) => {
      if (b.trip_id)
        map.set(b.trip_id, {
          id: b.trip_id,
          label: b.trips?.title || b.trips?.destination || b.trip_id,
        });
    });
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [bookings]);

  const filteredBookings = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const weekEnd = new Date(today);
    weekEnd.setDate(today.getDate() + 7);

    let rows = bookings.filter((booking) => {
      if (cohort) {
        const created = Date.parse(booking.created_at);
        if (!(created >= cohort.start && created <= cohort.end)) return false;
        if (['cancelled', 'rejected'].includes(booking.booking_status)) return false;
        if (cohort.seated && !['confirmed', 'seat_locked', 'remaining_submitted', 'on_trip', 'completed'].includes(booking.booking_status)) return false;
      }
      const haystack = [
        booking.id,
        customerName(booking),
        customerContact(booking),
        booking.primary_passenger_phone,
        booking.profiles?.phone,
        booking.trips?.title,
        booking.trips?.destination,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      if (debouncedSearch && !haystack.includes(debouncedSearch.toLowerCase()))
        return false;
      if (tripId !== 'all' && booking.trip_id !== tripId) return false;

      const dep = departureDate(booking);
      if (dateFrom && (!dep || dep < dateFrom)) return false;
      if (dateTo && (!dep || dep > dateTo)) return false;
      if (
        bookingFilter !== 'all' &&
        bookingStatus(booking) !== bookingFilter &&
        booking.booking_status !== bookingFilter
      )
        return false;
      if (paymentFilter !== 'all' && paymentState(booking) !== paymentFilter)
        return false;
      if (methodFilter !== 'all' && methodKey(booking) !== methodFilter)
        return false;
      if (optionFilter !== 'all' && optionKey(booking) !== optionFilter)
        return false;
      if (sourceFilter === 'direct' && isReferralBooking(booking)) return false;
      if (sourceFilter === 'referral' && !isReferralBooking(booking)) return false;
      if (sourceFilter === 'partner_owes' && (!isReferralBooking(booking) || partnerMoney(booking).state !== 'they_owe')) return false;
      if (sourceFilter === 'we_owe' && (!isReferralBooking(booking) || partnerMoney(booking).state !== 'we_owe')) return false;
      if (quick === 'needs_review' && !needsReview(booking)) return false;
      if (quick === 'referrals' && !isReferralBooking(booking)) return false;
      if (
        ['pending', 'seat_locked', 'confirmed', 'cancelled'].includes(quick) &&
        booking.booking_status !== quick
      )
        return false;
      if (quick === 'upcoming') return dep ? new Date(dep) >= today : false;
      if (quick === 'today')
        return dep ? new Date(dep).toDateString() === today.toDateString() : false;
      if (quick === 'week') {
        if (!dep) return false;
        const d = new Date(dep);
        return d >= today && d <= weekEnd;
      }
      return true;
    });

    rows = [...rows].sort((a, b) => {
      if (sortBy === 'departure_asc')
        return String(departureDate(a) || '').localeCompare(
          String(departureDate(b) || '')
        );
      if (sortBy === 'amount_desc') return moneyOf(b).owed - moneyOf(a).owed;
      if (sortBy === 'due_desc')
        return moneyOf(b).remaining - moneyOf(a).remaining;
      if (sortBy === 'status')
        return bookingStatus(a).localeCompare(bookingStatus(b));
      return (
        new Date(b.created_at || 0).getTime() -
        new Date(a.created_at || 0).getTime()
      );
    });

    return rows;
  }, [
    bookings,
    debouncedSearch,
    tripId,
    cohort,
    dateFrom,
    dateTo,
    bookingFilter,
    paymentFilter,
    methodFilter,
    optionFilter,
    sourceFilter,
    quick,
    sortBy,
  ]);

  const visibleMethods = paymentMethods.filter((method) =>
    bookings.some((b) => methodKey(b) === method)
  );
  const visibleOptions = paymentOptions.filter((option) =>
    bookings.some((b) => optionKey(b) === option)
  );

  // Every active filter as a removable chip. Quick chips show their own state,
  // so they are not repeated here.
  const activeFilters = [
    cohort && { label: (cohort.seated ? 'Seated' : 'Active') + ' · created ' + cohort.from + ' – ' + cohort.to + ' IST', clear: () => setCohort(null) },
    debouncedSearch && { label: `“${debouncedSearch}”`, clear: () => { setSearch(''); setDebouncedSearch(''); } },
    tripId !== 'all' && { label: trips.find((t) => t.id === tripId)?.label || 'Trip', clear: () => setTripId('all') },
    dateFrom && { label: `From ${fmtDate(dateFrom)}`, clear: () => setDateFrom('') },
    dateTo && { label: `To ${fmtDate(dateTo)}`, clear: () => setDateTo('') },
    bookingFilter !== 'all' && { label: statusLabel(bookingFilter, 'booking'), clear: () => setBookingFilter('all') },
    paymentFilter !== 'all' && { label: `Payment: ${statusLabel(paymentFilter)}`, clear: () => setPaymentFilter('all') },
    methodFilter !== 'all' && { label: methodFilter === 'manual' ? 'Manual UPI / QR' : methodFilter === 'cash' ? 'Cash / Offline' : titleCase(methodFilter), clear: () => setMethodFilter('all') },
    optionFilter !== 'all' && { label: optionFilter === 'seat_lock' ? 'Seat Lock' : optionFilter === 'cash' ? 'Pay in Person' : titleCase(optionFilter), clear: () => setOptionFilter('all') },
    sourceFilter !== 'all' && {
      label: sourceFilter === 'referral' ? 'Partner bookings' : sourceFilter === 'partner_owes' ? 'Partner owes you' : sourceFilter === 'we_owe' ? 'You owe partner' : 'Direct',
      clear: () => setSourceFilter('all'),
    },
  ].filter(Boolean) as { label: string; clear: () => void }[];

  const activeAdvancedCount = [
    bookingFilter !== 'all',
    paymentFilter !== 'all',
    methodFilter !== 'all',
    optionFilter !== 'all',
    sourceFilter !== 'all',
    sortBy !== 'created_desc',
  ].filter(Boolean).length;

  const clearFilters = () => {
    setCohort(null);
    setSearch('');
    setDebouncedSearch('');
    setTripId('all');
    setDateFrom('');
    setDateTo('');
    setBookingFilter('all');
    setPaymentFilter('all');
    setMethodFilter('all');
    setOptionFilter('all');
    setSourceFilter('all');
    setQuick('all');
    setSortBy('created_desc');
    setCurrentPage(1);
  };

  const openPaymentModal = (booking: Booking, transaction?: any) => {
    setSelectedBooking(booking);
    setSelectedTransaction(
      transaction ||
        (booking.payment_transactions || []).find(
          (p: any) => p.payment_status === 'pending'
        ) ||
        null
    );
    setReviewNotes('');
    setRejectionReason('fake_payment');
    setShowPaymentModal(true);
  };

  const openCashPaymentModal = (booking: Booking) => {
    const money = moneyOf(booking);
    setSelectedBooking(booking);
    setCashAmountPaid(money.remaining > 0 ? String(money.remaining) : '');
    setCashNotes('');
    setShowCashPaymentModal(true);
  };

  const handlePrimaryAction = (booking: Booking) => {
    if (hasPendingTransaction(booking)) {
      openPaymentModal(booking);
      return;
    }
    if (
      booking.payment_mode === 'cash' &&
      ['cash_pending', 'pending_cash'].includes(String(booking.payment_status))
    ) {
      openCashPaymentModal(booking);
      return;
    }
    router.push(actionHref(booking));
  };

  const handleReviewPayment = async (
    transaction: any,
    status: 'verified' | 'rejected'
  ) => {
    if (!transaction?.id) return setToast({ type: 'error', message: 'Invalid transaction data' });
    if (status === 'rejected' && !rejectionReason)
      return setToast({ type: 'error', message: 'Please select a rejection reason' });
    setReviewing(true);
    try {
      const response = await fetch(
        '/api/admin/bookings/review-payment-transaction',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            transactionId: transaction.id,
            status,
            reviewNotes: reviewNotes || null,
            rejectionReason:
              status === 'rejected'
                ? rejectionReasons.find((r) => r.value === rejectionReason)?.label ||
                  rejectionReason
                : null,
          }),
        }
      );
      const payload = await response.json();
      if (!response.ok)
        throw new Error(payload.error || 'Failed to review payment');
      setShowPaymentModal(false);
      setSelectedBooking(null);
      setSelectedTransaction(null);
      setToast({ type: 'success', message: status === 'verified' ? 'Payment verified.' : 'Payment rejected.' });
      await fetchBookings();
    } catch (err: any) {
      setToast({ type: 'error', message: err.message || 'Failed to update payment' });
    } finally {
      setReviewing(false);
    }
  };

  const handleApproveCashPayment = async () => {
    if (
      !selectedBooking ||
      !cashAmountPaid ||
      parseFloat(cashAmountPaid) <= 0
    )
      return setToast({ type: 'error', message: 'Please enter a valid amount' });
    setApprovingCash(true);
    try {
      const response = await fetch(
        '/api/admin/bookings/approve-cash-payment',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            bookingId: selectedBooking.id,
            amountPaid: parseFloat(cashAmountPaid),
            notes: cashNotes || null,
          }),
        }
      );
      const payload = await response.json();
      if (!response.ok)
        throw new Error(payload.error || 'Failed to approve cash payment');
      setShowCashPaymentModal(false);
      setSelectedBooking(null);
      setToast({ type: 'success', message: 'Cash payment recorded.' });
      await fetchBookings();
    } catch (err: any) {
      setToast({ type: 'error', message: err.message || 'Failed to approve cash payment' });
    } finally {
      setApprovingCash(false);
    }
  };

  const requestDeleteBooking = (booking: Booking) => {
    setRowMenu(null);
    setPaidDelete(null);
    setDeleteTyped('');
    setDeleteBooking(booking);
  };

  const confirmDeleteBooking = async () => {
    if (!deleteBooking || deletingBookingId) return;
    // Second step for a booking with money paid: must type DELETE.
    if (paidDelete && deleteTyped.trim().toUpperCase() !== 'DELETE') return;
    setDeletingBookingId(deleteBooking.id);
    try {
      const response = await fetch(
        `/api/admin/bookings/${deleteBooking.id}${paidDelete ? '?confirm=paid' : ''}`,
        { method: 'DELETE' },
      );
      const payload = await response.json().catch(() => ({}));
      if (response.status === 409 && payload.code === 'HAS_PAYMENTS' && !paidDelete) {
        setPaidDelete({ message: payload.error, held: Number(payload.held) || 0 });
        return;
      }
      if (!response.ok)
        throw new Error(payload.error || 'Failed to delete booking');
      setToast({
        type: 'success',
        message: paidDelete
          ? 'Booking deleted. A copy of its payments is kept in the activity log.'
          : 'Booking deleted.',
      });
      setDeleteBooking(null);
      setPaidDelete(null);
      setDeleteTyped('');
      await fetchBookings();
    } catch (err: any) {
      setToast({
        type: 'error',
        message: err.message || 'Failed to delete booking',
      });
    } finally {
      setDeletingBookingId(null);
    }
  };

  const partnerRows = bookings.filter(isReferralBooking);
  const localPartnerCommission = partnerRows.reduce((sum, booking) => {
    const amount = commissionAmount(booking);
    return amount != null && Number.isFinite(amount) ? sum + amount : sum;
  }, 0);
  const localPartnerBookings = partnerRows.length;
  // Per-booking settlement totals (lump-sum settlements are on the Partners page).
  const localPartnerOwes = partnerRows.reduce((s, b) => {
    const m = partnerMoney(b);
    return m.balance < 0 ? s - m.balance : s;
  }, 0);
  const localWeOwe = partnerRows.reduce((s, b) => {
    const m = partnerMoney(b);
    return m.balance > 0 ? s + m.balance : s;
  }, 0);

  const summaryData = summary
    ? {
        ...summary,
        referralCommission: {
          total: localPartnerCommission,
          count: localPartnerBookings,
          theyOwe: localPartnerOwes,
          weOwe: localWeOwe,
        },
      }
    : {
        collected: bookings
          .filter((b) => activeBookingStatuses.includes(String(b.booking_status)))
          .reduce((sum, b) => sum + moneyOf(b).paid, 0),
        outstanding: bookings
          .filter((b) => activeBookingStatuses.includes(String(b.booking_status)))
          .reduce((sum, b) => sum + moneyOf(b).remaining, 0),
        needsReview: bookings.filter(needsReview).length,
        totalBookings: bookings.length,
        activeBookings: bookings.filter((b) =>
          activeBookingStatuses.includes(String(b.booking_status))
        ).length,
        byBookingStatus: {},
        referralCommission: {
          total: localPartnerCommission,
          count: localPartnerBookings,
          theyOwe: localPartnerOwes,
          weOwe: localWeOwe,
        },
      };

  // Pagination calculations
  const totalCount = filteredBookings.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalCount);
  const paginatedBookings = useMemo(() => {
    return filteredBookings.slice(startIndex, endIndex);
  }, [filteredBookings, startIndex, endIndex]);

  const pageNumbers = useMemo(() => {
    if (totalPages <= 5) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    if (currentPage <= 3) {
      return [1, 2, 3, 4, '...', totalPages];
    }
    if (currentPage >= totalPages - 2) {
      return [
        1,
        '...',
        totalPages - 3,
        totalPages - 2,
        totalPages - 1,
        totalPages,
      ];
    }
    return [
      1,
      '...',
      currentPage - 1,
      currentPage,
      currentPage + 1,
      '...',
      totalPages,
    ];
  }, [currentPage, totalPages]);

  const quickChips: { key: FilterKey; label: string; count?: number }[] = [
    { key: 'all', label: 'All' },
    { key: 'needs_review', label: 'Needs review', count: summaryData.needsReview || 0 },
    { key: 'upcoming', label: 'Upcoming' },
    { key: 'today', label: 'Today' },
    { key: 'week', label: 'This week' },
    { key: 'pending', label: 'Pending' },
    { key: 'seat_locked', label: 'Seat locked' },
    { key: 'confirmed', label: 'Confirmed' },
    { key: 'cancelled', label: 'Cancelled' },
    { key: 'referrals', label: 'Partner' },
  ];

  // Filters the phone sheet covers (search and quick chips stay on the bar).
  const sheetFilterCount = [
    tripId !== 'all',
    Boolean(dateFrom),
    Boolean(dateTo),
    bookingFilter !== 'all',
    paymentFilter !== 'all',
    methodFilter !== 'all',
    optionFilter !== 'all',
    sourceFilter !== 'all',
  ].filter(Boolean).length;
  const desktopFilterCount = activeAdvancedCount - (sortBy !== 'created_desc' ? 1 : 0);

  const sortLabel = SORT_OPTIONS.find((o) => o.value === sortBy)?.label || 'Newest booked';
  const isCashPending = (booking: Booking) =>
    booking.payment_mode === 'cash' &&
    ['cash_pending', 'pending_cash'].includes(String(booking.payment_status));

  const copyId = async (booking: Booking) => {
    try {
      await navigator.clipboard.writeText(booking.id);
      setToast({ type: 'success', message: 'Booking ID copied.' });
    } catch {
      setToast({ type: 'error', message: 'Could not copy the booking ID.' });
    }
  };

  /* Desktop row menu: a small popover. Rows near the bottom open upwards so the
   * table's scroll box never clips it. */
  const renderActionMenu = (booking: Booking, openUp = false) => (
    <div className="relative inline-block text-left" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setRowMenu(rowMenu === booking.id ? null : booking.id);
        }}
        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7541F5]/30 ${
          rowMenu === booking.id
            ? 'border-[#DDD6FE] bg-[#F3EEFF] text-[#7541F5]'
            : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-800'
        }`}
        aria-label={`Booking actions for ${customerName(booking)}`}
        aria-haspopup="menu"
        aria-expanded={rowMenu === booking.id}
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>

      {rowMenu === booking.id && (
        <div
          className={`absolute right-0 z-50 w-52 rounded-xl border border-slate-200 bg-white p-1 text-left text-xs shadow-[0_12px_32px_-8px_rgba(15,23,42,0.18)] ${
            openUp ? `bottom-full mb-1.5 ${styles.popUp}` : `top-full mt-1.5 ${styles.pop}`
          }`}
          role="menu"
          onClick={(e) => e.stopPropagation()}
        >
          <MenuItem icon={Eye} label="Open booking" onClick={() => router.push(actionHref(booking))} />
          {hasPendingTransaction(booking) && (
            <MenuItem icon={CheckCircle} label="Review payment" tone="violet" onClick={() => { setRowMenu(null); openPaymentModal(booking); }} />
          )}
          {isCashPending(booking) && (
            <MenuItem icon={Banknote} label="Record cash payment" tone="amber" onClick={() => { setRowMenu(null); openCashPaymentModal(booking); }} />
          )}
          <MenuItem icon={Copy} label="Copy booking ID" onClick={() => { setRowMenu(null); copyId(booking); }} />
          <div className="my-1 border-t border-slate-100" />
          <MenuItem icon={Trash2} label="Delete booking" tone="rose" onClick={() => requestDeleteBooking(booking)} />
        </div>
      )}
    </div>
  );

  const phoneOf = (booking: Booking) =>
    String(booking.primary_passenger_phone || booking.profiles?.phone || '').replace(/[^\d+]/g, '');

  const filterFields = (big: boolean) => {
    const cls = `${selectClass} appearance-none pr-8 ${big ? '!h-11 !rounded-xl !text-sm' : ''}`;
    return {
      trip: (
        <Field label="Trip">
          <div className="relative">
            <select value={tripId} onChange={(e) => setTripId(e.target.value)} className={cls} aria-label="Trip">
              <option value="all">All trips</option>
              {trips.map((trip) => <option key={trip.id} value={trip.id}>{trip.label}</option>)}
            </select>
            <SortIcon />
          </div>
        </Field>
      ),
      booking: (
        <Field label="Booking status">
          <div className="relative">
            <select value={bookingFilter} onChange={(e) => setBookingFilter(e.target.value)} className={cls}>
              <option value="all">All statuses</option>
              {bookingStatuses.map((s) => <option key={s} value={s}>{statusLabel(s, 'booking')}</option>)}
            </select>
            <SortIcon />
          </div>
        </Field>
      ),
      payment: (
        <Field label="Payment status">
          <div className="relative">
            <select value={paymentFilter} onChange={(e) => setPaymentFilter(e.target.value)} className={cls}>
              <option value="all">All payment statuses</option>
              {paymentStates.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
            </select>
            <SortIcon />
          </div>
        </Field>
      ),
      method: (
        <Field label="Payment method">
          <div className="relative">
            <select value={methodFilter} onChange={(e) => setMethodFilter(e.target.value)} className={cls}>
              <option value="all">All methods</option>
              {visibleMethods.map((m) => (
                <option key={m} value={m}>{m === 'manual' ? 'Manual UPI / QR' : m === 'cash' ? 'Cash / Offline' : titleCase(m)}</option>
              ))}
            </select>
            <SortIcon />
          </div>
        </Field>
      ),
      option: (
        <Field label="Payment option">
          <div className="relative">
            <select value={optionFilter} onChange={(e) => setOptionFilter(e.target.value)} className={cls}>
              <option value="all">All options</option>
              {visibleOptions.map((o) => <option key={o} value={o}>{o === 'seat_lock' ? 'Seat Lock' : 'Full Payment'}</option>)}
              {bookings.some((b) => b.payment_mode === 'cash') && <option value="cash">Pay in Person</option>}
            </select>
            <SortIcon />
          </div>
        </Field>
      ),
      source: (
        <Field label="Booking source">
          <div className="relative">
            <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} className={cls}>
              <option value="all">All sources</option>
              <option value="direct">Direct</option>
              <option value="referral">Partner bookings</option>
              <option value="partner_owes">Partner owes you</option>
              <option value="we_owe">You owe partner</option>
            </select>
            <SortIcon />
          </div>
        </Field>
      ),
      dates: (
        <Field label="Departure between">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5">
            <input type="date" value={dateFrom} max={dateTo || undefined} onChange={(e) => setDateFrom(e.target.value)} className={`${selectClass} ${big ? '!h-11 !rounded-xl !text-sm' : ''}`} aria-label="Departure from date" />
            <span className="text-xs text-slate-400">–</span>
            <input type="date" value={dateTo} min={dateFrom || undefined} onChange={(e) => setDateTo(e.target.value)} className={`${selectClass} ${big ? '!h-11 !rounded-xl !text-sm' : ''}`} aria-label="Departure to date" />
          </div>
        </Field>
      ),
    };
  };
  const desktopFields = filterFields(false);
  const sheetFields = filterFields(true);

  const kpis = [
    {
      key: 'collected',
      label: 'Collected',
      value: fmtMoney(summaryData.collected),
      sub: 'Verified payments',
      icon: IndianRupee,
      tone: 'bg-emerald-50 text-emerald-600',
      valueTone: 'text-slate-900',
      active: paymentFilter === 'paid',
      ring: 'ring-emerald-300',
      onClick: () => setPaymentFilter(paymentFilter === 'paid' ? 'all' : 'paid'),
    },
    {
      key: 'outstanding',
      label: 'Outstanding',
      value: fmtMoney(summaryData.outstanding),
      sub: sortBy === 'due_desc' ? 'Sorted by highest due' : 'Tap to sort by due',
      icon: Clock,
      tone: 'bg-amber-50 text-amber-600',
      valueTone: 'text-amber-600',
      active: sortBy === 'due_desc',
      ring: 'ring-amber-300',
      onClick: () => setSortBy(sortBy === 'due_desc' ? 'created_desc' : 'due_desc'),
    },
    {
      key: 'review',
      label: 'Needs review',
      value: String(summaryData.needsReview || 0),
      sub: summaryData.needsReview ? 'Payments to check' : 'All caught up',
      icon: AlertTriangle,
      tone: summaryData.needsReview ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-500',
      valueTone: summaryData.needsReview ? 'text-amber-700' : 'text-slate-900',
      active: quick === 'needs_review',
      ring: 'ring-[#C4B5FD]',
      onClick: () => setQuick(quick === 'needs_review' ? 'all' : 'needs_review'),
    },
    {
      key: 'active',
      label: 'Active bookings',
      value: `${summaryData.activeBookings || 0}`,
      suffix: ` / ${summaryData.totalBookings || 0}`,
      sub: `${summaryData.byBookingStatus?.confirmed || 0} confirmed · ${summaryData.byBookingStatus?.seat_locked || 0} locked`,
      icon: Calendar,
      tone: 'bg-sky-50 text-sky-600',
      valueTone: 'text-slate-900',
      active: quick === 'upcoming',
      ring: 'ring-sky-300',
      onClick: () => setQuick(quick === 'upcoming' ? 'all' : 'upcoming'),
    },
    {
      key: 'partner',
      label: 'Partner margin',
      value: fmtMoney(summaryData.referralCommission?.total || 0),
      sub: `${summaryData.referralCommission?.count || 0} partner booking${Number(summaryData.referralCommission?.count || 0) === 1 ? '' : 's'}`,
      icon: Gift,
      tone: 'bg-[#F3EEFF] text-[#7541F5]',
      valueTone: 'text-[#7541F5]',
      active: quick === 'referrals',
      ring: 'ring-[#C4B5FD]',
      onClick: () => setQuick(quick === 'referrals' ? 'all' : 'referrals'),
    },
  ];

  const emptyState = (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-50 text-slate-400">
        <Search className="h-5 w-5" />
      </span>
      <p className="mt-3 text-sm font-semibold text-slate-800">No bookings found</p>
      <p className="mt-1 max-w-xs text-xs text-slate-500">
        {activeFilters.length > 0 ? 'Nothing matches these filters. Try removing one.' : 'New bookings will show up here.'}
      </p>
      {activeFilters.length > 0 && (
        <button onClick={clearFilters} className="mt-4 h-9 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 active:scale-95">
          Clear all filters
        </button>
      )}
    </div>
  );

  return (
    <div className="w-full space-y-3 sm:space-y-4">
      {(!loading) && <AdminPageReveal />}
      {/* ── Header ── */}
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#DDD6FE] bg-[#F3EEFF] text-[#7541F5] sm:flex">
            <Calendar className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">Bookings</h1>
            <p className="truncate text-xs text-slate-500 sm:text-sm">
              {loading && !bookings.length
                ? 'Loading bookings…'
                : <>{summaryData.totalBookings || bookings.length} bookings · {summaryData.activeBookings || 0} active{summaryData.needsReview ? <> · <span className="font-semibold text-amber-700">{summaryData.needsReview} to review</span></> : null}</>}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            onClick={fetchBookings}
            disabled={loading}
            className="inline-flex h-10 w-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 active:scale-95 disabled:opacity-60 sm:w-auto sm:px-3.5"
            aria-label="Refresh bookings"
            title="Refresh"
          >
            <RefreshCw className={`h-4 w-4 text-slate-500 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            onClick={() => setShowOfflineModal(true)}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#7541F5] px-3.5 text-sm font-semibold text-white shadow-sm shadow-[#7541F5]/25 transition hover:bg-[#6332DE] active:scale-95"
          >
            <Plus className="h-4 w-4" />
            <span className="sm:hidden">Add</span>
            <span className="hidden sm:inline">Add offline booking</span>
          </button>
        </div>
      </header>

      {/* ── Summary tiles: swipe on phones, one row on desktop ── */}
      <div className={`-mx-3 -my-1.5 flex snap-x snap-mandatory scroll-px-3 gap-2.5 overflow-x-auto px-3 py-1.5 sm:mx-0 sm:my-0 sm:py-0 sm:grid sm:grid-cols-3 sm:gap-3 sm:overflow-visible sm:px-0 xl:grid-cols-5 ${styles.noScrollbar}`}>
        {kpis.map((k, i) => {
          const Icon = k.icon;
          return (
            <button
              data-static key={k.key}
              type="button"
              onClick={k.onClick}
              aria-pressed={k.active}
              style={{ animationDelay: `${i * 40}ms` }}
              className={`${styles.rise} group relative w-[46%] min-w-[150px] shrink-0 snap-start rounded-2xl border bg-white p-3.5 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition active:scale-[0.98] sm:w-auto sm:min-w-0 sm:p-4 lg:hover:-translate-y-0.5 lg:hover:shadow-md ${
                k.active ? `border-transparent ring-2 ${k.ring}` : 'border-slate-200/80'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-[11px] font-medium text-slate-500 sm:text-xs">{k.label}</p>
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${k.tone}`}><Icon className="h-3.5 w-3.5" /></span>
              </div>
              <p className={`mt-1.5 truncate text-lg font-bold tabular-nums tracking-tight sm:text-xl ${k.valueTone}`}>
                {loading && !bookings.length ? <ValuePlaceholder /> : k.value}
                {(!loading || bookings.length > 0) && k.suffix && <span className="text-sm font-semibold text-slate-400">{k.suffix}</span>}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-slate-500">{loading && !bookings.length ? <ValuePlaceholder /> : k.sub}</p>
            </button>
          );
        })}
      </div>

      {/* ── Toolbar: sticky search + filters on phones, a card on desktop ── */}
      <div className={`${styles.stickyBar} sticky top-14 z-20 -mx-3 space-y-2 px-3 pb-2 pt-2 backdrop-blur-md lg:static lg:z-30 lg:mx-0 lg:space-y-0 lg:p-0 lg:backdrop-blur-none`}>
        <div className="lg:space-y-3 lg:rounded-2xl lg:border lg:border-slate-200/80 lg:bg-white lg:p-3.5 lg:shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, phone, ID…"
                enterKeyHint="search"
                className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-9 text-sm text-slate-800 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-[#7541F5] focus:ring-4 focus:ring-[#7541F5]/10 lg:h-10 lg:shadow-none"
                aria-label="Search by customer name, email, phone or booking ID"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Desktop: trip + dates inline */}
            <div className="hidden w-56 lg:block xl:w-64">
              <div className="relative">
                <select value={tripId} onChange={(e) => setTripId(e.target.value)} className={`${selectClass} appearance-none !h-10 pr-8`} aria-label="Trip">
                  <option value="all">All trips</option>
                  {trips.map((trip) => <option key={trip.id} value={trip.id}>{trip.label}</option>)}
                </select>
                <SortIcon />
              </div>
            </div>
            <div className="hidden items-center gap-1.5 lg:flex">
              <input type="date" value={dateFrom} max={dateTo || undefined} onChange={(e) => setDateFrom(e.target.value)} className={`${selectClass} !h-10 w-[138px]`} title="Departure from" aria-label="Departure from date" />
              <span className="text-xs text-slate-400">–</span>
              <input type="date" value={dateTo} min={dateFrom || undefined} onChange={(e) => setDateTo(e.target.value)} className={`${selectClass} !h-10 w-[138px]`} title="Departure to" aria-label="Departure to date" />
            </div>
            <button
              type="button"
              onClick={() => setAdvancedFiltersOpen(!advancedFiltersOpen)}
              className={`hidden h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition lg:inline-flex ${
                advancedFiltersOpen || desktopFilterCount > 0
                  ? 'border-[#DDD6FE] bg-[#F3EEFF] text-[#7541F5]'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
              aria-expanded={advancedFiltersOpen}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              More filters
              {desktopFilterCount > 0 && (
                <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-[#7541F5] px-1 text-[10px] font-bold text-white">{desktopFilterCount}</span>
              )}
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${advancedFiltersOpen ? 'rotate-180' : ''}`} />
            </button>

            {/* Phone/tablet: one button opens the filter sheet */}
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(true)}
              className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border shadow-sm transition active:scale-95 lg:hidden ${
                sheetFilterCount > 0 ? 'border-[#DDD6FE] bg-[#F3EEFF] text-[#7541F5]' : 'border-slate-200 bg-white text-slate-600'
              }`}
              aria-label={`Filters${sheetFilterCount ? ` (${sheetFilterCount} on)` : ''}`}
            >
              <SlidersHorizontal className="h-4 w-4" />
              {sheetFilterCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#7541F5] px-1 text-[10px] font-bold text-white ring-2 ring-white">{sheetFilterCount}</span>
              )}
            </button>
          </div>

          {/* Quick chips */}
          <div className={`-mx-3 mt-2 flex items-center gap-1.5 overflow-x-auto px-3 lg:mx-0 lg:mt-0 lg:px-0 ${styles.noScrollbar}`}>
            {quickChips.map((chip) => {
              const active = quick === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setQuick(chip.key)}
                  aria-pressed={active}
                  className={`inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-xs font-semibold transition active:scale-95 ${
                    active
                      ? 'border-[#7541F5] bg-[#7541F5] text-white shadow-sm shadow-[#7541F5]/20'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                  }`}
                >
                  {chip.label}
                  {!!chip.count && (
                    <span className={`rounded-full px-1.5 text-[10px] font-bold tabular-nums ${active ? 'bg-white/25 text-white' : 'bg-amber-100 text-amber-700'}`}>{chip.count}</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Desktop: more filters panel */}
          {advancedFiltersOpen && (
            <div className={`hidden gap-3 border-t border-slate-100 pt-3 lg:grid lg:grid-cols-5 ${styles.rise}`}>
              {desktopFields.booking}
              {desktopFields.payment}
              {desktopFields.method}
              {desktopFields.option}
              {desktopFields.source}
            </div>
          )}

          {/* Active filters — each one removable */}
          {activeFilters.length > 0 && (
            <div className={`-mx-3 mt-2 flex items-center gap-1.5 overflow-x-auto px-3 lg:mx-0 lg:mt-0 lg:flex-wrap lg:overflow-visible lg:border-t lg:border-slate-100 lg:px-0 lg:pt-3 ${styles.noScrollbar}`}>
              {activeFilters.map((f) => (
                <button
                  key={f.label}
                  type="button"
                  onClick={f.clear}
                  className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-[#DDD6FE] bg-[#F3EEFF] pl-2.5 pr-1.5 text-[11px] font-semibold text-[#5B21B6] transition hover:bg-[#EDE5FF]"
                  aria-label={`Remove filter ${f.label}`}
                >
                  <span className="max-w-[180px] truncate">{f.label}</span>
                  <X className="h-3 w-3" />
                </button>
              ))}
              <button onClick={clearFilters} className="h-7 shrink-0 px-2 text-[11px] font-semibold text-slate-500 transition hover:text-slate-900">
                Clear all
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── Results bar: count + sort ── */}
      <div className="flex items-center justify-between gap-3 px-0.5">
        <p className="text-xs text-slate-500">
          {loading ? 'Loading…' : (
            <>
              <span className="font-semibold text-slate-900">{totalCount}</span> booking{totalCount === 1 ? '' : 's'}
              {totalCount !== bookings.length && <span className="text-slate-400"> of {bookings.length}</span>}
            </>
          )}
        </p>
        {/* Native select for the picker, drawn as a compact pill (phones force 16px text on form fields). */}
        <label className="relative inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white pl-2.5 pr-2 text-xs font-semibold text-slate-700 transition hover:border-slate-300 focus-within:border-[#7541F5]">
          <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />
          <span>{sortLabel}</span>
          <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0"
            aria-label="Sort bookings"
          >
            {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
      </div>

      {/* Error state */}
      {error && (
        <div className="flex items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-medium text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1">{error}</span>
          <button onClick={fetchBookings} className="h-8 rounded-lg border border-rose-200 bg-white px-3 font-semibold text-rose-700 hover:bg-rose-50">
            Retry
          </button>
        </div>
      )}

      {/* ── Desktop table ── */}
      <div className="hidden overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] lg:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] border-collapse text-left">
            <thead>
              <tr className="h-10 select-none border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="w-[24%] px-4 py-2">Customer</th>
                <th className="w-[22%] px-3 py-2">Trip</th>
                <th className="w-[17%] px-3 py-2">Money</th>
                <th className="w-[17%] px-3 py-2">Payment</th>
                <th className="w-[10%] px-3 py-2">Status</th>
                <th className="w-[10%] px-4 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading && <BookingRows />}

              {!loading &&
                paginatedBookings.map((booking, rowIndex) => {
                  const money = moneyOf(booking);
                  const payState = paymentState(booking);
                  const bookState = bookingStatus(booking);
                  const pendingTxn = (booking.payment_transactions || []).find((p: any) => p.payment_status === 'pending');
                  const referral = isReferralBooking(booking);
                  const amount = commissionAmount(booking);
                  const hasReview = needsReview(booking);
                  const paidPct = money.owed > 0 ? Math.min(100, Math.round((money.paid / money.owed) * 100)) : 0;
                  const openUp = rowIndex >= paginatedBookings.length - 2 && paginatedBookings.length > 3;

                  return (
                    <tr
                      key={booking.id}
                      onClick={() => router.push(actionHref(booking))}
                      className={`group relative h-[88px] cursor-pointer transition-colors hover:bg-[#FAF9FD] ${hasReview ? 'bg-amber-50/30' : ''}`}
                    >
                      <td className="relative px-4 py-3 align-middle">
                        {(hasReview || referral) && (
                          <span className={`absolute inset-y-2 left-0 w-[3px] rounded-r-full ${hasReview ? 'bg-amber-400' : 'bg-[#7541F5]'}`} />
                        )}
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#DDD6FE] bg-[#F3EEFF] text-xs font-bold text-[#7541F5]">
                            {customerInitials(customerName(booking))}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-sm font-semibold text-slate-900 group-hover:text-[#7541F5]" title={customerName(booking)}>
                                {customerName(booking)}
                              </span>
                              {referral && <PartnerTag />}
                            </div>
                            <div className="mt-0.5 truncate text-xs text-slate-500" title={customerContact(booking)}>{customerContact(booking)}</div>
                            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-400">
                              <span className="font-mono">#{booking.id.slice(0, 8)}</span>
                              <span>·</span>
                              <span>{fmtDate(booking.created_at)}</span>
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-3 align-middle">
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-slate-900" title={booking.trips?.title}>
                            {booking.trips?.title || 'Trip not found'}
                          </div>
                          <div className="mt-1 flex items-center gap-2 text-xs">
                            <span className="inline-flex items-center gap-1 rounded-md bg-[#F3EEFF] px-1.5 py-0.5 font-semibold text-[#7541F5]">
                              <Calendar className="h-3 w-3" />
                              {fmtDate(departureDate(booking))}
                            </span>
                            <span className="inline-flex items-center gap-1 text-slate-600">
                              <Users className="h-3 w-3 text-slate-400" />
                              {booking.number_of_participants || 1}
                            </span>
                          </div>
                          <div className="mt-1 truncate text-[11px] text-slate-500" title={pickup(booking)}>
                            {pickup(booking) || booking.trips?.destination || 'Pickup not recorded'}
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-3 align-middle tabular-nums">
                        {referral ? (
                          <div>
                            <span className="block text-[10px] font-bold uppercase tracking-wider text-[#7541F5]">Our margin</span>
                            <span className="text-sm font-bold text-[#7541F5]">{amount == null ? 'Not set' : fmtMoney(amount)}</span>
                            <span className={`mt-0.5 block truncate text-[11px] font-medium ${settlementLine(booking).tone}`}>{settlementLine(booking).text}</span>
                          </div>
                        ) : (
                          <div className="max-w-[200px]">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="text-sm font-bold text-slate-900">{fmtMoney(money.owed)}</span>
                              <span className={`whitespace-nowrap text-[11px] font-semibold ${money.remaining > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                                {money.remaining > 0 ? `${fmtMoney(money.remaining)} due` : 'Paid'}
                              </span>
                            </div>
                            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                              <div className={`h-full rounded-full ${paidPct >= 100 ? 'bg-emerald-500' : 'bg-[#7541F5]'}`} style={{ width: `${paidPct}%` }} />
                            </div>
                            <div className="mt-1 text-[11px] text-slate-500">{fmtMoney(money.paid)} paid</div>
                          </div>
                        )}
                      </td>

                      <td className="px-3 py-3 align-middle">
                        {referral ? (
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-slate-900" title={partnerLabel(booking)}>{partnerLabel(booking)}</div>
                            <div className="mt-0.5 text-[11px] text-slate-500">Partner-operated</div>
                          </div>
                        ) : (
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-800">{optionLabel(booking)}</div>
                            <div className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                              <MethodIcon booking={booking} />
                              <span className="truncate">{methodLabel(booking)}</span>
                            </div>
                            <span className={`mt-1.5 inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badgeClasses('payment', payState)}`}>
                              {statusLabel(payState)}
                            </span>
                            {pendingTxn?.amount && (
                              <div className="mt-0.5 text-[10px] font-semibold text-[#7541F5]">Submitted {fmtMoney(Number(pendingTxn.amount))}</div>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="px-3 py-3 align-middle">
                        <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badgeClasses('booking', bookState)}`}>
                          {statusLabel(bookState, 'booking')}
                        </span>
                        {hasReview && (
                          <div className="mt-1.5 flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                            <AlertCircle className="h-3.5 w-3.5" /> Needs review
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right align-middle" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handlePrimaryAction(booking)}
                            className={`h-8 rounded-lg px-3 text-xs font-semibold transition active:scale-95 ${
                              hasReview
                                ? 'bg-[#7541F5] text-white shadow-sm hover:bg-[#6332DE]'
                                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {compactActionLabel(booking)}
                          </button>
                          {renderActionMenu(booking, openUp)}
                        </div>
                      </td>
                    </tr>
                  );
                })}

              {!loading && filteredBookings.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-4">{emptyState}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {!loading && filteredBookings.length > 0 && (
          <div className="flex items-center justify-between gap-3 border-t border-slate-200/80 bg-slate-50/50 px-4 py-3 text-xs text-slate-600">
            <div className="flex items-center gap-3">
              <span>
                <span className="font-semibold text-slate-900">{startIndex + 1}–{endIndex}</span> of{' '}
                <span className="font-semibold text-slate-900">{totalCount}</span>
              </span>
              <label className="flex items-center gap-1.5">
                <span className="text-slate-400">Rows</span>
                <select
                  value={pageSize}
                  onChange={(e) => { setPageSize(Number(e.target.value)); setCurrentPage(1); }}
                  className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 outline-none"
                >
                  {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
            </div>

            <div className="flex items-center gap-1">
              <PageArrow dir="prev" disabled={currentPage <= 1} onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} />
              {pageNumbers.map((page, i) =>
                typeof page === 'number' ? (
                  <button
                    key={i}
                    onClick={() => setCurrentPage(page)}
                    aria-current={currentPage === page ? 'page' : undefined}
                    className={`h-8 min-w-8 rounded-lg px-2 text-xs font-semibold transition ${
                      currentPage === page ? 'bg-[#7541F5] text-white shadow-sm' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {page}
                  </button>
                ) : (
                  <span key={i} className="px-1 text-slate-400">…</span>
                )
              )}
              <PageArrow dir="next" disabled={currentPage >= totalPages} onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))} />
            </div>
          </div>
        )}
      </div>

      {/* ── Phone & tablet cards ── */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:hidden">
        {loading && <BookingCards />}

        {!loading &&
          paginatedBookings.map((booking, i) => {
            const money = moneyOf(booking);
            const payState = paymentState(booking);
            const bookState = bookingStatus(booking);
            const referral = isReferralBooking(booking);
            const amount = commissionAmount(booking);
            const hasReview = needsReview(booking);
            const travellers = Number(booking.number_of_participants || 1);

            return (
              <article
                key={booking.id}
                style={{ animationDelay: `${Math.min(i, 6) * 35}ms` }}
                className={`${styles.rise} relative flex flex-col overflow-hidden rounded-2xl border bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${
                  hasReview ? 'border-amber-200' : 'border-slate-200/80'
                }`}
              >
                {(hasReview || referral) && (
                  <span className={`absolute inset-y-0 left-0 w-1 ${hasReview ? 'bg-amber-400' : 'bg-[#7541F5]'}`} />
                )}
                <Link href={actionHref(booking)} className="block flex-1 p-4 pb-3 active:bg-slate-50/80">
                  {/* Customer + status */}
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#DDD6FE] bg-[#F3EEFF] text-xs font-bold text-[#7541F5]">
                      {customerInitials(customerName(booking))}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <h2 className="truncate text-[15px] font-semibold text-slate-900">{customerName(booking)}</h2>
                        {referral && <PartnerTag />}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-400">
                        <span className="font-mono">#{booking.id.slice(0, 8)}</span> · {fmtDate(booking.created_at)}
                      </p>
                    </div>
                    <span className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badgeClasses('booking', bookState)}`}>
                      {statusLabel(bookState, 'booking')}
                    </span>
                  </div>

                  {/* Trip */}
                  <p className="mt-3 truncate text-[13px] font-semibold text-slate-800">{booking.trips?.title || 'Trip not found'}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="inline-flex items-center gap-1 rounded-md bg-[#F3EEFF] px-1.5 py-0.5 font-semibold text-[#7541F5]">
                      <Calendar className="h-3 w-3" /> {fmtDate(departureDate(booking))}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600">
                      <Users className="h-3 w-3" /> {travellers} traveller{travellers > 1 ? 's' : ''}
                    </span>
                    {(pickup(booking) || booking.trips?.destination) && (
                      <span className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600">
                        <MapPin className="h-3 w-3 shrink-0" /> <span className="truncate">{pickup(booking) || booking.trips?.destination}</span>
                      </span>
                    )}
                  </div>

                  {/* Money */}
                  {referral ? (
                    <div className="mt-3 rounded-xl border border-purple-100 bg-purple-50/60 p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#7541F5]">Our margin</span>
                        <span className="text-sm font-bold tabular-nums text-[#7541F5]">{amount == null ? 'Not set' : fmtMoney(amount)}</span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500">
                        {partnerLabel(booking)} · <span className={`font-medium ${settlementLine(booking).tone}`}>{settlementLine(booking).text}</span>
                      </p>
                    </div>
                  ) : (
                    <div className="mt-3 grid grid-cols-3 divide-x divide-slate-200/70 rounded-xl border border-slate-100 bg-slate-50/70 py-2.5 tabular-nums">
                      <MoneyCell label="Total" value={fmtMoney(money.owed)} tone="text-slate-900" />
                      <MoneyCell label="Paid" value={fmtMoney(money.paid)} tone={money.paid > 0 ? 'text-emerald-600' : 'text-slate-400'} />
                      <MoneyCell label={money.remaining > 0 ? 'Due' : 'Status'} value={money.remaining > 0 ? fmtMoney(money.remaining) : 'Fully paid'} tone={money.remaining > 0 ? 'text-amber-600' : 'text-emerald-600'} />
                    </div>
                  )}

                  {/* Payment */}
                  {!referral && (
                    <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px]">
                      <span className="flex min-w-0 items-center gap-1 text-slate-500">
                        <MethodIcon booking={booking} />
                        <span className="truncate">{optionLabel(booking)} · {methodLabel(booking)}</span>
                      </span>
                      <span className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badgeClasses('payment', payState)}`}>
                        {statusLabel(payState)}
                      </span>
                    </div>
                  )}
                </Link>

                {/* Actions */}
                <div className="flex items-center gap-2 border-t border-slate-100 p-2.5 pl-4">
                  {hasReview ? (
                    <button
                      type="button"
                      onClick={() => handlePrimaryAction(booking)}
                      className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#7541F5] text-[13px] font-semibold text-white shadow-sm shadow-[#7541F5]/25 transition active:scale-[0.98]"
                    >
                      <CheckCircle className="h-4 w-4" /> {isCashPending(booking) && !hasPendingTransaction(booking) ? 'Record cash' : 'Review payment'}
                    </button>
                  ) : (
                    <Link
                      href={actionHref(booking)}
                      className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 transition active:scale-[0.98] active:bg-slate-50"
                    >
                      Open booking <ChevronRight className="h-4 w-4 text-slate-400" />
                    </Link>
                  )}
                  {phoneOf(booking) && (
                    <a
                      href={`tel:${phoneOf(booking)}`}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition active:scale-95 active:bg-slate-50"
                      aria-label={`Call ${customerName(booking)}`}
                    >
                      <Phone className="h-4 w-4" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setSheetBooking(booking)}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition active:scale-95 active:bg-slate-50"
                    aria-label={`More actions for ${customerName(booking)}`}
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </button>
                </div>
              </article>
            );
          })}

        {!loading && filteredBookings.length === 0 && <div className="md:col-span-2">{emptyState}</div>}

        {!loading && filteredBookings.length > 0 && totalPages > 1 && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-2 md:col-span-2">
            <button
              onClick={() => { setCurrentPage((p) => Math.max(1, p - 1)); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
              disabled={currentPage <= 1}
              className="inline-flex h-10 items-center gap-1 rounded-xl px-3 text-xs font-semibold text-slate-700 transition active:bg-slate-50 disabled:opacity-35"
            >
              <ChevronLeft className="h-4 w-4" /> Previous
            </button>
            <span className="text-xs text-slate-500">
              Page <span className="font-semibold text-slate-900">{currentPage}</span> of {totalPages}
            </span>
            <button
              onClick={() => { setCurrentPage((p) => Math.min(totalPages, p + 1)); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
              disabled={currentPage >= totalPages}
              className="inline-flex h-10 items-center gap-1 rounded-xl px-3 text-xs font-semibold text-slate-700 transition active:bg-slate-50 disabled:opacity-35"
            >
              Next <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* ── Phone: booking action sheet ── */}
      {sheetBooking && (
        <Sheet
          variant="action"
          title={customerName(sheetBooking)}
          subtitle={`#${sheetBooking.id.slice(0, 8)} · ${sheetBooking.trips?.title || 'Trip'}`}
          onClose={() => setSheetBooking(null)}
        >
          {(close) => {
            const b = sheetBooking;
            const phone = phoneOf(b);
            const run = (fn: () => void) => { close(); window.setTimeout(fn, 210); };
            return (
              <div className="space-y-2">
                <div className="overflow-hidden rounded-2xl bg-slate-50">
                  <SheetAction icon={Eye} label="Open booking" onClick={() => run(() => router.push(actionHref(b)))} />
                  {hasPendingTransaction(b) && <SheetAction icon={CheckCircle} label="Review payment" tone="violet" onClick={() => run(() => openPaymentModal(b))} />}
                  {isCashPending(b) && <SheetAction icon={Banknote} label="Record cash payment" tone="amber" onClick={() => run(() => openCashPaymentModal(b))} />}
                  {phone && <SheetAction icon={Phone} label="Call customer" sub={phone} href={`tel:${phone}`} />}
                  {phone && <SheetAction icon={MessageCircle} label="WhatsApp" sub="Opens a chat" href={`https://wa.me/${phone.replace(/^\+/, '').replace(/^(\d{10})$/, '91$1')}`} external />}
                  <SheetAction icon={Copy} label="Copy booking ID" onClick={() => run(() => copyId(b))} />
                </div>
                <div className="overflow-hidden rounded-2xl bg-slate-50">
                  <SheetAction icon={Trash2} label="Delete booking" tone="rose" onClick={() => run(() => requestDeleteBooking(b))} />
                </div>
              </div>
            );
          }}
        </Sheet>
      )}

      {/* ── Filters sheet (phones & tablets) ── */}
      {mobileFiltersOpen && (
        <Sheet
          title="Filters"
          subtitle={`${totalCount} booking${totalCount === 1 ? '' : 's'} match`}
          onClose={() => setMobileFiltersOpen(false)}
          footer={(close) => (
            <>
              <button
                onClick={() => {
                  setTripId('all'); setDateFrom(''); setDateTo(''); setBookingFilter('all');
                  setPaymentFilter('all'); setMethodFilter('all'); setOptionFilter('all'); setSourceFilter('all');
                }}
                disabled={sheetFilterCount === 0}
                className="h-12 flex-1 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 transition active:scale-[0.98] disabled:opacity-40"
              >
                Reset
              </button>
              <button onClick={close} className="h-12 flex-[2] rounded-xl bg-[#7541F5] text-sm font-semibold text-white shadow-sm shadow-[#7541F5]/25 transition active:scale-[0.98]">
                Show {totalCount} booking{totalCount === 1 ? '' : 's'}
              </button>
            </>
          )}
        >
          {() => (
            <div className="space-y-4">
              {sheetFields.trip}
              {sheetFields.dates}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {sheetFields.booking}
                {sheetFields.payment}
                {sheetFields.method}
                {sheetFields.option}
              </div>
              {sheetFields.source}
            </div>
          )}
        </Sheet>
      )}

      {/* ── Delete booking ── */}
      {deleteBooking && (
        <Sheet
          size="sm"
          busy={Boolean(deletingBookingId)}
          onClose={() => { setDeleteBooking(null); setPaidDelete(null); setDeleteTyped(''); }}
          footer={(close) => (
            <>
              <button
                type="button"
                disabled={Boolean(deletingBookingId)}
                onClick={close}
                className="h-11 flex-1 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 transition hover:bg-slate-50 active:scale-[0.98] disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(deletingBookingId) || (!!paidDelete && deleteTyped.trim().toUpperCase() !== 'DELETE')}
                onClick={confirmDeleteBooking}
                className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-600 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700 active:scale-[0.98] disabled:opacity-50"
              >
                {deletingBookingId ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                {deletingBookingId ? 'Deleting…' : paidDelete ? 'Delete anyway' : 'Delete'}
              </button>
            </>
          )}
        >
          {() => (
            <div>
              <div className="flex flex-col items-center text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600"><Trash2 className="h-5 w-5" /></span>
                <h2 className="mt-3 text-base font-bold text-slate-900">Delete this booking?</h2>
                <p className="mt-1 text-sm leading-relaxed text-slate-500">
                  Booking <span className="font-mono text-slate-700">#{deleteBooking.id.slice(0, 8)}</span> for{' '}
                  <span className="font-semibold text-slate-700">{customerName(deleteBooking)}</span> will be removed. This can&apos;t be undone.
                </p>
              </div>
              {paidDelete && (
                <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3.5">
                  <p className="text-xs font-bold text-rose-800">This booking has ₹{paidDelete.held.toLocaleString('en-IN')} paid</p>
                  <p className="mt-1 text-xs leading-relaxed text-rose-700">
                    Deleting removes its payment records from the website. The money stays in Razorpay / your account; refund it there if it
                    should go back. A copy is saved in the admin activity log. Usually it&apos;s better to cancel the booking instead.
                  </p>
                  <label className="mt-3 block">
                    <span className="text-[11px] font-semibold text-rose-800">Type DELETE to confirm</span>
                    <input
                      autoFocus
                      value={deleteTyped}
                      onChange={(e) => setDeleteTyped(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') confirmDeleteBooking(); }}
                      autoCapitalize="characters"
                      autoComplete="off"
                      className="mt-1 h-11 w-full rounded-xl border border-rose-200 bg-white px-3 text-sm text-slate-900 focus:border-rose-400 focus:outline-none focus:ring-4 focus:ring-rose-500/10"
                    />
                  </label>
                </div>
              )}
            </div>
          )}
        </Sheet>
      )}

      {/* ── Offline booking ── */}
      {showOfflineModal && (
        <Sheet
          size="xl"
          title="Add offline booking"
          subtitle="Trip, batch, passengers, add-ons and the amount collected."
          onClose={() => setShowOfflineModal(false)}
        >
          {() => (
            <OfflineBookingForm
              onCreated={async () => {
                setShowOfflineModal(false);
                setToast({ type: 'success', message: 'Offline booking added.' });
                await fetchBookings();
              }}
            />
          )}
        </Sheet>
      )}

      {/* ── Review payment ── */}
      {showPaymentModal && selectedBooking && (
        <Sheet
          size="md"
          busy={reviewing}
          title="Review payment"
          subtitle={`${customerName(selectedBooking)} · #${selectedBooking.id.slice(0, 8)}`}
          onClose={() => setShowPaymentModal(false)}
          footer={
            selectedTransaction?.payment_status === 'pending'
              ? () => (
                  <>
                    <button
                      disabled={reviewing}
                      onClick={() => handleReviewPayment(selectedTransaction, 'rejected')}
                      className="inline-flex h-12 flex-1 items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-white text-sm font-semibold text-rose-600 transition hover:bg-rose-50 active:scale-[0.98] disabled:opacity-50"
                    >
                      <XCircle className="h-4 w-4" /> Reject
                    </button>
                    <button
                      disabled={reviewing}
                      onClick={() => handleReviewPayment(selectedTransaction, 'verified')}
                      className="inline-flex h-12 flex-[2] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-50"
                    >
                      {reviewing ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />} Verify payment
                    </button>
                  </>
                )
              : undefined
          }
        >
          {() => (
            <div className="space-y-4">
              <div className="grid grid-cols-3 divide-x divide-slate-200/70 rounded-xl border border-slate-100 bg-slate-50/70 py-2.5 tabular-nums">
                <MoneyCell label="Total" value={fmtMoney(moneyOf(selectedBooking).owed)} tone="text-slate-900" />
                <MoneyCell label="Paid" value={fmtMoney(moneyOf(selectedBooking).paid)} tone="text-emerald-600" />
                <MoneyCell label="Due" value={fmtMoney(moneyOf(selectedBooking).remaining)} tone="text-amber-600" />
              </div>

              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Payments</p>
                <div className="space-y-2">
                  {(selectedBooking.payment_transactions || []).map((transaction: any) => {
                    const on = selectedTransaction?.id === transaction.id;
                    return (
                      <button
                        key={transaction.id}
                        onClick={() => setSelectedTransaction(transaction)}
                        className={`w-full rounded-xl border p-3 text-left transition active:scale-[0.99] ${
                          on ? 'border-[#7541F5] bg-[#F3EEFF]/60 ring-1 ring-[#7541F5]/20' : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate font-mono text-xs font-semibold text-slate-900">{transaction.transaction_id || 'No transaction ID'}</p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {methodLabel({ payment_mode: transaction.payment_mode })} · {titleCase(transaction.payment_type || 'payment')}
                              {transaction.created_at && <> · {fmtDate(transaction.created_at, true)}</>}
                            </p>
                            {transaction.rejection_reason && <p className="mt-1 text-xs text-rose-600">{transaction.rejection_reason}</p>}
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-sm font-bold tabular-nums text-slate-900">{fmtMoney(Number(transaction.amount || 0))}</p>
                            <span className={`mt-1 inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${badgeClasses('payment', transaction.payment_status)}`}>
                              {statusLabel(transaction.payment_status)}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                  {!(selectedBooking.payment_transactions || []).length && (
                    <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">No payments recorded on this booking.</p>
                  )}
                </div>
              </div>

              {selectedTransaction?.payment_status === 'pending' ? (
                <div className="space-y-3">
                  <Field label="Note (optional)">
                    <textarea
                      value={reviewNotes}
                      onChange={(e) => setReviewNotes(e.target.value)}
                      rows={2}
                      className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm outline-none transition focus:border-[#7541F5] focus:ring-4 focus:ring-[#7541F5]/10"
                      placeholder="Add an internal note…"
                    />
                  </Field>
                  <Field label="Reason, if you reject">
                    <div className="relative">
                      <select value={rejectionReason} onChange={(e) => setRejectionReason(e.target.value)} className={`${selectClass} appearance-none !h-11 !rounded-xl !text-sm pr-8`}>
                        {rejectionReasons.map((reason) => <option key={reason.value} value={reason.value}>{reason.label}</option>)}
                      </select>
                      <SortIcon />
                    </div>
                  </Field>
                </div>
              ) : (
                <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
                  {selectedTransaction ? 'This payment is not waiting for review.' : 'Pick a pending payment above to review it.'}
                </p>
              )}
            </div>
          )}
        </Sheet>
      )}

      {/* ── Record cash payment ── */}
      {showCashPaymentModal && selectedBooking && (
        <Sheet
          size="sm"
          busy={approvingCash}
          title="Record cash payment"
          subtitle={`${customerName(selectedBooking)} · #${selectedBooking.id.slice(0, 8)}`}
          onClose={() => setShowCashPaymentModal(false)}
          footer={() => (
            <button
              disabled={approvingCash}
              onClick={handleApproveCashPayment}
              className="inline-flex h-12 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-50"
            >
              {approvingCash ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />} Approve payment
            </button>
          )}
        >
          {() => (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-2xl bg-amber-50 p-3.5">
                <span className="text-xs font-medium text-amber-800">Still due</span>
                <span className="text-lg font-bold tabular-nums text-amber-700">{fmtMoney(moneyOf(selectedBooking).remaining)}</span>
              </div>
              <Field label="Amount received">
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400">₹</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    value={cashAmountPaid}
                    onChange={(e) => setCashAmountPaid(e.target.value)}
                    className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 text-base font-semibold tabular-nums text-slate-900 outline-none transition focus:border-[#7541F5] focus:ring-4 focus:ring-[#7541F5]/10"
                    placeholder="0"
                  />
                </div>
              </Field>
              <Field label="Note (optional)">
                <textarea
                  value={cashNotes}
                  onChange={(e) => setCashNotes(e.target.value)}
                  rows={2}
                  className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm outline-none transition focus:border-[#7541F5] focus:ring-4 focus:ring-[#7541F5]/10"
                  placeholder="Collected in cash by…"
                />
              </Field>
            </div>
          )}
        </Sheet>
      )}

      {/* ── Toast: above the bottom nav on phones, top-right on desktop ── */}
      {toast && (
        <div className="pointer-events-none fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-[60] flex justify-center sm:inset-x-auto sm:bottom-auto sm:right-5 sm:top-20">
          <div
            role="status"
            className={`${styles.toast} pointer-events-auto flex w-full max-w-sm items-center gap-2.5 rounded-2xl border bg-white px-4 py-3 text-sm font-medium shadow-[0_12px_32px_-8px_rgba(15,23,42,0.25)] ${
              toast.type === 'success' ? 'border-emerald-200 text-emerald-800' : 'border-rose-200 text-rose-800'
            }`}
          >
            {toast.type === 'success' ? <CheckCircle className="h-4 w-4 shrink-0 text-emerald-600" /> : <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />}
            <span className="min-w-0 flex-1">{toast.message}</span>
            <button onClick={() => setToast(null)} className="shrink-0 rounded-md p-0.5 text-slate-400 hover:text-slate-600" aria-label="Dismiss">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ───────────────────────── Small building blocks ───────────────────────── */

const SORT_OPTIONS = [
  { value: 'created_desc', label: 'Newest booked' },
  { value: 'departure_asc', label: 'Departure date' },
  { value: 'amount_desc', label: 'Highest total' },
  { value: 'due_desc', label: 'Highest due' },
  { value: 'status', label: 'Booking status' },
];

let scrollLocks = 0;
let scrollPrev = '';
function lockScroll() {
  if (scrollLocks++ === 0) {
    scrollPrev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  return () => {
    if (--scrollLocks === 0) document.body.style.overflow = scrollPrev;
  };
}

/**
 * One popup shell for the whole page: a bottom sheet on phones and a centred
 * dialog from 640px up (action sheets stay bottom sheets below desktop).
 * Closing animates out first, then calls onClose.
 */
function Sheet({
  title,
  subtitle,
  onClose,
  children,
  footer,
  size = 'md',
  variant = 'dialog',
  busy = false,
}: {
  title?: string;
  subtitle?: string;
  onClose: () => void;
  children: (close: () => void) => ReactNode;
  footer?: (close: () => void) => ReactNode;
  size?: 'sm' | 'md' | 'xl';
  variant?: 'dialog' | 'action';
  busy?: boolean;
}) {
  const [closing, setClosing] = useState(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const busyRef = useRef(busy);
  busyRef.current = busy;

  useEffect(() => lockScroll(), []);

  const close = useCallback(() => {
    if (busyRef.current) return;
    setClosing((was) => {
      if (!was) window.setTimeout(() => closeRef.current(), 190);
      return true;
    });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [close]);

  const action = variant === 'action';
  const width = size === 'sm' ? 'sm:max-w-sm' : size === 'xl' ? 'sm:max-w-5xl' : 'sm:max-w-xl';
  const height = size === 'xl' ? 'max-h-[94dvh] sm:max-h-[90vh]' : 'max-h-[88dvh] sm:max-h-[85vh]';

  return (
    <div
      className={`${styles.backdrop} fixed inset-0 z-50 flex items-end justify-center bg-[#0F1020]/45 backdrop-blur-[3px] ${action ? '' : 'sm:items-center sm:p-4'}`}
      data-closing={closing ? '' : undefined}
      onMouseDown={close}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={
          action
            ? `${styles.actionSheet} w-full max-w-md px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]`
            : `${styles.sheet} flex w-full ${height} ${width} flex-col overflow-hidden rounded-t-[28px] bg-white shadow-2xl sm:rounded-2xl`
        }
        data-closing={closing ? '' : undefined}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {action ? (
          <div className="rounded-[28px] bg-white p-2 shadow-2xl">
            <div className="mx-auto mb-1 mt-1 h-1 w-10 rounded-full bg-slate-200" />
            {title && (
              <div className="px-3 pb-3 pt-2 text-center">
                <p className="truncate text-sm font-semibold text-slate-900">{title}</p>
                {subtitle && <p className="mt-0.5 truncate text-xs text-slate-500">{subtitle}</p>}
              </div>
            )}
            {children(close)}
            <button
              onClick={close}
              className="mt-2 h-12 w-full rounded-2xl text-sm font-semibold text-slate-600 transition active:bg-slate-100"
            >
              Cancel
            </button>
          </div>
        ) : (
          <>
            <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-slate-200 sm:hidden" />
            {title && (
              <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 px-5 pb-3.5 pt-3 sm:pt-4">
                <div className="min-w-0">
                  <h2 className="truncate text-base font-bold text-slate-900">{title}</h2>
                  {subtitle && <p className="mt-0.5 truncate text-xs text-slate-500">{subtitle}</p>}
                </div>
                <button
                  onClick={close}
                  disabled={busy}
                  className="-mr-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}
            <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 ${title ? 'py-4' : 'pb-2 pt-5'}`}>{children(close)}</div>
            {footer && (
              <div className="flex shrink-0 gap-2 border-t border-slate-100 bg-white px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:pb-4">
                {footer(close)}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{label}</p>
      {children}
    </div>
  );
}

const TONES = {
  slate: 'text-slate-700',
  violet: 'text-[#7541F5]',
  amber: 'text-amber-700',
  rose: 'text-rose-600',
} as const;

function MenuItem({ icon: Icon, label, onClick, tone = 'slate' }: { icon: LucideIcon; label: string; onClick: () => void; tone?: keyof typeof TONES }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left font-medium transition ${TONES[tone]} ${tone === 'rose' ? 'hover:bg-rose-50' : 'hover:bg-slate-50'}`}
    >
      <Icon className="h-3.5 w-3.5 opacity-80" />
      {label}
    </button>
  );
}

function SheetAction({
  icon: Icon,
  label,
  sub,
  onClick,
  href,
  external,
  tone = 'slate',
}: {
  icon: LucideIcon;
  label: string;
  sub?: string;
  onClick?: () => void;
  href?: string;
  external?: boolean;
  tone?: keyof typeof TONES;
}) {
  const body = (
    <>
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white shadow-sm ${TONES[tone]}`}>
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block text-sm font-semibold ${tone === 'slate' ? 'text-slate-800' : TONES[tone]}`}>{label}</span>
        {sub && <span className="block truncate text-xs text-slate-500">{sub}</span>}
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
    </>
  );
  const cls = 'flex w-full items-center gap-3 border-b border-white px-3 py-2.5 text-left transition last:border-b-0 active:bg-slate-100';
  if (href)
    return (
      <a href={href} className={cls} {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}>
        {body}
      </a>
    );
  return (
    <button type="button" onClick={onClick} className={cls}>
      {body}
    </button>
  );
}

function MoneyCell({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className="min-w-0 px-3">
      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">{label}</span>
      <span className={`mt-0.5 block truncate text-sm font-bold ${tone}`}>{value}</span>
    </div>
  );
}

function PartnerTag() {
  return (
    <span className="shrink-0 rounded-md border border-purple-200 bg-purple-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#7541F5]">Partner</span>
  );
}

function MethodIcon({ booking }: { booking: Booking }) {
  const key = methodKey(booking);
  if (key === 'razorpay') return <CreditCard className="h-3 w-3 shrink-0" />;
  if (key === 'cash') return <Banknote className="h-3 w-3 shrink-0" />;
  return <Smartphone className="h-3 w-3 shrink-0" />;
}

function PageArrow({ dir, disabled, onClick }: { dir: 'prev' | 'next'; disabled: boolean; onClick: () => void }) {
  const Icon = dir === 'prev' ? ChevronLeft : ChevronRight;
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={dir === 'prev' ? 'Previous page' : 'Next page'}
      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-40"
    >
      <Icon className="h-4 w-4" />
    </button>
  );
}
