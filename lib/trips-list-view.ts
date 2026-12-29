/**
 * What a visitor has done to the /trips list — search, filters, sort, scroll —
 * kept so that opening a trip and coming back does not lose it.
 *
 *   - Search, filters and sort live in the page link (/trips?q=manali&sort=price_low),
 *     so Back, reload and shared links all show the same list.
 *   - The scroll position lives in sessionStorage and is only used when the
 *     visitor is actually coming back, never when they open the list afresh.
 */

export const TRIPS_PATH = '/trips';

export const SORT_KEYS = ['newest', 'price_low', 'price_high', 'duration'] as const;
export type SortKey = (typeof SORT_KEYS)[number];
export const BUDGET_KEYS = ['u5', '5to10', '10to15', 'o15'] as const;
export type BudgetKey = '' | (typeof BUDGET_KEYS)[number];
export const LENGTH_KEYS = ['short', 'mid', 'long'] as const;
export type LengthKey = '' | (typeof LENGTH_KEYS)[number];

export interface Filters {
  budget: BudgetKey;
  length: LengthKey;
  openOnly: boolean;     // hide trips that are full or have bookings paused
}
export const NO_FILTERS: Filters = { budget: '', length: '', openOnly: false };

export interface ListView {
  query: string;
  sortBy: SortKey;
  filters: Filters;
}
export const DEFAULT_VIEW: ListView = { query: '', sortBy: 'newest', filters: NO_FILTERS };

/** The value if it is one we know, else the fallback (links can be edited by hand). */
function known<T extends string, F extends string>(value: string | null, allowed: readonly T[], fallback: F): T | F {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

export function readView(search: string): ListView {
  const p = new URLSearchParams(search);
  return {
    query: p.get('q') || '',
    sortBy: known(p.get('sort'), SORT_KEYS, 'newest'),
    filters: {
      budget: known(p.get('budget'), BUDGET_KEYS, ''),
      length: known(p.get('length'), LENGTH_KEYS, ''),
      openOnly: p.get('open') === '1',
    },
  };
}

/** The query string for a view. Anything else already in the link (utm_*, ref…) is left as it is. */
export function writeView(view: ListView, search: string): string {
  const p = new URLSearchParams(search);
  const put = (key: string, value: string) => (value ? p.set(key, value) : p.delete(key));
  put('q', view.query.trim() ? view.query : '');
  put('budget', view.filters.budget);
  put('length', view.filters.length);
  put('open', view.filters.openOnly ? '1' : '');
  put('sort', view.sortBy === 'newest' ? '' : view.sortBy);
  const s = p.toString();
  return s ? `?${s}` : '';
}

/* ── Coming back to the list ─────────────────────────────────────────────── */

const STORAGE_KEY = 'trips-list-place';
interface Place { search: string; y: number }

let comingBack = false;

// The browser's (or phone's) own Back / Forward.
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    comingBack = window.location.pathname === TRIPS_PATH;
  });
}

export function savePlace(place: Place) {
  try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(place)); } catch { /* storage blocked */ }
}

function savedPlace(): Place | null {
  try {
    const place = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null');
    return place && typeof place.search === 'string' && typeof place.y === 'number' ? place : null;
  } catch {
    return null;
  }
}

/** For a "Back" link: the list as the visitor left it, or null if they never opened it. */
export function returnToList(): string | null {
  const place = savedPlace();
  if (!place) return null;
  comingBack = true;
  return TRIPS_PATH + place.search;
}

/** Scroll position to go back to, or null when this is a fresh visit. Answers once per return. */
export function takeReturnScroll(search: string): number | null {
  if (!comingBack) return null;
  comingBack = false;
  const place = savedPlace();
  return place && place.search === search ? place.y : null;
}
