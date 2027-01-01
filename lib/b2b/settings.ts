import { b2bDb } from './db';
import type { PayTerms } from './terms';

export interface B2BSettings extends PayTerms {
  /** False: sellers can look, but not book. */
  bookings_open: boolean;
  /** True: a new booking is confirmed at once, without the admin. */
  auto_confirm: boolean;
  /** Sellers can't book a trip that leaves in fewer days than this. */
  close_days: number;
  /** Bank details or a note, next to our UPI ID. */
  pay_note: string | null;
  /** The admin's own lines under the seller rules, one on each line. */
  extra_rules: string | null;
}

export async function getSettings(): Promise<B2BSettings> {
  const { data, error } = await b2bDb().from('b2b_settings').select('bookings_open, auto_confirm, close_days, pay_when, pay_days, seat_lock, unpaid_limit, pay_note, extra_rules').eq('id', 1).single();
  if (error) throw error;
  return data as B2BSettings;
}

export async function saveSettings(change: Partial<B2BSettings>): Promise<void> {
  const { error } = await b2bDb().from('b2b_settings').update({ ...change, updated_at: new Date().toISOString() }).eq('id', 1);
  if (error) throw error;
}
