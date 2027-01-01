import type { B2BBookingRow } from '@/lib/b2b/bookings';
import type { ApiKey } from '@/lib/b2b/keys';
import type { LogActor, LogKind } from '@/lib/b2b/log';
import type { PayTo } from '@/lib/b2b/pay';
import type { B2BSettings } from '@/lib/b2b/settings';
import type { PayTerms } from '@/lib/b2b/terms';

export interface B2BSeller {
  id: string;
  company: string;
  first_name: string;
  last_name: string;
  phone: string;
  email: string;
  gst_number: string | null;
  status: 'active' | 'paused';
  last_login_at: string | null;
  created_at: string;
  send_tickets: boolean;
  /** Their own payment terms. Null: the same as everyone. */
  terms: PayTerms | null;
  rules_accepted_at: string | null;
  has_wordmark: boolean;
  keys: ApiKey[];
  /** These four leave cancelled bookings out. `due`: what they still owe us. */
  due: number;
  sold: number;
  bookings: number;
  travellers: number;
}

export interface B2BInvite {
  id: string;
  note: string | null;
  expires_at: string;
}

export interface B2BTripPrice {
  id: string;
  title: string;
  destination: string;
  image: string | null;
  paused: boolean;
  public_price: number;
  b2b_price: number | null;
  is_on: boolean;
}

/** One booking, with whose it is. */
export type AdminB2BBooking = B2BBookingRow & { company: string };

export interface B2BData {
  bookings: AdminB2BBooking[];
  sellers: B2BSeller[];
  invites: B2BInvite[];
  trips: B2BTripPrice[];
  settings: B2BSettings;
  /** The UPI sellers see. Null: none is set up. */
  pay_to: PayTo | null;
}

export interface B2BLog {
  id: number | string;
  created_at: string;
  /** 'error': a line of the Error Logs page. */
  kind: LogKind | 'error';
  actor: LogActor | null;
  message: string;
  failed: boolean;
  account_id: string | null;
  booking_id: string | null;
}

/** Calls an admin route. Returns the answer, or throws the message to show. */
export async function send(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, body?: unknown): Promise<any> {
  const res = await fetch(url, {
    method,
    cache: 'no-store',
    ...(body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  }).catch(() => { throw new Error('No connection. Check your internet and try again.'); });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}
