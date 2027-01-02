'use client';

import { ValuePlaceholder } from '@/components/admin/SkeletonParts';
import { UsersSkeleton } from '@/components/admin/PageSkeletons';
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Search,
  User as UserIcon,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  SlidersHorizontal,
  X,
  Copy,
  Check,
  MessageCircle,
  Mail,
  MoreVertical,
  ExternalLink,
  RefreshCw,
  AlertCircle,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Calendar,
  Phone,
  Ticket,
  IndianRupee,
  UserRound,
} from 'lucide-react';
import styles from './users-page.module.css';

const PAGE_SIZE = 20;

export interface UserProfile {
  id: string;
  email?: string | null;
  phone?: string | null;
  phone_number?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  full_name?: string | null;
  avatar_url?: string | null;
  role?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  booking_count?: number;
  bookings_count?: number;
  total_spent?: number;
  spending?: number;
  google_linked?: boolean;
  google_signup?: boolean;
  [key: string]: any;
}

type ChipFilter = 'all' | 'with_bookings' | 'no_bookings' | 'google';
type DateFilter = 'all' | '7d' | '30d' | '90d' | 'this_year';
type BookingFilter = 'all' | 'none' | 'has' | 'multiple';
type SortField = 'registered' | 'name' | 'bookings' | 'spending';
type SortOrder = 'asc' | 'desc';

function getUserName(user: UserProfile): string {
  if (user.full_name && user.full_name.trim().length > 0) {
    return user.full_name.trim();
  }
  const parts = [user.first_name, user.last_name].filter(Boolean).map((s) => String(s).trim());
  if (parts.length > 0) {
    return parts.join(' ');
  }
  return 'Unnamed User';
}

function formatRegistrationDate(date: string | null | undefined): string {
  if (!date) return '—';
  try {
    const d = new Date(date);
    if (isNaN(d.getTime())) return '—';
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(d);
  } catch {
    return '—';
  }
}

function formatPhone(phone: string | null | undefined): string {
  if (!phone) return '—';
  const trimmed = phone.trim();
  return trimmed || '—';
}

function formatCurrency(value: unknown): string {
  const num = Number(value || 0);
  if (isNaN(num) || num === 0) return '₹0';
  return `₹${num.toLocaleString('en-IN')}`;
}

