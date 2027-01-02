import { toDateString } from './recurrence';
import { todayInIndia } from './trip-dates';

/**
 * Seat-lock balance deadline.
 *
 * The balance must be paid `daysBefore` days before departure. The number is
 * resolved as: per-trip override -> global setting -> 5 (hard fallback).
 * This is the single source of truth — every screen and email should use it.
 */
export function resolveDueDays(tripDaysBefore?: number | null, globalDaysBefore?: number | null): number {
  if (tripDaysBefore != null && !Number.isNaN(Number(tripDaysBefore))) return Number(tripDaysBefore);
  if (globalDaysBefore != null && !Number.isNaN(Number(globalDaysBefore))) return Number(globalDaysBefore);
  return 5;
}

/**
 * Returns the deadline Date (balance due) or null if no departure date.
 * Booked after that day (`bookedAt`)? Then the balance is due by the day they leave.
 */
export function resolveDueDate(
  departure?: string | Date | null,
  tripDaysBefore?: number | null,
  globalDaysBefore?: number | null,
  bookedAt?: string | null
): Date | null {
  if (!departure) return null;
  const base = new Date(departure);
  if (Number.isNaN(base.getTime())) return null;
  const days = resolveDueDays(tripDaysBefore, globalDaysBefore);
  const due = new Date(base.getTime() - days * 86400000);
  const day = (d: Date) => toDateString(todayInIndia(d));
  return bookedAt && day(due) < day(new Date(bookedAt)) ? base : due;
}

/** For a booking made today: the last day to pay the balance as YYYY-MM-DD, or '' without a departure. */
export function balanceDueOn(departure: string | null | undefined, dueDays: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(departure || '');
  if (!m) return '';
  const due = toDateString(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) - dueDays));
  return due < toDateString(todayInIndia()) ? m[0] : due;
}

/** "at least 2 days before you leave" */
export function dueInWords(dueDays: number): string {
  if (dueDays <= 0) return 'by the day you leave';
  return `at least ${dueDays} ${dueDays === 1 ? 'day' : 'days'} before you leave`;
}

/** The setting for trips without their own number of days. Server only: visitors can't read it. */
export async function globalDueDays(admin: any): Promise<number> {
  const { data } = await admin
    .from('payment_settings')
    .select('seat_lock_due_days_before')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return resolveDueDays(null, data?.seat_lock_due_days_before);
}
