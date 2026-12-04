'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { IMG } from '@/lib/image';
import TripCard, { isBookable, type Trip } from '@/components/trips/TripCard';
import { formatDeparture } from '@/lib/recurrence';
import { upcomingDepartures, todayInIndia } from '@/lib/trip-dates';
import { daysRange } from '@/lib/regions';
import {
  Clock, Search, CheckCircle, XCircle,
  SlidersHorizontal, ChevronDown, ArrowUpDown, X, Mountain,
} from 'lucide-react';

type SortKey = 'newest' | 'soonest' | 'price_low' | 'price_high' | 'duration';

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'newest', label: 'Recommended' },
  { value: 'soonest', label: 'Leaving soonest' },
  { value: 'price_low', label: 'Price: low to high' },
  { value: 'price_high', label: 'Price: high to low' },
  { value: 'duration', label: 'Longest first' },
];

type BudgetKey = '' | 'u5' | '5to10' | '10to15' | 'o15';
const BUDGETS: { value: Exclude<BudgetKey, ''>; label: string; min: number; max: number }[] = [
  { value: 'u5', label: 'Under ₹5,000', min: 0, max: 4999 },
  { value: '5to10', label: '₹5,000 – ₹10,000', min: 5000, max: 10000 },
  { value: '10to15', label: '₹10,000 – ₹15,000', min: 10001, max: 15000 },
  { value: 'o15', label: 'Above ₹15,000', min: 15001, max: Infinity },
];

type LengthKey = '' | 'short' | 'mid' | 'long';
const LENGTHS: { value: Exclude<LengthKey, ''>; label: string; min: number; max: number }[] = [
  { value: 'short', label: 'Weekend (2–3 days)', min: 1, max: 3 },
  { value: 'mid', label: '4–5 days', min: 4, max: 5 },
  { value: 'long', label: '6+ days', min: 6, max: 99 },
];

interface Filters {
  months: string[];      // 'YYYY-MM' — trip has a departure in any of these
  budget: BudgetKey;
  length: LengthKey;
  openOnly: boolean;     // hide trips that are full or have bookings paused
}
const NO_FILTERS: Filters = { months: [], budget: '', length: '', openOnly: false };

const PAST_STATUSES = ['completed', 'cancelled', 'postponed'];

const fmtDate = (d: string) => formatDeparture(d, { day: 'numeric', month: 'short', year: 'numeric' });

function monthLabel(ym: string, thisYear: number) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString('en-IN', y === thisYear ? { month: 'long' } : { month: 'short', year: 'numeric' });
}

function activeCount(f: Filters) {
  return (f.months.length ? 1 : 0) + (f.budget ? 1 : 0) + (f.length ? 1 : 0) + (f.openOnly ? 1 : 0);
}

/**
 * Interactive trips browser. Receives server-fetched trips as props (no client
 * data waterfall) and owns the search / filter / sort UI state.
 */
