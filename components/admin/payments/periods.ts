/**
 * Date ranges and payout maths shared by the Payments and Settlements tabs.
 * All ranges are local (IST for the admins) and half-open: [start, end).
 */

export type Preset = 'all' | 'today' | 'yesterday' | '7d' | '30d' | 'month' | 'last_month' | 'quarter' | 'fy' | 'last_fy' | 'custom';

export const PRESETS: [Preset, string][] = [
  ['all', 'All time'], ['today', 'Today'], ['yesterday', 'Yesterday'], ['7d', 'Last 7 days'],
  ['30d', 'Last 30 days'], ['month', 'This month'], ['last_month', 'Last month'],
  ['quarter', 'This quarter'], ['fy', 'This FY'], ['last_fy', 'Last FY'], ['custom', 'Custom range'],
];

export interface DateFilter {
  preset: Preset;
  from: string; // yyyy-mm-dd (custom range)
  to: string;
}

const D = 86400000;

export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** [start, end) in ms for the chosen range, or null for "all time". Indian FY runs 1 Apr – 31 Mar. */
export function rangeOf(f: DateFilter): [number, number] | null {
  const now = new Date();
  const today = dayStart(now).getTime();
  const fy = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  switch (f.preset) {
    case 'today': return [today, today + D];
    case 'yesterday': return [today - D, today];
    case '7d': return [today - 6 * D, today + D];
    case '30d': return [today - 29 * D, today + D];
    case 'month': return [new Date(now.getFullYear(), now.getMonth(), 1).getTime(), new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime()];
    case 'last_month': return [new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime(), new Date(now.getFullYear(), now.getMonth(), 1).getTime()];
    case 'quarter': {
      const q = Math.floor(now.getMonth() / 3) * 3;
      return [new Date(now.getFullYear(), q, 1).getTime(), new Date(now.getFullYear(), q + 3, 1).getTime()];
    }
    case 'fy': return [new Date(fy, 3, 1).getTime(), new Date(fy + 1, 3, 1).getTime()];
    case 'last_fy': return [new Date(fy - 1, 3, 1).getTime(), new Date(fy, 3, 1).getTime()];
    case 'custom': {
      if (!f.from && !f.to) return null;
      const a = f.from ? new Date(`${f.from}T00:00:00`).getTime() : -Infinity;
      const b = f.to ? new Date(`${f.to}T00:00:00`).getTime() + D : Infinity;
      return a <= b ? [a, b] : [b - D, a + D];
    }
    default: return null;
  }
}

