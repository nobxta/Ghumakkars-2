import { useCallback, useEffect, useRef, useState } from 'react';

export type Row = Record<string, any>;

/* ── Formatting ── */

export const money = (n: number) =>
  Number(n || 0).toLocaleString('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
export const count = (n: number) => Number(n || 0).toLocaleString('en-IN');
export const stamp = (d: string) =>
  d
    ? new Date(d).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : '—';
/** Formats a calendar date (YYYY-MM-DD) without shifting it between time zones. */
export const dayText = (d: string) =>
  d
    ? new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', {
        timeZone: 'UTC',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '';
/** Today (or an offset from it) in India, the time zone coupon dates use. */
export const istDay = (offset = 0) =>
  new Date(Date.now() + offset * 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
export const offer = (r: Row) =>
  r.discount_type === 'fixed' ? money(r.discount_value) : Number(r.discount_value || 0) + '%';
export const validity = (r: Row) =>
  !r.start_date && !r.expiry_date
    ? 'Always valid'
    : !r.expiry_date
      ? 'From ' + dayText(r.start_date)
      : !r.start_date
        ? 'Until ' + dayText(r.expiry_date)
        : dayText(r.start_date) + ' – ' + dayText(r.expiry_date);
export const label = (r: Row) =>
  r.title ||
  r.name ||
  r.code ||
  [[r.first_name, r.last_name].filter(Boolean).join(' '), r.email].filter(Boolean).join(' · ') ||
  r.id;
export const customers = { all: 'New and returning', first: 'New customers only', returning: 'Returning customers only' };
export const audience = (r: Row) =>
  [
    r.user_ids ? r.user_ids.length + ' chosen' : 'Anyone with the code',
    r.customer_type && r.customer_type !== 'all' && customers[r.customer_type],
    r.trip_ids && r.trip_ids.length + (r.trip_ids.length === 1 ? ' trip' : ' trips'),
    r.departures?.length && r.departures.length + ' departures',
    r.is_early_bird && r.early_bird_days_before + '+ days early',
  ]
    .filter(Boolean)
    .join(' · ');

const names = {
  inactive: 'Paused',
  review: 'Needs Review',
  expiring: 'Expiring Soon',
  exhausted: 'Used Up',
  draft: 'Draft',
};
export const statusName = (s: string) => names[s] || (s ? s[0].toUpperCase() + s.slice(1) : '—');
/** The status a row should show. Review outranks the derived status, an archived row outranks both. */
export function statusOf(r: Row) {
  if (r.archived_at) return 'archived';
  if (r.review_required) return 'review';
  return r.status === 'archived' ? 'inactive' : r.status;
}
/** Why a coupon that is switched on still reads as paused, expired or used up. */
export function statusNote(r: Row) {
  if (r.review_required && !r.archived_at)
    return 'Past use does not match your bookings, so it is switched off. Duplicate it to offer it again.';
  if (r.campaign_id && r.is_active && ['inactive', 'archived'].includes(r.status) && !r.archived_at)
    return 'Its campaign is ' + (r.status === 'archived' ? 'archived' : 'paused') + '.';
  return '';
}

/** What an example booking would save. Mirrors evaluate_coupon(), before remaining budgets apply. */
export function estimate(r: Row, amount: number) {
  const value = Number(r.discount_value) || 0;
  if (!value || !(amount > 0) || amount < Number(r.min_amount || 0)) return 0;
  let off = value;
  if (r.discount_type === 'percentage') {
    off = Math.round(amount * value) / 100;
    if (Number(r.max_discount) > 0) off = Math.min(off, Number(r.max_discount));
  }
  return Math.min(off, amount);
}

/* ── Requests ── */

export async function api(query = '', body?: Row, signal?: AbortSignal) {
  const res = await fetch('/api/admin/coupons?' + query, {
    cache: 'no-store',
    signal,
    ...(body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Error(data.error || 'Request failed. Please try again.');
  return data;
}
/** Loads one query. Earlier data stays available while a new request runs, so tables do not flash. */
export function useData(key: string | null, version = 0, delay = 0) {
  const [result, set] = useState<{ key?: string; data?: Row; error?: string; loading: boolean }>({
    loading: key != null,
  });
  useEffect(() => {
    if (key == null) {
      set({ loading: false });
      return;
    }
    const controller = new AbortController();
    set((r) => ({ key: r.key, data: r.data, loading: true }));
    const timer = setTimeout(
      () =>
        api(key, undefined, controller.signal)
          .then((data) => {
            if (!controller.signal.aborted) set({ key, data, loading: false });
          })
          .catch((e) => {
            if (!controller.signal.aborted) set({ key, error: e.message, loading: false });
          }),
      delay,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key, version, delay]);
  // The render right after a key change must not present the previous answer as current.
  return { ...result, loading: result.loading || (key != null && result.key !== key) };
}
/** Display names for ids saved on a coupon (customers, trips, campaigns). */
export function useNames(kind: string, ids: string[]) {
  const [found, set] = useState<Record<string, string>>({});
  const missing = ids
    .filter((id) => !found[id])
    .slice(0, 100)
    .join(',');
  useEffect(() => {
    if (!missing) return;
    const c = new AbortController();
    api('pick=' + kind + '&ids=' + missing, undefined, c.signal)
      .then((d) => {
        const map = Object.fromEntries(missing.split(',').map((id) => [id, 'Deleted (' + id.slice(0, 8) + ')']));
        for (const r of d[kind]) map[r.id] = label(r);
        set((n) => ({ ...n, ...map }));
      })
      .catch(() => {});
    return () => c.abort();
  }, [missing, kind]);
  const learn = useCallback((r: Row) => set((n) => ({ ...n, [r.id]: label(r) })), []);
  return { names: found, learn };
}

/* ── Preferences kept in this browser ── */

export type Prefs = {
  density: 'comfortable' | 'compact';
  size: number;
  hidden: string[];
  views: { name: string; query: string }[];
  type: 'percentage' | 'fixed';
  perUser: string;
  days: string;
};
export const defaults: Prefs = {
  density: 'comfortable',
  size: 20,
  hidden: ['audience', 'campaign', 'budget', 'created'],
  views: [],
  type: 'percentage',
  perUser: '1',
  days: '',
};
const KEY = 'gk_coupon_studio';
export function usePrefs() {
  const [prefs, set] = useState<Prefs | null>(null);
  const current = useRef<Prefs>(defaults);
  useEffect(() => {
    try {
      current.current = { ...defaults, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
    } catch {
      /* storage blocked or unreadable: keep the defaults */
    }
    set(current.current);
  }, []);
  const save = useCallback((patch: Partial<Prefs>) => {
    current.current = { ...current.current, ...patch };
    set(current.current);
    try {
      localStorage.setItem(KEY, JSON.stringify(current.current));
    } catch {
      /* storage blocked */
    }
  }, []);
  return { prefs, save };
}

/* ── CSV ── */

const columns = {
  coupons: [
    'code',
    'name',
    'discount_type',
    'discount_value',
    'description',
    'min_amount',
    'max_discount',
    'usage_limit',
    'used_count',
    'per_user_limit',
    'max_total_discount',
    'total_discount_given',
    'start_date',
    'expiry_date',
    'customer_type',
    'departures',
    'is_early_bird',
    'early_bird_days_before',
    'campaign',
    'status',
    'review_required',
    'admin_notes',
    'id',
  ],
  redemptions: [
    'code',
    'customer',
    'user_id',
    'booking_id',
    'trip',
    'departure',
    'discount_amount',
    'used_at',
    'status',
    'payment_status',
    'booking_status',
    'revenue',
    'coupon_id',
  ],
  campaigns: [
    'name',
    'description',
    'coupons',
    'budget',
    'spent',
    'start_date',
    'expiry_date',
    'status',
    'redemptions',
    'discounts',
    'revenue',
    'id',
  ],
};
/** Exports every row matching the filters (or only the given ids) and returns how many were written. */
export async function download(params: URLSearchParams, tab: string, ids: string[]) {
  const p = new URLSearchParams(params),
    fields: string[] = columns[tab];
  p.set('tab', tab);
  if (ids.length) p.set('ids', ids.join(','));
  p.set('export', '1');
  const lines = [fields.join(',')];
  function cell(v: any) {
    const str = String(v ?? '');
    // Leading formula characters are neutralised for spreadsheet apps.
    return '"' + (/^[\s]*[=+@-]/.test(str) ? "'" : '') + str.replaceAll('"', '""') + '"';
  }
  for (let page = 1; ; page++) {
    p.set('page', String(page));
    const d = await api(p.toString());
    for (const r of d[tab])
      lines.push(fields.map((k) => cell(k === 'status' ? statusName(statusOf(r)) : r[k])).join(','));
    if (!d[tab].length || page * d.size >= d.total) break;
  }
  const a = document.createElement('a');
  a.download = 'ghumakkars-' + tab + '-' + istDay() + '.csv';
  a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return lines.length - 1;
}
