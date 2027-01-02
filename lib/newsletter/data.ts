import { effectivePerPersonPrice } from '@/lib/early-bird';
import { priceRange } from '@/lib/trip-price';
import { BRAND } from '@/lib/email-templates';
import { createAdminClient } from '@/lib/supabase/admin';
import { isTemplate } from './templates';
import { MAX_TRIPS, type Campaign, type Person, type TemplateId, type TripCard } from './types';

export const db = () => createAdminClient({ fresh: true });

/** All rows of a query: the database gives at most 1000 at a time. */
async function everyRow<T>(query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await query(rows.length, rows.length + 999);
    if (error) throw new Error(error.message);
    rows.push(...(data || []));
    if ((data || []).length < 1000) return rows;
  }
}

/** "VIVEK kumar" gives "Vivek". Names typed in normal case stay as they are. */
export function firstName(...names: (string | null | undefined)[]): string {
  const word = (names.find((n) => n?.trim()) || '').trim().split(/\s+/)[0].slice(0, 30);
  return word === word.toUpperCase() || word === word.toLowerCase() ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase() : word;
}

const ADDRESS = /^[^\s@,;:<>()"]+@[^\s@,;:<>()"]+\.[^\s@,;:<>()"]+$/;
export const isAddress = (s: unknown): s is string => typeof s === 'string' && s.length <= 254 && ADDRESS.test(s);

/** Everyone a newsletter could go to: registered users and subscribers, each address once. */
export async function loadPeople(): Promise<Person[]> {
  const d = db(), since = new Date(Date.now() - 60 * 86_400_000).toISOString();
  const [users, subs, recent] = await Promise.all([
    everyRow<any>((a, b) => d.from('profiles').select('id, email, first_name, last_name, full_name, date_of_birth').not('email', 'is', null).order('created_at', { ascending: false }).order('id').range(a, b)),
    everyRow<any>((a, b) => d.from('newsletter_subscribers').select('id, email, status').order('created_at', { ascending: false }).order('id').range(a, b)),
    everyRow<any>((a, b) => d.from('newsletter_campaigns').select('id, template').gte('created_at', since).order('id').range(a, b)),
  ]);
  const people = new Map<string, Person>();
  for (const u of users) {
    const email = String(u.email).trim().toLowerCase();
    if (!isAddress(email) || people.has(email)) continue;
    people.set(email, {
      email, name: u.full_name?.trim() || [u.first_name, u.last_name].filter(Boolean).join(' ').trim(), first: firstName(u.first_name, u.full_name),
      user: true, subscriber: false, out: false, birthday: u.date_of_birth ? String(u.date_of_birth).slice(5, 10) : null, got: [],
    });
  }
  for (const s of subs) {
    if (!isAddress(s.email)) continue;
    const p = people.get(s.email) || { email: s.email, name: '', first: '', user: false, subscriber: false, out: false, birthday: null, got: [] };
    people.set(s.email, { ...p, subscriber: s.status === 'subscribed', out: s.status === 'unsubscribed' });
  }
  const templates = new Map<string, TemplateId>(recent.filter((c) => isTemplate(c.template)).map((c) => [c.id, c.template]));
  if (templates.size) {
    // People still waiting for a paused mail count too: it will reach them.
    const sends = await everyRow<any>((a, b) => d.from('newsletter_sends').select('id, email, campaign_id').in('campaign_id', [...templates.keys()]).in('status', ['sent', 'waiting', 'sending']).order('id').range(a, b));
    for (const s of sends) {
      const p = people.get(s.email), t = templates.get(s.campaign_id);
      if (p && t && !p.got.includes(t)) p.got.push(t);
    }
  }
  return [...people.values()];
}

const nice = (s: unknown) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > 6 && t === t.toUpperCase() ? t.toLowerCase().replace(/(^|[\s(&/-])([a-z])/g, (_, a, b) => a + b.toUpperCase()) : t;
};

/** Trips that can be booked now, for the "trips in this mail" choice. */
export async function loadTrips(): Promise<TripCard[]> {
  const { data, error } = await db().from('trips').select('*').eq('status', 'active').order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data || []).filter((t: any) => !t.booking_disabled).map((t: any) => ({
    id: t.id,
    title: nice(t.title),
    place: String(t.destination || '').split(',')[0].trim(),
    days: t.duration_text ? String(t.duration_text).trim() : t.duration_days ? `${t.duration_days} days` : '',
    price: Math.round(priceRange(t, (date) => effectivePerPersonPrice(t, date)).from) || 0,
    photo: t.cover_image_url || t.image_url || null,
    url: `${BRAND.url}/trips/${t.slug || t.id}`,
  }));
}

export async function pickTrips(ids: unknown): Promise<TripCard[]> {
  const wanted = Array.isArray(ids) ? ids.filter((i) => typeof i === 'string').slice(0, MAX_TRIPS) : [];
  if (!wanted.length) return [];
  const all = await loadTrips();
  return wanted.map((id) => all.find((t) => t.id === id)).filter((t): t is TripCard => !!t);
}

const COLUMNS = 'id, template, design, subject, from_email, audience, status, problem, total, created_at, finished_at, worker_until';

export async function listCampaigns(): Promise<(Campaign & { worker_until: string | null })[]> {
  const d = db();
  const { data, error } = await d.from('newsletter_campaigns').select(COLUMNS).order('created_at', { ascending: false }).limit(50);
  if (error) throw new Error(error.message);
  if (!data?.length) return [];
  const counts = await d.from('newsletter_campaign_counts').select('*').in('campaign_id', data.map((c: any) => c.id));
  if (counts.error) throw new Error(counts.error.message);
  const by = new Map((counts.data || []).map((c: any) => [c.campaign_id, c]));
  return data.map((c: any) => {
    const n: any = by.get(c.id) || {};
    return { ...c, sent: n.sent || 0, failed: n.failed || 0, waiting: n.waiting || 0, skipped: n.skipped || 0 };
  });
}