export default function TripsBrowser({
  trips,
  completedTrips,
}: {
  trips: Trip[];
  completedTrips: Trip[];
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('newest');
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const today = useMemo(() => todayInIndia(), []);

  // Upcoming departures per trip (recurring schedule or one-off date, past dates excluded).
  const departuresById = useMemo(() => {
    const map: Record<string, string[]> = {};
    trips.forEach((t) => { map[t.id] = upcomingDepartures(t, today); });
    return map;
  }, [trips, today]);

  const available = useMemo(() => trips.filter((t) => !PAST_STATUSES.includes(t.status || '')), [trips]);

  // Months that actually have departures (next 6), for the "When" filter.
  const monthOptions = useMemo(() => {
    const set = new Set<string>();
    available.forEach((t) => (departuresById[t.id] || []).forEach((d) => set.add(d.slice(0, 7))));
    return Array.from(set).sort().slice(0, 6);
  }, [available, departuresById]);

  // Search + filters (no sorting) — also used for the live "Show N trips" count in the panel.
  const matches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (f: Filters) => available.filter((trip) => {
      if (q && !(
        trip.title.toLowerCase().includes(q) ||
        trip.destination.toLowerCase().includes(q) ||
        trip.description?.toLowerCase().includes(q) ||
        trip.short_description?.toLowerCase().includes(q)
      )) return false;
      if (f.months.length && !(departuresById[trip.id] || []).some((d) => f.months.includes(d.slice(0, 7)))) return false;
      if (f.budget) {
        const b = BUDGETS.find((x) => x.value === f.budget)!;
        const price = Number(trip.discounted_price) || 0;
        if (price < b.min || price > b.max) return false;
      }
      if (f.length) {
        const l = LENGTHS.find((x) => x.value === f.length)!;
        const r = daysRange(trip.duration_text, trip.duration_days);
        // A trip offered in two lengths (5–6 days) matches if either length fits.
        if (!r || r.max < l.min || r.min > l.max) return false;
      }
      if (f.openOnly && !isBookable(trip)) return false;
      return true;
    });
  }, [available, searchQuery, departuresById]);

  const filteredTrips = useMemo(() => {
    const filtered = matches(filters);
    const next = (t: Trip) => departuresById[t.id]?.[0] || '9999-12-31';
    switch (sortBy) {
      case 'soonest':
        filtered.sort((a, b) => next(a).localeCompare(next(b)));
        break;
      case 'price_low':
        filtered.sort((a, b) => Number(a.discounted_price) - Number(b.discounted_price));
        break;
      case 'price_high':
        filtered.sort((a, b) => Number(b.discounted_price) - Number(a.discounted_price));
        break;
      case 'duration':
        filtered.sort((a, b) => (daysRange(b.duration_text, b.duration_days)?.max || 0) - (daysRange(a.duration_text, a.duration_days)?.max || 0));
        break;
      case 'newest':
      default:
        filtered.sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
        // Recommended: featured first, then bookable trips, newest within each.
        filtered.sort((a, b) => Number(isBookable(b)) - Number(isBookable(a)));
        filtered.sort((a, b) => Number(!!b.is_featured) - Number(!!a.is_featured));
        break;
    }
    return filtered;
  }, [matches, filters, sortBy, departuresById]);

  const clearAll = () => {
    setSearchQuery('');
    setFilters(NO_FILTERS);
  };

  const nFilters = activeCount(filters);
  const narrowed = !!searchQuery.trim() || nFilters > 0;
  const countLabel = `${filteredTrips.length} ${filteredTrips.length === 1 ? 'trip' : 'trips'}`;
  const thisYear = today.getFullYear();

  // Removable chips for what's applied.
  const applied: { key: string; label: string; clear: () => void }[] = [
    ...filters.months.map((m) => ({ key: `m-${m}`, label: monthLabel(m, thisYear), clear: () => setFilters((f) => ({ ...f, months: f.months.filter((x) => x !== m) })) })),
    ...(filters.budget ? [{ key: 'b', label: BUDGETS.find((b) => b.value === filters.budget)!.label, clear: () => setFilters((f) => ({ ...f, budget: '' as BudgetKey })) }] : []),
    ...(filters.length ? [{ key: 'l', label: LENGTHS.find((l) => l.value === filters.length)!.label, clear: () => setFilters((f) => ({ ...f, length: '' as LengthKey })) }] : []),
    ...(filters.openOnly ? [{ key: 'o', label: 'Open for booking', clear: () => setFilters((f) => ({ ...f, openOnly: false })) }] : []),
  ];

  return (
    <>
      {/* Toolbar: search · filters on the left, sort on the right */}
      <div className="flex items-center gap-2 sm:gap-3">
        <div className="relative flex-1 sm:flex-none sm:w-80 min-w-0">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" aria-hidden />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search trips"
            aria-label="Search trips"
            className="w-full h-10 pl-9 pr-3 text-sm text-slate-900 placeholder-slate-400 bg-white border border-slate-200 rounded-xl shadow-sm outline-none transition focus:border-purple-500 focus:ring-2 focus:ring-purple-100"
          />
        </div>

        <button
          type="button"
          onClick={() => setFiltersOpen(true)}
          aria-label={nFilters ? `Filters, ${nFilters} applied` : 'Filters'}
          className={`no-min-touch relative inline-flex items-center justify-center gap-2 h-10 w-10 sm:w-auto sm:px-3.5 shrink-0 text-sm font-semibold rounded-xl border shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 ${
            nFilters ? 'border-purple-300 bg-purple-50 text-purple-800' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden />
          <span className="hidden sm:inline">Filters</span>
          {nFilters > 0 && (
            <span className="absolute -top-1.5 -right-1.5 sm:static h-5 min-w-[20px] px-1 rounded-full bg-purple-700 text-[11px] leading-5 text-white text-center">{nFilters}</span>
          )}
        </button>

        <div className="relative hidden sm:block shrink-0 ml-auto">
          <ArrowUpDown className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" aria-hidden />
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            aria-label="Sort trips"
            className="h-10 pl-9 pr-9 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl shadow-sm appearance-none cursor-pointer outline-none transition hover:border-slate-300 focus:border-purple-500 focus:ring-2 focus:ring-purple-100"
          >
            {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" aria-hidden />
        </div>
      </div>

      {/* What's applied + result count — only when something narrows the list */}
      {narrowed ? (
        <div className="mt-3 mb-4 sm:mb-5 flex flex-wrap items-center gap-2 text-sm">
          <p className="text-slate-600 mr-1" aria-live="polite">
            <span className="font-semibold text-slate-900">{countLabel}</span>
            {searchQuery.trim() && <> for &ldquo;{searchQuery.trim()}&rdquo;</>}
          </p>
          {applied.map((a) => (
            <button
              key={a.key}
              type="button"
              onClick={a.clear}
              aria-label={`Remove ${a.label}`}
              className="no-min-touch inline-flex items-center gap-1 rounded-full border border-purple-200 bg-purple-50 pl-2.5 pr-1.5 py-1 text-xs font-semibold text-purple-800 hover:bg-purple-100"
            >
              {a.label}<X className="h-3.5 w-3.5" aria-hidden />
            </button>
          ))}
          <button type="button" onClick={clearAll} className="no-min-touch ml-auto text-sm font-semibold text-purple-700 hover:text-purple-800 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500">
            Clear all
          </button>
        </div>
      ) : (
        <div className="mb-4 sm:mb-5" />
      )}

      {/* Available trips */}
      {filteredTrips.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredTrips.map((trip, i) => (
            <TripCard key={trip.id} trip={trip} departures={departuresById[trip.id] || []} today={today} eager={i < 4} />
          ))}
        </div>
      ) : (
        <div className="text-center py-12 px-6 bg-white rounded-2xl border border-slate-200 shadow-sm">
          <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-purple-50 text-purple-600">
            <Search className="h-6 w-6" aria-hidden />
          </span>
          <h2 className="text-lg font-bold text-slate-900">No trips match that</h2>
          <p className="text-slate-500 mt-1 mb-5 max-w-sm mx-auto text-sm">Try removing a filter or searching for something shorter.</p>
          <button
            onClick={clearAll}
            className="px-5 py-2.5 bg-purple-700 text-white rounded-xl text-sm font-semibold hover:bg-purple-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 focus-visible:ring-offset-2"
          >
            Show all trips
          </button>
        </div>
      )}

      {/* Past trips — view only, booking closed */}
      {completedTrips.length > 0 && (
        <section className="mt-12 pt-8 border-t border-slate-200">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">Past trips</h2>
          <p className="text-sm text-slate-500 mt-0.5 mb-4">Booking for these trips is closed. Take a look at where we&apos;ve been.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
            {completedTrips.map((trip) => <PastTripCard key={trip.id} trip={trip} />)}
          </div>
        </section>
      )}

      {filtersOpen && (
        <FilterPanel
          filters={filters}
          sortBy={sortBy}
          monthOptions={monthOptions}
          thisYear={thisYear}
          countFor={(f) => matches(f).length}
          onApply={(f, sort) => {
            setFilters(f);
            setSortBy(sort);
            setFiltersOpen(false);
          }}
          onClose={() => setFiltersOpen(false)}
        />
      )}
    </>
  );
}

function PastTripCard({ trip }: { trip: Trip }) {
  const image = trip.cover_image_url || trip.image_url;
  const href = `/trips/${trip.slug || trip.id}`;
  const status = trip.status || 'completed';
  const badge = status === 'cancelled' ? { label: 'Cancelled', cls: 'bg-red-50 text-red-700', Icon: XCircle }
    : status === 'postponed' ? { label: 'Postponed', cls: 'bg-orange-50 text-orange-700', Icon: Clock }
    : { label: 'Completed', cls: 'bg-purple-50 text-purple-700', Icon: CheckCircle };
  const note = status === 'postponed' && trip.postponed_to_date ? `New date: ${fmtDate(trip.postponed_to_date.slice(0, 10))}`
    : trip.completed_at ? new Date(trip.completed_at).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })
    : trip.duration_text || `${trip.duration_days} days`;
  return (
    <Link href={href} className="group flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-2.5 pr-4 shadow-sm hover:shadow-md hover:border-purple-200 transition-all">
      <span className="relative h-16 w-20 shrink-0 overflow-hidden rounded-xl bg-slate-100">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={IMG.cardThumb(image)} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover grayscale-[30%] group-hover:grayscale-0 transition" />
        ) : (
          <Mountain className="absolute inset-0 m-auto h-6 w-6 text-slate-300" aria-hidden />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}>
          <badge.Icon className="h-3 w-3" aria-hidden />{badge.label}
        </span>
        <span className="mt-1 block text-sm font-semibold text-slate-900 truncate group-hover:text-purple-700 transition-colors">{trip.title}</span>
        <span className="block text-xs text-slate-500 truncate">{note}</span>
      </span>
    </Link>
  );
}

/** Right-side drawer on desktop, bottom sheet on mobile. Changes apply on "Show N trips". */
function FilterPanel({
  filters,
  sortBy,
  monthOptions,
  thisYear,
  countFor,
  onApply,
  onClose,
}: {
  filters: Filters;
  sortBy: SortKey;
  monthOptions: string[];
  thisYear: number;
  countFor: (f: Filters) => number;
  onApply: (f: Filters, sortBy: SortKey) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<Filters>(filters);
  const [draftSort, setDraftSort] = useState<SortKey>(sortBy);
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const count = countFor(draft);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCloseRef.current(); };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const chip = (active: boolean) =>
    `no-min-touch px-3 py-2 rounded-xl border text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 ${
      active ? 'border-purple-600 bg-purple-50 text-purple-800' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
    }`;
  const legend = 'mb-2.5 text-sm font-semibold text-slate-900';

  return (
    <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-labelledby="trip-filters-title">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-slate-900/40" onClick={onClose} />
      <div
        ref={panelRef}
        tabIndex={-1}
        className="absolute inset-x-0 bottom-0 max-h-[88vh] rounded-t-2xl sm:inset-x-auto sm:right-0 sm:top-0 sm:bottom-0 sm:max-h-none sm:w-[400px] sm:rounded-none sm:rounded-l-2xl bg-white shadow-2xl flex flex-col outline-none"
      >
        <div className="sm:hidden mx-auto mt-2 h-1 w-10 rounded-full bg-slate-200" aria-hidden />
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <h2 id="trip-filters-title" className="text-base font-semibold text-slate-900">Filters</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="no-min-touch h-9 w-9 -mr-2 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {monthOptions.length > 0 && (
            <fieldset>
              <legend className={legend}>When do you want to go?</legend>
              <div className="flex flex-wrap gap-2">
                {monthOptions.map((m) => {
                  const on = draft.months.includes(m);
                  return (
                    <button key={m} type="button" aria-pressed={on} className={chip(on)}
                      onClick={() => setDraft((d) => ({ ...d, months: on ? d.months.filter((x) => x !== m) : [...d.months, m] }))}>
                      {monthLabel(m, thisYear)}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}

          <fieldset>
            <legend className={legend}>Budget per person</legend>
            <div className="flex flex-wrap gap-2">
              {BUDGETS.map((b) => {
                const on = draft.budget === b.value;
                return (
                  <button key={b.value} type="button" aria-pressed={on} className={chip(on)}
                    onClick={() => setDraft((d) => ({ ...d, budget: on ? '' : b.value }))}>{b.label}</button>
                );
              })}
            </div>
          </fieldset>

          <fieldset>
            <legend className={legend}>Trip length</legend>
            <div className="flex flex-wrap gap-2">
              {LENGTHS.map((l) => {
                const on = draft.length === l.value;
                return (
                  <button key={l.value} type="button" aria-pressed={on} className={chip(on)}
                    onClick={() => setDraft((d) => ({ ...d, length: on ? '' : l.value }))}>{l.label}</button>
                );
              })}
            </div>
          </fieldset>

          <label className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 px-4 py-3 cursor-pointer">
            <span>
              <span className="block text-sm font-semibold text-slate-900">Only trips open for booking</span>
              <span className="block text-xs text-slate-500 mt-0.5">Hide trips that are full or paused</span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={draft.openOnly}
              onClick={() => setDraft((d) => ({ ...d, openOnly: !d.openOnly }))}
              className="switch"
            >
              <span />
            </button>
          </label>

          {/* Sort lives here on phones (desktop has the dropdown in the toolbar) */}
          <fieldset className="sm:hidden">
            <legend className={legend}>Sort by</legend>
            <div className="flex flex-wrap gap-2">
              {SORT_OPTIONS.map((o) => (
                <button key={o.value} type="button" aria-pressed={draftSort === o.value} onClick={() => setDraftSort(o.value)} className={chip(draftSort === o.value)}>{o.label}</button>
              ))}
            </div>
          </fieldset>
        </div>

        <div className="flex gap-3 px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-slate-100">
          <button
            type="button"
            onClick={() => { setDraft(NO_FILTERS); setDraftSort('newest'); }}
            className="no-min-touch flex-1 h-11 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={() => onApply(draft, draftSort)}
            disabled={count === 0}
            className="no-min-touch flex-[2] h-11 rounded-xl bg-purple-700 text-sm font-semibold text-white hover:bg-purple-800 disabled:bg-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 focus-visible:ring-offset-2"
          >
            {count === 0 ? 'No trips match' : `Show ${count} ${count === 1 ? 'trip' : 'trips'}`}
          </button>
        </div>
      </div>
    </div>
  );
}
