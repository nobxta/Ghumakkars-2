import type { SupabaseClient } from '@supabase/supabase-js';
import { inrAmount } from './booking-money';

type CouponCheck = {
  ok: boolean;
  coupon?: any;
  discountAmount?: number;
  error?: string;
  status?: number;
};

export async function checkCoupon(
  client: SupabaseClient,
  opts: { code: string; amount: number; tripId: string; userId: string; departure?: string | null },
): Promise<CouponCheck> {
  if (!opts.tripId || !opts.userId || !Number.isFinite(opts.amount) || opts.amount <= 0) {
    return { ok: false, error: 'Invalid booking details', status: 400 };
  }
  const { data, error } = await client.rpc('coupon_quote', {
    p_code: String(opts.code).trim(), p_amount: inrAmount(opts.amount),
    p_trip: opts.tripId, p_user: opts.userId, p_departure: opts.departure || null,
  });
  if (error?.code === 'P0001') {
    return { ok: false, error: error.message, status: error.message === 'Invalid coupon code' ? 404 : 400 };
  }
  if (error || !data?.id || !(Number(data.discount_amount) > 0)) {
    console.error('Coupon quote failed', error);
    return { ok: false, error: 'Coupon validation unavailable. Please retry.', status: 503 };
  }
  return { ok: true, coupon: data, discountAmount: Number(data.discount_amount) };
}

type Settings = Record<string, unknown>;

export function couponSettings(input: Settings) {
  function number(key: string, integer = false) {
    const raw = input[key];
    if (raw == null || raw === '') return null;
    const n = Number(raw);
    if (!['number', 'string'].includes(typeof raw) || !Number.isFinite(n) || n < 0 ||
      (key !== 'min_amount' && !n) || (integer ? !Number.isSafeInteger(n) : inrAmount(n) !== n)) {
      throw new Error('Invalid ' + key.replaceAll('_', ' '));
    }
    return n;
  }
  function date(key: string) {
    const d = String(input[key] ?? '');
    if (!d) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !Number.isFinite(Date.parse(d)) ||
      new Date(d).toISOString().slice(0, 10) !== d) throw new Error('Invalid coupon date');
    return d;
  }
  function audience(key: 'user_ids' | 'trip_ids') {
    const ids = input[key];
    const all = input[key === 'user_ids' ? 'apply_to_all_users' : 'apply_to_all_trips'];
    if (all === true || (ids == null && all !== false)) return null;
    if (!Array.isArray(ids) || !ids.length || ids.some(id => typeof id !== 'string' ||
      !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))) {
      throw new Error(key === 'user_ids' ? 'Select at least one user' : 'Select at least one trip');
    }
    return Array.from(new Set(ids.map(id => id.toLowerCase())));
  }
  const customer = input.customer_type ?? 'all';
  if (typeof customer !== 'string' || !['all','first','returning'].includes(customer)) throw new Error('Invalid customer type');
  const departures = input.departures ?? [];
  if (!Array.isArray(departures) || departures.some(d => typeof d !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(d) || !Number.isFinite(Date.parse(d)) || new Date(d).toISOString().slice(0,10)!==d)) {
    throw new Error('Invalid departure');
  }
  const code = String(input.code ?? '').trim().toUpperCase();
  const type = input.discount_type;
  const value = number('discount_value');
  const start = date('start_date');
  const end = date('expiry_date');
  const early = input.is_early_bird === true;
  // Studio-only fields. Left out entirely for callers that do not manage them (Telegram, individual coupons).
  const details: { name?: string | null; admin_notes?: string | null } = {};
  for (const [key, max] of [['name', 100], ['admin_notes', 2000]] as const) {
    if (!(key in input)) continue;
    const text = String(input[key] ?? '').trim();
    if (text.length > max) throw new Error('Keep the ' + key.replace('_', ' ') + ' under ' + max + ' characters');
    details[key] = text || null;
  }
  const days = early ? number('early_bird_days_before', true) : null;
  if (!code || code.length > 50) throw new Error('Enter a coupon code of up to 50 characters');
  if (!value || (type !== 'fixed' && type !== 'percentage') || (type === 'percentage' && value > 100)) {
    throw new Error('Invalid discount type or amount');
  }
  if (start && end && start > end) throw new Error('Expiry date precedes start date');
  if (early && !days) throw new Error('Enter the early bird lead time');
  return {
    ...details, code, discount_type: type, discount_value: value, start_date: start, expiry_date: end,
    min_amount: number('min_amount') ?? 0, max_discount: number('max_discount'),
    usage_limit: number('usage_limit', true), per_user_limit: number('per_user_limit', true),
    max_total_discount: number('max_total_discount'), is_early_bird: early, early_bird_days_before: days,
    user_ids: audience('user_ids'), trip_ids: audience('trip_ids'),
    campaign_id: input.campaign_id || null, customer_type: customer, draft: input.draft === true,
    departures: departures.length ? Array.from(new Set(departures)) : null,
    is_active: input.draft !== true && input.is_active !== false, description: input.description || null,
  };
}

export async function saveCoupon(client: SupabaseClient, input: Settings, actor: string | null, id?: string) {
  const values = { ...couponSettings(input), updated_by: actor };
  const table = client.from('coupon_codes');
  const query = id
    ? table.update(values).eq('id', id).is('archived_at', null)
    : table.insert({ ...values, created_by: actor });
  const { data, error } = await query.select().single();
  if (error) throw new Error(error.code === '23505' ? 'Coupon code already exists' : error.message);
  return data;
}