export default function AdminUsersPage() {
  const router = useRouter();

  // Primary Data
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [bookingCounts, setBookingCounts] = useState<Record<string, number>>({});
  const [userSpendings, setUserSpendings] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Search & Filter state
  const [searchTerm, setSearchTerm] = useState('');
  const [chipFilter, setChipFilter] = useState<ChipFilter>('all');
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [dateFilter, setDateFilter] = useState<DateFilter>('all');
  const [bookingFilter, setBookingFilter] = useState<BookingFilter>('all');

  // Sorting & Pagination
  const [sortBy, setSortBy] = useState<SortField>('registered');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');
  const [currentPage, setCurrentPage] = useState(1);

  // Interactive action menu state
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Refs
  const filterPanelRef = useRef<HTMLDivElement>(null);
  const filterButtonRef = useRef<HTMLButtonElement>(null);
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const showToast = useCallback((msg: string) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setToastMessage(msg);
    toastTimeoutRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 2500);
  }, []);

  const fetchData = async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const [usersRes, bookingsRes] = await Promise.all([
        fetch('/api/admin/users'),
        fetch('/api/admin/bookings').catch(() => null),
      ]);

      if (!usersRes.ok) {
        throw new Error('Failed to load registered users');
      }

      const { users: fetchedUsers } = await usersRes.json();
      setUsers(fetchedUsers || []);

      if (bookingsRes && bookingsRes.ok) {
        try {
          const { bookings: fetchedBookings } = await bookingsRes.json();
          const counts: Record<string, number> = {};
          const spendings: Record<string, number> = {};

          if (Array.isArray(fetchedBookings)) {
            fetchedBookings.forEach((b: any) => {
              if (b?.user_id) {
                counts[b.user_id] = (counts[b.user_id] || 0) + 1;

                // Calculate spending for this booking
                let bookingAmount = 0;
                if (Array.isArray(b.payment_transactions) && b.payment_transactions.length > 0) {
                  const verified = b.payment_transactions
                    .filter((pt: any) => pt.payment_status === 'verified')
                    .reduce((sum: number, pt: any) => sum + (parseFloat(String(pt.amount || 0)) || 0), 0);
                  if (verified > 0) {
                    bookingAmount = verified;
                  }
                }

                if (bookingAmount === 0 && b.amount_paid != null && !isNaN(parseFloat(String(b.amount_paid)))) {
                  const amt = parseFloat(String(b.amount_paid));
                  if (amt > 0) bookingAmount = amt;
                }

                if (bookingAmount === 0 && (['confirmed', 'completed'].includes(b.booking_status) || b.payment_status === 'paid')) {
                  const total = parseFloat(String(b.final_amount || b.total_price || 0));
                  if (!isNaN(total) && total > 0) bookingAmount = total;
                }

                if (bookingAmount === 0 && b.payment_status === 'partial') {
                  const amt = parseFloat(String(b.amount_paid || 0));
                  if (!isNaN(amt) && amt > 0) bookingAmount = amt;
                }

                spendings[b.user_id] = (spendings[b.user_id] || 0) + bookingAmount;
              }
            });
          }
          setBookingCounts(counts);
          setUserSpendings(spendings);
        } catch {
          // Graceful fallback
        }
      }
    } catch (err: any) {
      console.error('Error fetching registered users:', err);
      setError(err.message || 'Failed to load users');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
    return () => {
      if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    };
  }, []);

  // Keyboard navigation & click outside listeners
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (
        isFilterOpen &&
        filterPanelRef.current &&
        !filterPanelRef.current.contains(target) &&
        filterButtonRef.current &&
        !filterButtonRef.current.contains(target) &&
        !(e.target as Element)?.closest?.('[data-filter-sheet]')
      ) {
        setIsFilterOpen(false);
      }
      if (activeMenuId && !(e.target as Element)?.closest?.('[data-menu-container]')) {
        setActiveMenuId(null);
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (isFilterOpen) {
          setIsFilterOpen(false);
          filterButtonRef.current?.focus();
        }
        if (activeMenuId) {
          setActiveMenuId(null);
        }
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFilterOpen, activeMenuId]);

  // Dynamic booking segmentation counts
  const dynamicCounts = useMemo(() => {
    let withBookings = 0;
    let noBookings = 0;

    users.forEach((u) => {
      const count = bookingCounts[u.id] ?? u.booking_count ?? u.bookings_count ?? 0;
      if (count > 0) {
        withBookings += 1;
      } else {
        noBookings += 1;
      }
    });

    return {
      all: users.length,
      withBookings,
      noBookings,
      google: users.filter((u) => u.google_linked).length,
    };
  }, [users, bookingCounts]);

  // Chip filter handler
  const handleChipClick = (chip: ChipFilter) => {
    setChipFilter(chip);
    if (chip === 'all') {
      setBookingFilter('all');
    } else if (chip === 'with_bookings') {
      setBookingFilter('has');
    } else if (chip === 'no_bookings') {
      setBookingFilter('none');
    } else if (chip === 'google') {
      setBookingFilter('all');
    }
    setCurrentPage(1);
  };

  const resetAllFilters = () => {
    setSearchTerm('');
    setChipFilter('all');
    setDateFilter('all');
    setBookingFilter('all');
    setCurrentPage(1);
  };

  const hasActiveAdvancedFilters = dateFilter !== 'all' || bookingFilter !== 'all';

  // Filter users based on search and filters
  const filteredUsers = useMemo(() => {
    const searchLower = searchTerm.toLowerCase().trim();
    const digits = /^[+()\d .-]+$/.test(searchLower) ? searchLower.replace(/\D/g, '') : '';

    return users.filter((user) => {
      if (chipFilter === 'google' && !user.google_linked) return false;
      // 1. Search term match (name, email, phone)
      if (searchLower) {
        const emailMatch = user.email?.toLowerCase().includes(searchLower);
        const firstNameMatch = user.first_name?.toLowerCase().includes(searchLower);
        const lastNameMatch = user.last_name?.toLowerCase().includes(searchLower);
        const fullNameMatch = user.full_name?.toLowerCase().includes(searchLower);
        const phoneMatch =
          digits && [user.phone, user.phone_number].some(phone => phone?.replace(/\D/g, '').includes(digits));

        if (!emailMatch && !firstNameMatch && !lastNameMatch && !fullNameMatch && !phoneMatch) {
          return false;
        }
      }

      // 2. Booking filter match
      const count = bookingCounts[user.id] ?? user.booking_count ?? user.bookings_count ?? 0;
      if (bookingFilter === 'none' && count !== 0) return false;
      if (bookingFilter === 'has' && count < 1) return false;
      if (bookingFilter === 'multiple' && count < 2) return false;

      // 3. Registration date filter match
      if (dateFilter !== 'all' && user.created_at) {
        const createdMs = new Date(user.created_at).getTime();
        const nowMs = Date.now();
        if (isNaN(createdMs)) return true;

        if (dateFilter === '7d' && createdMs < nowMs - 7 * 24 * 60 * 60 * 1000) return false;
        if (dateFilter === '30d' && createdMs < nowMs - 30 * 24 * 60 * 60 * 1000) return false;
        if (dateFilter === '90d' && createdMs < nowMs - 90 * 24 * 60 * 60 * 1000) return false;
        if (dateFilter === 'this_year') {
          const currentYear = new Date().getFullYear();
          if (new Date(user.created_at).getFullYear() !== currentYear) return false;
        }
      }

      return true;
    });
  }, [users, searchTerm, bookingFilter, dateFilter, bookingCounts, chipFilter]);

  // Sorting
  const sortedUsers = useMemo(() => {
    const list = [...filteredUsers];
    list.sort((a, b) => {
      if (sortBy === 'name') {
        const nameA = getUserName(a).toLowerCase();
        const nameB = getUserName(b).toLowerCase();
        return sortOrder === 'asc' ? nameA.localeCompare(nameB) : nameB.localeCompare(nameA);
      }
      if (sortBy === 'bookings') {
        const countA = bookingCounts[a.id] ?? a.booking_count ?? a.bookings_count ?? 0;
        const countB = bookingCounts[b.id] ?? b.booking_count ?? b.bookings_count ?? 0;
        return sortOrder === 'asc' ? countA - countB : countB - countA;
      }
      if (sortBy === 'spending') {
        const spendA = userSpendings[a.id] ?? a.total_spent ?? a.spending ?? 0;
        const spendB = userSpendings[b.id] ?? b.total_spent ?? b.spending ?? 0;
        return sortOrder === 'asc' ? spendA - spendB : spendB - spendA;
      }
      // Default: registered date
      const dateA = a.created_at ? new Date(a.created_at).getTime() : 0;
      const dateB = b.created_at ? new Date(b.created_at).getTime() : 0;
      return sortOrder === 'asc' ? dateA - dateB : dateB - dateA;
    });
    return list;
  }, [filteredUsers, sortBy, sortOrder, bookingCounts, userSpendings]);

  // Pagination calculation
  const totalPages = Math.max(1, Math.ceil(sortedUsers.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pageStartIndex = (safePage - 1) * PAGE_SIZE;
  const paginatedUsers = useMemo(() => sortedUsers.slice(pageStartIndex, pageStartIndex + PAGE_SIZE), [sortedUsers, pageStartIndex]);
  const showPagination = sortedUsers.length > PAGE_SIZE || safePage > 1;

  // Toggle sort order
  const handleSort = (field: SortField) => {
    setCurrentPage(1);
    if (sortBy === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortOrder('desc');
    }
  };

  // Generate pagination page numbers with smart ellipsis
  const paginationRange = useMemo(() => {
    const total = totalPages;
    if (total <= 7) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }
    if (safePage <= 3) {
      return [1, 2, 3, 4, '...', total];
    }
    if (safePage >= total - 2) {
      return [1, '...', total - 3, total - 2, total - 1, total];
    }
    return [1, '...', safePage - 1, safePage, safePage + 1, '...', total];
  }, [totalPages, safePage]);

  // Phones show a growing list ("Show more") instead of page numbers.
  const [mobileCount, setMobileCount] = useState(PAGE_SIZE);
  useEffect(() => {
    setMobileCount(PAGE_SIZE);
  }, [searchTerm, chipFilter, dateFilter, bookingFilter, sortBy, sortOrder]);

  const mobileUsers = useMemo(() => sortedUsers.slice(0, mobileCount), [sortedUsers, mobileCount]);

  // Filter sheet (phones) animates out before unmounting.
  const [sheetClosing, setSheetClosing] = useState(false);
  const closeFilters = useCallback(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches) {
      setIsFilterOpen(false);
      return;
    }
    setSheetClosing(true);
    window.setTimeout(() => {
      setIsFilterOpen(false);
      setSheetClosing(false);
    }, 190);
  }, []);

  useEffect(() => {
    if (!isFilterOpen || window.matchMedia('(min-width: 768px)').matches) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isFilterOpen]);

  const stats = useMemo(() => {
    const now = Date.now();
    const within = (days: number) =>
      users.filter((u) => {
        const t = u.created_at ? new Date(u.created_at).getTime() : NaN;
        return !isNaN(t) && t >= now - days * 86400000;
      }).length;
    const totalSpent = users.reduce((sum, u) => sum + (userSpendings[u.id] ?? u.total_spent ?? u.spending ?? 0), 0);
    return { new7: within(7), new30: within(30), totalSpent };
  }, [users, userSpendings]);

  const activeSort = SORT_OPTIONS.find((o) => o.field === sortBy && o.order === sortOrder);
  const anyFilter = Boolean(searchTerm) || hasActiveAdvancedFilters || chipFilter !== 'all';
  const advancedCount = (dateFilter !== 'all' ? 1 : 0) + (bookingFilter !== 'all' && chipFilter !== 'with_bookings' && chipFilter !== 'no_bookings' ? 1 : 0);

  const tabs = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const group = tabs.current;
    if (!group) return;
    const update = () => {
      const active = group.querySelector<HTMLElement>('button[aria-pressed="true"]');
      group.style.setProperty('--tab-x', (active?.offsetLeft ?? 0) + 'px');
      group.style.setProperty('--tab-scale', String(active?.offsetWidth ?? 0));
    };
    update();
    const observer = new ResizeObserver(update);
    for (const button of group.querySelectorAll('button')) observer.observe(button);
    return () => observer.disconnect();
  }, [chipFilter, hasActiveAdvancedFilters, error]);

  // Error state
  if (error && users.length === 0) {
    return (
      <div
        className={`admin-users-page ${styles.pageRoot} -mx-3 -my-4 sm:-m-6 min-h-[calc(100vh-3.5rem)] bg-[#F7F8FC] p-4 sm:p-6 lg:p-8 flex items-center justify-center`}
      >
        <div className="text-center p-8 bg-white rounded-2xl border border-[#FECACA] shadow-sm max-w-md w-full">
          <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h2 className="text-[18px] font-bold text-[#171923]">Failed to load users</h2>
          <p className="mt-2 text-[13px] text-[#64748B]">{error}</p>
          <button
            type="button"
            onClick={() => fetchData()}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2 bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-[13px] font-medium rounded-xl transition shadow-sm active:scale-[0.97]"
          >
            <RefreshCw className="w-4 h-4" />
            Try again
          </button>
        </div>
      </div>
    );
  }

  const chips: Array<{ key: ChipFilter; label: string; count: number; icon?: React.ReactNode }> = [
    { key: 'all', label: 'All', count: dynamicCounts.all },
    { key: 'with_bookings', label: 'With bookings', count: dynamicCounts.withBookings },
    { key: 'no_bookings', label: 'No bookings', count: dynamicCounts.noBookings },
    { key: 'google', label: 'Google', count: dynamicCounts.google, icon: <GoogleG className="h-3 w-3" /> },
  ];
  const chipActive = (key: ChipFilter) => (key === 'all' ? chipFilter === 'all' && !hasActiveAdvancedFilters : chipFilter === key);


  const renderAvatar = (user: UserProfile, size: 'sm' | 'md') => (
    <div className="relative shrink-0">
      <div className={`relative flex items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[#F3E8FF] to-[#E9DDFF] text-[#7C3AED] ring-1 ring-black/[0.04] ${size === 'md' ? 'h-11 w-11' : 'h-9 w-9'}`}>
        <span className={`font-semibold ${size === 'md' ? 'text-[15px]' : 'text-[13px]'}`}>{initials(user)}</span>
        {user.avatar_url && (
          <img
            src={user.avatar_url}
            alt=""
            referrerPolicy="no-referrer"
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
          />
        )}
      </div>
      {user.google_linked && <GoogleBadge signedUp={!!user.google_signup} />}
    </div>
  );

  const sortIcon = (field: SortField) =>
    sortBy === field ? (
      sortOrder === 'asc' ? <ArrowUp className="h-3.5 w-3.5 text-[#7C3AED]" aria-hidden="true" /> : <ArrowDown className="h-3.5 w-3.5 text-[#7C3AED]" aria-hidden="true" />
    ) : (
      <ArrowUpDown className="h-3.5 w-3.5 text-[#CBD5E1] opacity-0 transition group-hover/th:opacity-100" aria-hidden="true" />
    );

  const sortHeader = (field: SortField, label: string, align: 'left' | 'right' = 'left') => (
    <button
      type="button"
      onClick={() => handleSort(field)}
      className={`group/th inline-flex items-center gap-1.5 uppercase transition hover:text-[#171923] ${align === 'right' ? 'flex-row-reverse' : ''} ${sortBy === field ? 'text-[#171923]' : ''} ${styles.focusable}`}
      aria-label={`Sort by ${label.toLowerCase()}`}
    >
      <span>{label}</span>
      {sortIcon(field)}
    </button>
  );

  const filterFields = (
    <div className="space-y-5">
      <div>
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6B6F7D]">Joined</p>
        <div className="flex flex-wrap gap-1.5">
          {DATE_OPTIONS.map((o) => (
            <button
              key={o.value}
              type="button"
              aria-pressed={dateFilter === o.value}
              onClick={() => {
                setDateFilter(o.value);
                setCurrentPage(1);
              }}
              className={`h-9 rounded-full border px-3.5 text-[13px] font-medium transition active:scale-95 ${
                dateFilter === o.value ? 'border-[#7C3AED] bg-[#7C3AED] text-white shadow-[0_4px_10px_rgba(124,58,237,0.25)]' : 'border-[#E5E7EE] bg-white text-[#4B5060] hover:border-[#CFC3F5]'
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6B6F7D]">Bookings</p>
        <div className="flex flex-wrap gap-1.5">
          {BOOKING_OPTIONS.map((o) => (
            <button
              key={o.value}
              type="button"
              aria-pressed={bookingFilter === o.value}
              onClick={() => {
                setBookingFilter(o.value);
                if (o.value === 'has') setChipFilter('with_bookings');
                else if (o.value === 'none') setChipFilter('no_bookings');
                else if (chipFilter !== 'google') setChipFilter('all');
                setCurrentPage(1);
              }}
              className={`h-9 rounded-full border px-3.5 text-[13px] font-medium transition active:scale-95 ${
                bookingFilter === o.value ? 'border-[#7C3AED] bg-[#7C3AED] text-white shadow-[0_4px_10px_rgba(124,58,237,0.25)]' : 'border-[#E5E7EE] bg-white text-[#4B5060] hover:border-[#CFC3F5]'
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div
      className={`admin-users-page ${styles.pageRoot} -mx-3 -my-4 sm:-m-6 min-h-[calc(100vh-3.5rem)] bg-[#F7F8FC] px-3 pb-24 pt-3 sm:p-6 md:pb-8 lg:p-8 font-sans text-[#171923]`}
    >
      {/* Toast */}
      {toastMessage && (
        <div
          key={toastMessage}
          role="status"
          aria-live="polite"
          className={`${styles.toast} fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-sm items-center gap-2.5 rounded-2xl bg-[#17171C] px-4 py-3 text-[13px] font-medium text-white shadow-[0_16px_48px_rgba(15,16,32,0.28)] md:inset-x-auto md:bottom-6 md:right-6`}
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/20">
            <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
          </span>
          <span>{toastMessage}</span>
        </div>
      )}

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {`Showing ${paginatedUsers.length} of ${sortedUsers.length} filtered users.`}
      </div>

      <div className="mx-auto max-w-[1600px]">
        {/* ── Heading ─────────────────────────────── */}
        <header className={`${styles.rise} mb-4 flex items-end justify-between gap-3 sm:mb-5`}>
          <div className="min-w-0">
            <h1 className="text-[24px] font-bold leading-tight tracking-[-0.02em] text-[#171923] sm:text-[26px]">Users</h1>
            <p className="mt-0.5 text-[13px] text-[#6B6F7D] sm:text-[14px]">
              {loading ? <ValuePlaceholder /> : <>{stats.new7.toLocaleString('en-IN')} joined this week</>}
            </p>
          </div>
          <button
            type="button"
            onClick={() => fetchData(true)}
            disabled={loading || refreshing}
            className={`inline-flex h-10 w-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#E5E7EE] bg-white text-[13px] font-medium text-[#4B5060] shadow-sm transition hover:border-[#CBD5E1] hover:text-[#171923] active:scale-95 sm:w-auto sm:px-3.5 ${styles.focusable}`}
            aria-label="Refresh user list"
            title="Refresh"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? styles.refresh : ''}`} aria-hidden="true" />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </header>

        {/* ── Key numbers ─────────────────────────── */}
        <section
          aria-label="User numbers"
          className={`${styles.rise} grid grid-cols-2 gap-2 mb-4 sm:gap-3 lg:grid-cols-4`}
          style={{ animationDelay: '50ms' }}
        >
          <StatCard loading={loading} icon={<UserIcon />} tone="violet" label="Total users" value={users.length.toLocaleString('en-IN')} sub={`${stats.new30} joined in 30 days`} />
          <StatCard loading={loading} icon={<Ticket />} tone="emerald" label="Have booked" value={dynamicCounts.withBookings.toLocaleString('en-IN')} sub={`${users.length ? Math.round((dynamicCounts.withBookings / users.length) * 100) : 0}% of all users`} />
          <StatCard loading={loading} icon={<IndianRupee />} tone="amber" label="Total paid" value={formatCurrency(stats.totalSpent)} sub="Across all bookings" />
          <StatCard loading={loading} icon={<GoogleG className="h-4 w-4" />} tone="blue" label="Google sign-in" value={dynamicCounts.google.toLocaleString('en-IN')} sub={`${users.length ? Math.round((dynamicCounts.google / users.length) * 100) : 0}% of all users`} />
        </section>

        {/* ── Search + filters (sticky on phones) ─── */}
        <div className="sticky top-14 z-20 -mx-3 mb-3 bg-[#F7F8FC]/90 px-3 pb-2 pt-2 backdrop-blur-md md:relative md:top-0 md:z-30 md:mx-0 md:mb-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
          <section
            aria-label="Registered users"
            className={`${styles.rise} md:rounded-t-2xl md:border md:border-b-0 md:border-[#E8EAF0] md:bg-white md:px-5 md:pt-4`}
            style={{ animationDelay: '65ms' }}
          >
            <div className="flex items-center gap-2">
              <div className="relative min-w-0 flex-1 md:max-w-md">
                <label htmlFor="admin-users-search" className="sr-only">Search by name, email, or phone</label>
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" aria-hidden="true" />
                <input
                  id="admin-users-search"
                  type="search"
                  inputMode="search"
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Search name, email or phone"
                  className="h-11 w-full rounded-xl border border-[#E5E7EE] bg-white pl-10 pr-10 text-base text-[#171923] shadow-sm outline-none transition placeholder:text-[#9AA1AF] focus:border-[#7C3AED] focus:ring-4 focus:ring-[#7C3AED]/10 md:h-10 md:bg-[#F7F8FC] md:text-[13px] md:shadow-none md:focus:bg-white [&::-webkit-search-cancel-button]:hidden"
                />
                {searchTerm.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchTerm('');
                      setCurrentPage(1);
                    }}
                    className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-[#EEF0F4] text-[#6B6F7D] transition hover:bg-[#E3E5EB] active:scale-90"
                    aria-label="Clear search"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="relative shrink-0 md:ml-auto">
                <button
                  ref={filterButtonRef}
                  aria-label="User filters"
                  type="button"
                  onClick={() => (isFilterOpen ? closeFilters() : setIsFilterOpen(true))}
                  aria-expanded={isFilterOpen}
                  aria-controls="advanced-filters-panel"
                  aria-haspopup="dialog"
                  className={`relative inline-flex h-11 items-center gap-2 rounded-xl border px-3 text-[13px] font-medium shadow-sm transition active:scale-95 md:h-10 md:px-3.5 md:shadow-none ${
                    hasActiveAdvancedFilters || isFilterOpen
                      ? 'border-[#C9B5FF] bg-[#F5F0FF] text-[#6D28D9]'
                      : 'border-[#E5E7EE] bg-white text-[#4B5060] hover:border-[#CBD5E1] hover:text-[#171923]'
                  } ${styles.focusable}`}
                >
                  <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Filters</span>
                  <span className="sm:hidden">{activeSort?.short || 'Sort'}</span>
                  {advancedCount > 0 && (
                    <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#7C3AED] px-1 text-[10px] font-bold text-white">{advancedCount}</span>
                  )}
                </button>

                {/* Desktop popover */}
                {isFilterOpen && (
                  <div
                    ref={filterPanelRef}
                    id="advanced-filters-panel"
                    role="dialog"
                    aria-label="Filter users"
                    className={`${styles.pop} absolute right-0 top-full z-30 mt-2 hidden w-[340px] max-h-[min(65dvh,440px)] overflow-y-auto rounded-2xl border border-[#E8EAF0] bg-white p-4 shadow-[0_16px_48px_rgba(23,23,28,0.14)] md:block`}
                  >
                    <div className="mb-4 flex items-center justify-between">
                      <span className="text-[14px] font-semibold text-[#171923]">Filter users</span>
                      {hasActiveAdvancedFilters && (
                        <button
                          type="button"
                          onClick={() => {
                            setDateFilter('all');
                            setBookingFilter('all');
                            setChipFilter('all');
                            setCurrentPage(1);
                          }}
                          className="text-[12px] font-semibold text-[#7C3AED] hover:underline"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                    {filterFields}
                    <button
                      type="button"
                      onClick={() => setIsFilterOpen(false)}
                      className="mt-5 h-10 w-full rounded-xl bg-[#7C3AED] text-[13px] font-semibold text-white shadow-[0_6px_16px_rgba(124,58,237,0.28)] transition hover:bg-[#6D28D9] active:scale-[0.98]"
                    >
                      Show {sortedUsers.length.toLocaleString('en-IN')} users
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Quick filter chips */}
            <div ref={tabs} role="group" aria-label="Quick user filters" className={`${styles.noScrollbar} ${styles.tabs} -mx-3 mt-2.5 flex items-center gap-1.5 overflow-x-auto px-3 md:mx-0 md:mt-3.5 md:gap-1 md:border-b md:border-[#EEF0F4] md:px-0`}>
              {chips.map((chip) => {
                const active = chipActive(chip.key);
                return (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={(event) => { handleChipClick(chip.key); event.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }}
                    aria-pressed={active}
                    className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition active:scale-95 md:-mb-px md:h-10 md:rounded-none md:border-0 md:border-b-2 md:bg-transparent md:px-3 md:shadow-none md:active:scale-100 ${
                      active
                        ? 'border-[#7C3AED] bg-[#7C3AED] text-white shadow-[0_4px_10px_rgba(124,58,237,0.25)] md:border-transparent md:text-[#6D28D9]'
                        : 'border-[#E5E7EE] bg-white text-[#4B5060] hover:text-[#171923] md:border-transparent md:text-[#6B6F7D]'
                    } ${styles.focusable}`}
                  >
                    {chip.icon && <span className={`flex h-4 w-4 items-center justify-center rounded-full ${active ? 'bg-white md:bg-transparent' : ''}`}>{chip.icon}</span>}
                    {chip.label}
                    <span className={`rounded-full px-1.5 text-[11px] font-semibold tabular-nums leading-[18px] ${active ? 'bg-white/25 text-white md:bg-[#F1EAFF] md:text-[#6D28D9]' : 'bg-[#F1F3F7] text-[#6B6F7D]'}`}>
                      {loading ? <ValuePlaceholder /> : chip.count.toLocaleString('en-IN')}
                    </span>
                  </button>
                );
              })}
              {anyFilter && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className={`ml-auto inline-flex h-9 shrink-0 items-center gap-1 rounded-full px-2.5 text-[12px] font-medium text-[#6B6F7D] transition hover:text-[#171923] ${styles.focusable}`}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  Clear
                </button>
              )}
            </div>
          </section>
        </div>

        {loading ? <UsersSkeleton dataOnly /> : <>
        <div className="md:hidden">
          {sortedUsers.length > 0 && (
            <p className="mb-2 px-1 text-[12px] font-medium text-[#6B6F7D]">
              {sortedUsers.length.toLocaleString('en-IN')} {sortedUsers.length === 1 ? 'user' : 'users'}
              {activeSort ? ` · ${activeSort.label}` : ''}
            </p>
          )}
          <ul className={`${styles.fade} overflow-hidden rounded-2xl border border-[#E8EAF0] bg-white shadow-[0_8px_24px_rgba(23,23,28,0.04)] ${sortedUsers.length ? '' : 'hidden'}`}>
            {mobileUsers.map((user) => {
              const name = getUserName(user);
              const bookingCount = bookingCounts[user.id] ?? user.booking_count ?? user.bookings_count ?? 0;
              const spending = userSpendings[user.id] ?? user.total_spent ?? user.spending ?? 0;
              return (
                <li key={user.id} className="border-b border-[#F1F2F6] last:border-0">
                  <Link href={`/admin/users/${user.id}`} className="flex min-h-[72px] items-center gap-3 px-3.5 py-3 transition active:bg-[#F6F3FF]">
                    {renderAvatar(user, 'md')}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="truncate text-[15px] font-semibold text-[#171923]">{name}</p>
                        <span className={`shrink-0 text-[13px] tabular-nums ${spending > 0 ? 'font-semibold text-[#171923]' : 'text-[#6B6F7D]'}`}>{formatCurrency(spending)}</span>
                      </div>
                      <p className="mt-0.5 truncate text-[12.5px] text-[#6B6F7D]">{user.email || formatPhone(user.phone || user.phone_number)}</p>
                      <div className="mt-1 flex items-center gap-1.5 text-[11.5px] text-[#6B6F7D]">
                        <span className={`inline-flex items-center gap-1 rounded-full px-1.5 py-px font-semibold ${bookingCount > 0 ? 'bg-[#F1EAFF] text-[#6D28D9]' : 'bg-[#F1F3F7] text-[#6B6F7D]'}`}>
                          <Ticket className="h-3 w-3" aria-hidden="true" />
                          {bookingCount}
                        </span>
                        <span className="truncate">Joined {joinedAgo(user.created_at)}</span>
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#C4C7D0]" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
          {sortedUsers.length > mobileCount && (
            <button
              type="button"
              onClick={() => setMobileCount((c) => c + PAGE_SIZE)}
              className="mt-3 flex h-12 w-full items-center justify-center gap-1.5 rounded-2xl border border-[#E5E7EE] bg-white text-[14px] font-semibold text-[#6D28D9] shadow-sm transition active:scale-[0.98]"
            >
              Show more
              <span className="font-medium text-[#6B6F7D]">({(sortedUsers.length - mobileCount).toLocaleString('en-IN')} left)</span>
            </button>
          )}
        </div>

        {/* ── Desktop: table ───────────────────────── */}
        <section
          aria-label="Registered users table"
          className={`${styles.results} hidden rounded-b-2xl border border-t-0 border-[#E8EAF0] bg-white shadow-[0_8px_24px_rgba(23,23,28,0.04)] md:block`}
          style={{ animationDelay: '65ms' }}
        >
          {sortedUsers.length > 0 && (
            <div className={styles.tableWrap}>
              <table className="w-full table-fixed border-collapse text-left">
                <colgroup>
                  <col />
                  <col className="w-[164px]" />
                  <col className="w-[118px]" />
                  <col className="w-[130px]" />
                  <col className="w-[128px]" />
                  <col className="w-[56px]" />
                </colgroup>
                <thead>
                  <tr className="h-11 border-b border-[#EEF0F4] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6B6F7D]">
                    <th scope="col" className="pl-5 pr-3">{sortHeader('name', 'User')}</th>
                    <th scope="col" className="px-3">Phone</th>
                    <th scope="col" className="px-3 text-center">{sortHeader('bookings', 'Bookings')}</th>
                    <th scope="col" className="px-3 text-right">{sortHeader('spending', 'Paid', 'right')}</th>
                    <th scope="col" className="px-3">{sortHeader('registered', 'Joined')}</th>
                    <th scope="col" className="pr-4"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedUsers.map((user) => {
                    const name = getUserName(user);
                    const phone = user.phone || user.phone_number;
                    const bookingCount = bookingCounts[user.id] ?? user.booking_count ?? user.bookings_count ?? 0;
                    const spending = userSpendings[user.id] ?? user.total_spent ?? user.spending ?? 0;
                    const isMenuOpen = activeMenuId === user.id;

                    return (
                      <tr
                        key={user.id}
                        onClick={() => router.push(`/admin/users/${user.id}`)}
                        className={`group h-14 cursor-pointer border-b border-[#F1F2F6] transition-colors last:border-0 hover:bg-[#FAF8FF] ${isMenuOpen ? 'bg-[#FAF8FF]' : ''}`}
                      >
                        <td className="py-2 pl-5 pr-3">
                          <div className="flex items-center gap-3">
                            {renderAvatar(user, 'sm')}
                            <div className="min-w-0">
                              <Link
                                href={`/admin/users/${user.id}`}
                                onClick={(e) => e.stopPropagation()}
                                className="block max-w-[320px] truncate text-[14px] font-semibold text-[#171923] transition-colors hover:text-[#7C3AED]"
                              >
                                {name}
                              </Link>
                              <div className="max-w-[320px] truncate text-[12.5px] text-[#6B6F7D]">{user.email !== name && user.email}</div>
                              {phone && <div className={styles.inlinePhone}>{prettyPhone(phone)}</div>}
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          {phone ? (
                            <span className="whitespace-nowrap text-[13px] tabular-nums text-[#33363F]">{prettyPhone(phone)}</span>
                          ) : (
                            <span className="text-[13px] text-[#6B6F7D]">—</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <span className={`inline-flex h-6 min-w-[28px] items-center justify-center rounded-full px-2 text-[12px] font-semibold tabular-nums ${bookingCount > 0 ? 'bg-[#F1EAFF] text-[#6D28D9]' : 'bg-[#F1F3F7] text-[#9AA1AF]'}`}>
                            {bookingCount}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right">
                          <span className={`whitespace-nowrap text-[13px] tabular-nums ${spending > 0 ? 'font-semibold text-[#171923]' : 'text-[#6B6F7D]'}`}>{formatCurrency(spending)}</span>
                        </td>
                        <td className="px-3 py-2">
                          <div className="whitespace-nowrap text-[13px] tabular-nums text-[#33363F]">{formatRegistrationDate(user.created_at)}</div>
                        </td>
                        <td className="pr-4 text-right">
                          <div className="relative inline-flex" data-menu-container onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => setActiveMenuId((prev) => (prev === user.id ? null : user.id))}
                              aria-expanded={isMenuOpen}
                              aria-haspopup="menu"
                              aria-label={`More actions for ${name}`}
                              className={`flex h-10 w-10 items-center justify-center rounded-lg text-[#6B6F7D] transition hover:bg-[#F1EAFF] hover:text-[#6D28D9] ${isMenuOpen ? 'bg-[#F1EAFF] text-[#6D28D9] opacity-100' : 'opacity-90 group-hover:opacity-100'} ${styles.focusable}`}
                            >
                              <MoreVertical className="h-4 w-4" aria-hidden="true" />
                            </button>
                            {isMenuOpen && (
                              <div role="menu" className={`${styles.pop} absolute right-0 top-full z-40 mt-1 w-48 rounded-xl border border-[#E8EAF0] bg-white p-1 text-left shadow-[0_16px_48px_rgba(23,23,28,0.14)]`}>
                                <MenuLink href={`/admin/users/${user.id}`} icon={<ExternalLink className="h-3.5 w-3.5" />}>View profile</MenuLink>
                                <MenuButton icon={<Copy className="h-3.5 w-3.5" />} onClick={() => { navigator.clipboard?.writeText(user.id); showToast('User ID copied'); setActiveMenuId(null); }}>Copy user ID</MenuButton>
                                {user.email && (
                                  <MenuButton icon={<Mail className="h-3.5 w-3.5" />} onClick={() => { navigator.clipboard?.writeText(user.email || ''); showToast('Email copied'); setActiveMenuId(null); }}>Copy email</MenuButton>
                                )}
                                {phone && (
                                  <MenuLink href={`https://wa.me/91${String(phone).replace(/\D/g, '').slice(-10)}`} external icon={<MessageCircle className="h-3.5 w-3.5 text-emerald-600" />}>WhatsApp</MenuLink>
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {sortedUsers.length === 0 && <EmptyUsers filtered={anyFilter} onReset={resetAllFilters} />}

          {showPagination && sortedUsers.length > 0 && (
            <nav aria-label="Users pagination" className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EEF0F4] px-5 py-3">
              <p className="text-[13px] text-[#6B6F7D]">
                <span className="font-semibold tabular-nums text-[#171923]">{(pageStartIndex + 1).toLocaleString('en-IN')}–{Math.min(pageStartIndex + PAGE_SIZE, sortedUsers.length).toLocaleString('en-IN')}</span>
                {' '}of <span className="font-semibold tabular-nums text-[#171923]">{sortedUsers.length.toLocaleString('en-IN')}</span>
              </p>
              <div className="flex items-center gap-1">
                <PageButton disabled={safePage === 1} onClick={() => setCurrentPage(safePage - 1)} label="Previous page">
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </PageButton>
                {paginationRange.map((pageItem, idx) =>
                  typeof pageItem === 'string' ? (
                    <span key={`ellipsis-${idx}`} className="w-8 text-center text-[12px] text-[#9AA1AF]">…</span>
                  ) : (
                    <button
                      key={pageItem}
                      type="button"
                      onClick={() => setCurrentPage(pageItem)}
                      aria-current={safePage === pageItem ? 'page' : undefined}
                      aria-label={`Page ${pageItem}`}
                      className={`h-8 min-w-[32px] rounded-lg px-2 text-[12.5px] font-semibold tabular-nums transition active:scale-95 ${
                        safePage === pageItem ? 'bg-[#7C3AED] text-white shadow-[0_4px_10px_rgba(124,58,237,0.25)]' : 'text-[#4B5060] hover:bg-[#F3F0FB] hover:text-[#171923]'
                      } ${styles.focusable}`}
                    >
                      {pageItem}
                    </button>
                  ),
                )}
                <PageButton disabled={safePage === totalPages} onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))} label="Next page">
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </PageButton>
              </div>
            </nav>
          )}
        </section>

        {/* Phone empty state */}
        {sortedUsers.length === 0 && (
          <div className="overflow-hidden rounded-2xl border border-[#E8EAF0] bg-white md:hidden">
            <EmptyUsers filtered={anyFilter} onReset={resetAllFilters} />
          </div>
        )}
        </>}
      </div>

      {/* ── Phone: filter & sort sheet ─────────────── */}
      {isFilterOpen && (
        <div
          data-filter-sheet
          className={`${styles.backdrop} fixed inset-0 z-50 flex items-end bg-[#0F1020]/45 backdrop-blur-[3px] md:hidden`}
          data-closing={sheetClosing ? '' : undefined}
          onMouseDown={closeFilters}
          role="dialog"
          aria-modal="true"
          aria-label="Sort and filter users"
        >
          <div
            className={`${styles.sheet} max-h-[88dvh] w-full overflow-y-auto overscroll-contain rounded-t-[28px] bg-white pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_-12px_48px_rgba(15,16,32,0.18)]`}
            data-closing={sheetClosing ? '' : undefined}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 bg-white px-5 pb-3 pt-2.5">
              <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-[#DADCE5]" aria-hidden="true" />
              <div className="flex items-center justify-between">
                <h2 className="text-[17px] font-semibold text-[#171923]">Sort & filter</h2>
                <button type="button" onClick={closeFilters} className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F4F5F8] text-[#4B5060] transition active:scale-90" aria-label="Close">
                  <X className="h-[18px] w-[18px]" />
                </button>
              </div>
            </div>
            <div className="space-y-6 px-5 pt-1">
              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6B6F7D]">Sort by</p>
                <div className="overflow-hidden rounded-2xl border border-[#EEF0F4]">
                  {SORT_OPTIONS.map((o) => {
                    const active = activeSort === o;
                    return (
                      <button
                        key={o.label}
                        type="button"
                        onClick={() => {
                          setSortBy(o.field);
                          setSortOrder(o.order);
                          setCurrentPage(1);
                        }}
                        className="flex h-12 w-full items-center justify-between border-b border-[#F3F4F7] px-4 text-left text-[15px] text-[#171923] transition last:border-0 active:bg-[#F6F3FF]"
                      >
                        <span className={active ? 'font-semibold text-[#6D28D9]' : ''}>{o.label}</span>
                        {active && <Check className="h-4 w-4 text-[#7C3AED]" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </div>
              {filterFields}
            </div>
            <div className="sticky bottom-0 mt-6 flex gap-2 border-t border-[#EEF0F4] bg-white px-5 pt-3">
              <button
                type="button"
                onClick={() => {
                  setDateFilter('all');
                  setBookingFilter('all');
                  setChipFilter('all');
                  setSortBy('registered');
                  setSortOrder('desc');
                  setCurrentPage(1);
                }}
                className="h-12 flex-1 rounded-xl border border-[#E5E7EE] text-[15px] font-semibold text-[#171923] transition active:scale-[0.98]"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={closeFilters}
                className="h-12 flex-[2] rounded-xl bg-[#7C3AED] text-[15px] font-semibold text-white shadow-[0_6px_16px_rgba(124,58,237,0.3)] transition active:scale-[0.98]"
              >
                Show {sortedUsers.length.toLocaleString('en-IN')} users
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const SORT_OPTIONS: Array<{ field: SortField; order: SortOrder; label: string; short: string }> = [
  { field: 'registered', order: 'desc', label: 'Newest first', short: 'Newest' },
  { field: 'registered', order: 'asc', label: 'Oldest first', short: 'Oldest' },
  { field: 'name', order: 'asc', label: 'Name A–Z', short: 'A–Z' },
  { field: 'bookings', order: 'desc', label: 'Most bookings', short: 'Bookings' },
  { field: 'spending', order: 'desc', label: 'Top spenders', short: 'Spend' },
];

const DATE_OPTIONS: Array<{ value: DateFilter; label: string }> = [
  { value: 'all', label: 'Any time' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: '90d', label: '90 days' },
  { value: 'this_year', label: 'This year' },
];

const BOOKING_OPTIONS: Array<{ value: BookingFilter; label: string }> = [
  { value: 'all', label: 'Any' },
  { value: 'none', label: 'None' },
  { value: 'has', label: '1 or more' },
  { value: 'multiple', label: '2 or more' },
];

function initials(user: UserProfile): string {
  const name = getUserName(user);
  if (name === 'Unnamed User') return (user.email || '?').charAt(0).toUpperCase();
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p.charAt(0).toUpperCase()).join('');
}

function prettyPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length >= 10) {
    const last = digits.slice(-10);
    return `+91 ${last.slice(0, 5)} ${last.slice(5)}`;
  }
  return phone.trim();
}

function joinedAgo(date: string | null | undefined): string {
  if (!date) return '—';
  const t = new Date(date).getTime();
  if (isNaN(t)) return '—';
  const days = Math.floor((Date.now() - t) / 86400000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30.44);
  if (months < 12) return months === 1 ? '1 month ago' : `${months} months ago`;
  const years = Math.floor(days / 365.25);
  return years === 1 ? '1 year ago' : `${years} years ago`;
}

const STAT_TONES = {
  violet: 'bg-[#F1EAFF] text-[#7C3AED]',
  emerald: 'bg-emerald-50 text-emerald-600',
  amber: 'bg-amber-50 text-amber-600',
  blue: 'bg-sky-50 text-sky-600',
} as const;

function StatCard({ loading, icon, tone, label, value, sub }: { loading: boolean; icon: React.ReactNode; tone: keyof typeof STAT_TONES; label: string; value: string; sub: string }) {
  return (
    <div data-static className="min-w-0 rounded-2xl border border-[#E8EAF0] bg-white p-2.5 shadow-[0_8px_24px_rgba(23,23,28,0.04)] sm:min-w-0 sm:p-4">
      <div className="flex items-center gap-2">
        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-[10px] sm:h-8 sm:w-8 [&>svg]:h-4 [&>svg]:w-4 ${STAT_TONES[tone]}`}>{icon}</span>
        <span className="truncate text-[12px] font-medium text-[#6B6F7D]">{label}</span>
      </div>
      <p className="mt-2 break-words text-lg sm:text-[22px] font-bold leading-none tracking-[-0.02em] tabular-nums text-[#171923]">{loading ? <ValuePlaceholder /> : value}</p>
      <p className="mt-1 truncate text-[11.5px] text-[#6B6F7D]">{loading && label !== 'Total paid' ? <ValuePlaceholder /> : sub}</p>
    </div>
  );
}

function MenuButton({ icon, children, onClick }: { icon: React.ReactNode; children: React.ReactNode; onClick: () => void }) {
  return (
    <button type="button" role="menuitem" onClick={onClick} className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] font-medium text-[#171923] transition hover:bg-[#F5F1FF] hover:text-[#6D28D9]">
      <span className="text-[#6B6F7D]">{icon}</span>
      {children}
    </button>
  );
}

function MenuLink({ href, icon, children, external = false }: { href: string; icon: React.ReactNode; children: React.ReactNode; external?: boolean }) {
  return (
    <a
      href={href}
      role="menuitem"
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-medium text-[#171923] transition hover:bg-[#F5F1FF] hover:text-[#6D28D9]"
    >
      <span className="text-[#6B6F7D]">{icon}</span>
      {children}
    </a>
  );
}

function PageButton({ disabled, onClick, label, children }: { disabled: boolean; onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E7EE] text-[#4B5060] transition hover:border-[#C9B5FF] hover:text-[#6D28D9] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-[#E5E7EE] disabled:hover:text-[#4B5060]"
    >
      {children}
    </button>
  );
}

function EmptyUsers({ filtered, onReset }: { filtered: boolean; onReset: () => void }) {
  return (
    <div className="px-4 py-14 text-center">
      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F1EAFF] text-[#7C3AED]">
        <UserIcon className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="text-[15px] font-semibold text-[#171923]">{filtered ? 'No matching users' : 'No users yet'}</h3>
      <p className="mx-auto mt-1 max-w-sm text-[13px] text-[#6B6F7D]">
        {filtered ? 'Try a different search or clear the filters.' : 'People who sign up will show up here.'}
      </p>
      {filtered && (
        <button
          type="button"
          onClick={onReset}
          className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-white px-4 text-[13px] font-semibold text-[#6D28D9] transition hover:bg-[#F5F1FF] active:scale-95"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          Clear filters
        </button>
      )}
    </div>
  );
}

function GoogleG({ className = 'h-3 w-3' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

/** Small Google mark on a user's avatar. */
function GoogleBadge({ signedUp }: { signedUp: boolean }) {
  const label = signedUp ? 'Signed up with Google' : 'Signs in with Google';
  return (
    <span
      title={label}
      aria-label={label}
      className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-white shadow-sm ring-1 ring-[#E8EAF0]"
    >
      <GoogleG className="h-2.5 w-2.5" />
    </span>
  );
}