export function rangeLabel(f: DateFilter) {
  if (f.preset !== 'custom') return PRESETS.find(([k]) => k === f.preset)?.[1] || '';
  if (!f.from && !f.to) return 'Custom range';
  const fmt = (s: string) => new Date(`${s}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  return `${f.from ? fmt(f.from) : 'Start'} – ${f.to ? fmt(f.to) : 'Today'}`;
}

/** Opening "Custom" starts from the last 30 days so the inputs aren't blank. */
export function pickPreset<T extends DateFilter>(o: T, k: Preset): T {
  return {
    ...o,
    preset: k,
    ...(k === 'custom' && !o.from && !o.to ? { from: ymd(new Date(Date.now() - 29 * D)), to: ymd(new Date()) } : {}),
  };
}

/** Razorpay's standard cycle: T+2 working days (weekends skipped; bank holidays not known). */
export function expectedPayout(from: string | null) {
  if (!from) return null;
  const d = new Date(from);
  let added = 0;
  while (added < 2) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0 && d.getDay() !== 6) added++;
  }
  return d.toISOString();
}

/** Expected payout is more than a day overdue. */
export const isLate = (expected: string | null) => !!expected && new Date(expected).getTime() + D < Date.now();

/* ───────────── Settlement overview ───────────── */

export interface OverviewSettlement { id: string; amount: number; utr: string | null; status: string | null; settled_at: string | null }
export interface OverviewItem { settlement_id: string; type: string }
export interface OverviewPending { amount: number; amount_refunded: number; paid_at: string | null; created_at: string }

export interface DayPayouts {
  amount: number;
  /** Number of payouts. */
  count: number;
  /** Customer payments inside them. */
  payments: number;
  utrs: string[];
}

export interface SettlementOverview {
  last: (OverviewSettlement & { payments: number }) | null;
  /** Payouts credited on that calendar day. */
  today: DayPayouts;
  yesterday: DayPayouts;
  upcoming: {
    /** Earliest expected payout still to come (late ones are folded into it). */
    next: { at: string; amount: number; count: number } | null;
    total: number;
    count: number;
    late: number;
  };
  overall: { amount: number; count: number; since: string | null };
}

/**
 * Last payout, payouts that landed yesterday and today, what's queued for the next payout,
 * and the all-time total — never affected by the page filters.
 */
export function settlementOverview(settlements: OverviewSettlement[], items: OverviewItem[], pending: OverviewPending[]): SettlementOverview {
  const today = dayStart(new Date()).getTime();
  const sorted = [...settlements].filter((s) => s.settled_at).sort((a, b) => b.settled_at!.localeCompare(a.settled_at!));
  const last = sorted[0] || null;
  const paymentsIn = (id: string) => items.filter((i) => i.settlement_id === id && i.type === 'payment').length;

  const onDay = (from: number, to: number): DayPayouts => {
    const list = sorted.filter((s) => { const t = new Date(s.settled_at!).getTime(); return t >= from && t < to; });
    return {
      amount: list.reduce((n, s) => n + Number(s.amount), 0),
      count: list.length,
      payments: list.reduce((n, s) => n + paymentsIn(s.id), 0),
      utrs: list.map((s) => s.utr).filter((u): u is string => !!u),
    };
  };

  // Group what's awaiting payout by the day Razorpay should pay it.
  const byDay = new Map<number, { at: string; amount: number; count: number }>();
  let total = 0, late = 0;
  pending.forEach((p) => {
    const amt = Number(p.amount) - Number(p.amount_refunded || 0);
    if (amt <= 0) return;
    const exp = expectedPayout(p.paid_at || p.created_at);
    if (!exp) return;
    total += amt;
    if (isLate(exp)) late++;
    // Anything overdue is expected in the next payout, i.e. today.
    const day = Math.max(dayStart(new Date(exp)).getTime(), today);
    const g = byDay.get(day) || { at: new Date(day).toISOString(), amount: 0, count: 0 };
    g.amount += amt; g.count++;
    byDay.set(day, g);
  });
  const nextDay = [...byDay.keys()].sort((a, b) => a - b)[0];

  return {
    last: last ? { ...last, payments: paymentsIn(last.id) } : null,
    today: onDay(today, Infinity),
    yesterday: onDay(today - D, today),
    upcoming: {
      next: nextDay !== undefined ? byDay.get(nextDay)! : null,
      total,
      count: [...byDay.values()].reduce((n, g) => n + g.count, 0),
      late,
    },
    overall: {
      amount: sorted.reduce((n, s) => n + Number(s.amount), 0),
      count: sorted.length,
      since: sorted.length ? sorted[sorted.length - 1].settled_at : null,
    },
  };
}

/** "Today", "Tomorrow", or "Mon, 7 Dec". */
export function relDay(iso: string | null) {
  if (!iso) return '—';
  const t = dayStart(new Date(iso)).getTime();
  const today = dayStart(new Date()).getTime();
  if (t === today) return 'Today';
  if (t === today + D) return 'Tomorrow';
  if (t === today - D) return 'Yesterday';
  return new Date(iso).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** relDay for mid-sentence use: "today", "tomorrow", or "Mon, 7 Dec". */
export function relDayLower(iso: string | null) {
  const d = relDay(iso);
  return d === 'Today' || d === 'Tomorrow' || d === 'Yesterday' ? d.toLowerCase() : d;
}
