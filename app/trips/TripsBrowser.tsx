'use client';

import { Suspense, useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { IMG } from '@/lib/image';
import TripCard, { isBookable, isPaused, type Trip } from '@/components/trips/TripCard';
import cardStyles from '@/components/trips/TripCard.module.css';
import { formatDeparture } from '@/lib/recurrence';
import { todayInIndia } from '@/lib/trip-dates';
import { openDepartures } from '@/lib/trip-seats';
import { priceRange } from '@/lib/trip-price';
import { daysRange, placeOf } from '@/lib/regions';
import { indexTrip, searchTrips } from '@/lib/trip-search';
import {
  DEFAULT_VIEW, NO_FILTERS, readView, savePlace, takeReturnScroll, writeView,
  type Filters, type ListView, type SortKey,
} from '@/lib/trips-list-view';
import { BUDGETS, LENGTHS } from './FilterFields';
import FilterSheet from './FilterSheet';
import SearchBar from './SearchBar';

// Runs before the browser paints; plain effect on the server, where layout effects only warn.
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

const PAST_STATUSES = ['completed', 'cancelled', 'postponed'];

const focus = 'focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#7c3aed]';

const fmtDate = (d: string) => formatDeparture(d, { day: 'numeric', month: 'short', year: 'numeric' });

function passes(trip: Trip, f: Filters): boolean {
  if (f.budget) {
    const b = BUDGETS.find((x) => x.value === f.budget)!;
    const price = priceRange(trip).from;
    if (price < b.min || price > b.max) return false;
  }
  if (f.length) {
    const l = LENGTHS.find((x) => x.value === f.length)!;
    const r = daysRange(trip.duration_text, trip.duration_days);
    // A trip offered in two lengths (5–6 days) matches if either length fits.
    if (!r || r.max < l.min || r.min > l.max) return false;
  }
  return !f.openOnly || isBookable(trip);
}

/**
 * Tells the list when the page link changes (first load, Back, or a menu link to
 * plain /trips). A separate component inside <Suspense> because reading the link
 * during render would otherwise drop the trips from the server-rendered HTML.
 */
function LinkWatcher({ onChange }: { onChange: () => void }) {
  const params = useSearchParams();
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  useBeforePaint(() => { onChangeRef.current(); }, [params]);
  return null;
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
  // Search, filters and sort, mirrored in the page link so Back and shared links keep them.
  const [view, setView] = useState<ListView>(DEFAULT_VIEW);
  const viewRef = useRef(view);
  const linkRef = useRef(''); // this list's own query string, still right while navigating away
  const touched = useRef(false); // the visitor changed something, so cards may glide
  const { query: searchQuery, sortBy, filters } = view;

  const update = (patch: Partial<ListView>) => {
    const next = { ...viewRef.current, ...patch };
    touched.current = true;
    viewRef.current = next;
    setView(next);
    linkRef.current = writeView(next, window.location.search);
    try {
      window.history.replaceState(null, '', window.location.pathname + linkRef.current + window.location.hash);
    } catch { /* Safari limits how often the link may change; the next change catches up */ }
  };
  const setSearchQuery = (query: string) => update({ query });

  const readLink = () => {
    linkRef.current = window.location.search;
    const next = readView(window.location.search);
    if (writeView(next, '') === writeView(viewRef.current, '')) return;
    viewRef.current = next;
    setView(next);
  };

  // Coming back from a trip: go straight to where the visitor was, no sliding.
  // Waits until the filters from the link are on screen. Scrolling before that is
  // undone by the browser, which follows the cards as they move up.
  const returnY = useRef<number | null>(null);
  useBeforePaint(() => {
    returnY.current = takeReturnScroll(window.location.search) ?? returnY.current;
    if (returnY.current === null || view !== viewRef.current) return;
    window.scrollTo({ top: returnY.current, behavior: 'instant' });
    returnY.current = null;
  }, [view]);

  // Remember the position for next time. Must be read the moment the list goes away:
  // a plain effect cleans up later, after the next page has already scrolled to the top.
  useBeforePaint(() => {
    const save = () => savePlace({ search: linkRef.current, y: returnY.current ?? window.scrollY });
    window.addEventListener('pagehide', save);
    return () => {
      window.removeEventListener('pagehide', save);
      save();
    };
  }, []);

  const [filtersOpen, setFiltersOpen] = useState(false);
  const today = useMemo(() => todayInIndia(), []);

  // Upcoming departures per trip (recurring schedule or one-off date, without past and full dates).
  // Paused trips have none: nobody can leave on them, so their dates are not shown.
  const departuresById = useMemo(() => {
    const map: Record<string, string[]> = {};
    trips.forEach((t) => { map[t.id] = isPaused(t) ? [] : openDepartures(t, today); });
    return map;
  }, [trips, today]);

  const available = useMemo(() => trips.filter((t) => !PAST_STATUSES.includes(t.status || '')), [trips]);

  // Search + filters (no sorting) — also used for the live "Show N trips" count in the panel.
  const searchIndex = useMemo(() => new Map(available.map((t) => [t.id, indexTrip(t)])), [available]);
  const matches = useMemo(() => {
    const found = searchTrips(searchQuery, searchIndex);
    return (f: Filters) => available.filter((trip) => (!found || found.has(trip.id)) && passes(trip, f));
  }, [available, searchIndex, searchQuery]);
  // Examples for the search box: places of trips that can be booked, so each one finds something.
  const places = useMemo(() => Array.from(new Set(available.filter(isBookable).map((t) => placeOf(t.destination)).filter((p) => p && p.length <= 18))), [available]);
  const has = (f: Partial<Filters>) => available.some((trip) => passes(trip, { ...NO_FILTERS, ...f }));

  const filteredTrips = useMemo(() => {
    const filtered = matches(filters);
    switch (sortBy) {
      case 'price_low':
        filtered.sort((a, b) => priceRange(a).from - priceRange(b).from);
        break;
      case 'price_high':
        filtered.sort((a, b) => priceRange(b).from - priceRange(a).from);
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
  }, [matches, filters, sortBy]);

  // Trips you can book come first, whatever the order. The others get their own place below.
  const open = filteredTrips.filter(isBookable);
  const resting = filteredTrips.filter((t) => !isBookable(t));

  // Cards glide to their new place when the visitor filters or sorts. Never on first
  // load or on Back, where the list must simply be there.
  const listRef = useRef<HTMLDivElement>(null);
  const spots = useRef({ width: 0, at: new Map<string, { x: number; y: number }>() });
  useBeforePaint(() => {
    const list = listRef.current;
    const before = spots.current;
    const at = new Map<string, { x: number; y: number }>();
    const width = list?.offsetWidth || 0;
    const glide = touched.current && before.width === width
      && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    list?.querySelectorAll<HTMLElement>('[data-trip]').forEach((card) => {
      const id = card.dataset.trip || '';
      const now = { x: card.offsetLeft, y: card.offsetTop };
      at.set(id, now);
      if (!glide) return;
      const was = before.at.get(id);
      if (was && was.x === now.x && was.y === now.y) return;
      card.animate(
        was ? [{ transform: `translate(${was.x - now.x}px, ${was.y - now.y}px)` }, { transform: 'none' }]
          : [{ opacity: 0, transform: 'scale(0.95)' }, { opacity: 1, transform: 'none' }],
        { duration: 380, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
      );
    });
    spots.current = { width: width || before.width, at };
  }, [filteredTrips]);

  const clearAll = () => update({ query: '', filters: NO_FILTERS });

  const filtering = !!(filters.budget || filters.length || filters.openOnly) || sortBy !== 'newest';
  const narrowed = filteredTrips.length !== available.length;

  return (
    <>
      <Suspense fallback={null}><LinkWatcher onChange={readLink} /></Suspense>

      {/* Filter also holds the sort order. The heading is only for screen readers and Google. */}
      <h1 className="sr-only">All trips</h1>
      <SearchBar query={searchQuery} onQuery={setSearchQuery} places={places} filtering={filtering} onFilter={() => setFiltersOpen(true)} />
      <p aria-live="polite" className="sr-only">{narrowed && `${filteredTrips.length} ${filteredTrips.length === 1 ? 'trip' : 'trips'} found`}</p>
      {narrowed && filteredTrips.length > 0 && (
        <button type="button" onClick={clearAll} className={`no-min-touch mb-3 block h-8 text-[15px] sm:mx-auto sm:-mt-4 sm:mb-4 font-medium text-[#6d28d9] hover:underline ${focus}`}>Show all trips</button>
      )}

      {filteredTrips.length > 0 ? (
        <div ref={listRef} className="relative">
          {open.length > 0 && (
            <div className={cardStyles.list}>
              {open.map((trip, i) => (
                <TripCard key={trip.id} trip={trip} departures={departuresById[trip.id]} today={today} eager={i < 4} />
              ))}
            </div>
          )}
          {resting.length > 0 && (
            <section aria-labelledby="resting-trips" className={open.length > 0 ? 'mt-12 sm:mt-16' : ''}>
              <h2 id="resting-trips" className="text-xl font-bold tracking-[-0.02em] text-[#1b1036]">Not running right now</h2>
              <p className="mb-4 mt-1 text-[15px] leading-[22px] text-[#5a5070] sm:mb-5">Want to go on one of these? Ask us when it opens again.</p>
              <div className={cardStyles.list}>
                {resting.map((trip) => (
                  <TripCard key={trip.id} trip={trip} departures={departuresById[trip.id]} today={today} />
                ))}
              </div>
            </section>
          )}
        </div>
      ) : (
        <div className="py-8">
          <h2 className="text-xl font-bold tracking-[-0.02em] text-[#21124d]">No trips match</h2>
          <button type="button" onClick={clearAll} className={`no-min-touch mt-3 h-11 rounded-[10px] bg-[#6d28d9] px-5 text-[15px] font-semibold text-white transition-colors hover:bg-[#5b21b6] ${focus}`}>Show all trips</button>
        </div>
      )}

      {/* Past trips — view only, booking closed */}
      {completedTrips.length > 0 && (
        <section className="mt-20">
          <h2 className="text-xl font-bold tracking-[-0.02em] text-[#21124d]">Past trips</h2>
          <div className="mt-6 grid grid-cols-1 gap-x-7 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
            {completedTrips.map((trip) => <PastTripCard key={trip.id} trip={trip} />)}
          </div>
        </section>
      )}

      {filtersOpen && (
        <FilterSheet
          filters={filters}
          sortBy={sortBy}
          has={has}
          countFor={(f) => matches(f).length}
          onApply={(f, sort) => { update({ filters: f, sortBy: sort }); setFiltersOpen(false); }}
          onClose={() => setFiltersOpen(false)}
        />
      )}
    </>
  );
}

function PastTripCard({ trip }: { trip: Trip }) {
  const image = trip.cover_image_url || trip.image_url;
  const status = trip.status || 'completed';
  const note = status === 'cancelled' ? 'Cancelled'
    : status === 'postponed' ? (trip.postponed_to_date ? `Moved to ${fmtDate(trip.postponed_to_date.slice(0, 10))}` : 'Postponed')
    : trip.completed_at ? new Date(trip.completed_at).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
    : 'Completed';
  return (
    <Link href={`/trips/${trip.slug || trip.id}`} className="group flex items-center gap-4">
      <span className="relative h-16 w-24 shrink-0 overflow-hidden rounded-[8px] bg-[#ece6f8]">
        {image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={IMG.cardThumb(image)} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
        )}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-base font-semibold text-[#21124d] group-hover:text-[#6D28D9]">{trip.title}</span>
        <span className="block truncate text-[15px] text-[#5a5070]">{note}</span>
      </span>
    </Link>
  );
}
