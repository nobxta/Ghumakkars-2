import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth-helpers';
import { createAdminClient } from '@/lib/supabase/admin';
import { couponSettings, saveCoupon } from '@/lib/coupons';

const json = NextResponse.json;
const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
function result<T>({ data, error }: { data: T; error: any }) {
  if (error) throw new Error(error.message);
  return data;
}
const views = {
  coupons: [
    'studio_coupons',
    'created_at',
    'code',
    'used_count',
    'total_discount_given',
    'name',
    'discount_value',
    'discount_type',
    'expiry_date',
    'status',
  ],
  campaigns: ['studio_campaigns', 'created_at', 'name', 'redemptions', 'revenue', 'spent', 'expiry_date'],
  redemptions: ['studio_redemptions', 'used_at', 'code', 'discount_amount', 'revenue'],
};
const sizes = [10, 20, 50, 100];
/** Calendar day in India, matching coupon_today() in the database. */
const day = (offset = 0) =>
  new Date(Date.now() + offset * 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
/** Case-insensitive "contains" across several columns, quoted for PostgREST. */
const contains = (columns: string[], text: string) => {
  const like = '%' + text.slice(0, 100).replace(/[\\%_]/g, '\\$&') + '%';
  return columns.map((c) => c + '.ilike."' + like.replace(/[\\"]/g, '\\$&') + '"').join(',');
};
/** Statuses as the studio shows them. Review and archive flags outrank the derived status. */
function byStatus(q: any, status: string) {
  if (status === 'review') return q.eq('review_required', true).is('archived_at', null);
  if (status === 'archived') return q.not('archived_at', 'is', null);
  q = q.is('archived_at', null).eq('review_required', false);
  if (status === 'expiring')
    return q.eq('status', 'active').gte('expiry_date', day()).lte('expiry_date', day(14));
  // A live coupon inside an archived campaign cannot be used, so it reads as paused.
  return status === 'inactive' ? q.in('status', ['inactive', 'archived']) : q.eq('status', status);
}
export async function GET(request: NextRequest) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const db = createAdminClient(),
    p = request.nextUrl.searchParams;
  const val = (key: string) => p.get(key) || '';
  const term = (s: string) =>
    s
      .replace(/[^\p{L}\p{N}@. +\-]/gu, '')
      .trim()
      .slice(0, 100);
  try {
    const page = Number(val('page') || 1);
    if (!Number.isSafeInteger(page) || page < 1 || page > 1000000) throw Error('Invalid page');
    if (p.has('check')) {
      let q = db.from('studio_coupons').select('id').eq('normalized', val('check').trim().toUpperCase());
      if (val('id')) q = q.neq('id', val('id'));
      return json({ taken: !!result(await q.maybeSingle()) });
    }
    if (p.has('summary')) {
      const count = () => db.from('studio_coupons').select('id', { count: 'exact', head: true });
      const views = [
        'active',
        'draft',
        'expiring',
        'exhausted',
        'review',
        'archived',
        'scheduled',
        'inactive',
        'expired',
      ];
      const [summary, report, all, ...counted] = await Promise.all([
        db.from('studio_summary').select().single(),
        db.rpc('studio_report', { since_day: null, until_day: null, coupon: null }),
        count().is('archived_at', null),
        ...views.map((v) => byStatus(count(), v)),
      ]);
      const counts = { all: 0 };
      [all, ...counted].forEach((r, i) => {
        result(r);
        counts[i ? views[i - 1] : 'all'] = r.count || 0;
      });
      return json({ ...result(summary), counts, trend: result(report)?.trend || [], today: day() });
    }
    const picker = val('pick') || (p.has('users') ? 'users' : '');
    if (picker) {
      const source = new Map([
        ['users', ['profiles', 'first_name', 'last_name', 'email']],
        ['trips', ['trips', 'title', 'destination']],
        ['campaigns', ['coupon_campaigns', 'name']],
        ['coupons', ['coupon_codes', 'code']],
      ]).get(picker);
      if (!source) throw Error('Invalid search');
      const [table, ...fields] = source;
      const search = term(val('q') || val('users'));
      let q = db.from(table).select(['id', ...fields].join(','));
      if (search) q = q.or(fields.map((k) => k + '.ilike.*' + search + '*').join(','));
      if (val('ids')) q = q.in('id', val('ids').split(',').slice(0, 100));
      else if (picker === 'campaigns') q = q.is('archived_at', null);
      const offset = Number(val('offset') || (page - 1) * 20);
      if (!Number.isSafeInteger(offset) || offset < 0) throw Error('Invalid offset');
      const size = p.has('users') ? 50 : val('ids') ? 100 : 20;
      const rows = result(await q.order(fields[0]).order('id').range(offset, offset + size));
      return json({ [picker]: rows.slice(0, size), more: rows.length > size });
    }
    const tab = val('tab') || 'coupons';
    const coupon = val('coupon') || null;
    if (tab === 'analytics') {
      const [report, quiet] = await Promise.all([
        db.rpc('studio_report', { since_day: val('from') || null, until_day: val('to') || null, coupon }),
        // Live for at least two weeks and still barely used.
        byStatus(db.from('studio_coupons').select('id,code,name,used_count,created_at'), 'active')
          .lte('day', day(-14))
          .lte('used_count', 1)
          .order('used_count')
          .order('created_at')
          .limit(5),
      ]);
      return json({ ...result(report), quiet: coupon ? [] : result(quiet), today: day() });
    }
    if (!Object.hasOwn(views, tab)) throw Error('Invalid tab');
    const [view, ...sorts] = views[tab];
    const coupons = tab === 'coupons';
    const size = p.has('export') ? 250 : sizes.includes(Number(val('size'))) ? Number(val('size')) : 20;
    const sort = sorts.includes(val('sort')) ? val('sort') : sorts[0];
    let q = db.from(view).select('*', { count: 'exact' });
    if (val('ids')) q = q.in('id', val('ids').split(',').slice(0, 100));
    if (coupon && tab === 'redemptions') q = q.eq('coupon_id', coupon);
    if (val('campaign')) q = q.eq('campaign_id', val('campaign'));
    if (coupons) {
      if (val('status')) q = byStatus(q, val('status'));
      else if (!val('ids')) q = q.is('archived_at', null);
      if (val('visibility') === 'public') q = q.is('user_ids', null);
      if (val('visibility') === 'private') q = q.not('user_ids', 'is', null);
      if (val('usage') === 'unused') q = q.eq('used_count', 0);
      if (val('usage') === 'used') q = q.gt('used_count', 0);
      if (val('usage') === 'limited') q = q.not('usage_limit', 'is', null);
      if (val('usage') === 'unlimited') q = q.is('usage_limit', null);
      if (val('expires_from')) q = q.gte('expiry_date', val('expires_from'));
      if (val('expires_to')) q = q.lte('expiry_date', val('expires_to'));
    } else if (val('status')) q = q.eq('status', val('status'));
    if (val('type') && tab !== 'campaigns') q = q.eq('discount_type', val('type'));
    if (val('from')) q = q.gte('day', val('from'));
    if (val('to')) q = q.lte('day', val('to'));
    if (val('q'))
      q = q.or(
        contains(
          tab === 'redemptions' ? ['search'] : coupons ? ['code', 'name', 'campaign'] : ['name'],
          val('q'),
        ),
      );
    const response = await q
      .order(sort, { ascending: val('dir') === 'asc', nullsFirst: false })
      .order('id')
      .range((page - 1) * size, page * size - 1);
    const rows = result(response).map(({ search, ...row }) => row);
    return json({ [tab]: rows, total: response.count, size });
  } catch (e) {
    console.error('Coupon studio lookup', e);
    return json(
      { error: 'Unable to load coupon data. Check the filters and studio migration.' },
      { status: 400 },
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const db = createAdminClient(),
    updated_by = auth.user.id;
  try {
    const { id, archive, action, settings, ids, tab, simulation } = await request.json();
    const campaigns = tab === 'campaigns';
    const table = db.from(campaigns ? 'coupon_campaigns' : 'coupon_codes');
    if (action || archive) {
      const selected = ids || [id];
      if (
        !Array.isArray(selected) ||
        !selected.length ||
        selected.length > 100 ||
        selected.some((x) => !uuid.test(x))
      )
        throw Error('Invalid selection');
      const op = archive ? 'archive' : action;
      if (!['archive', 'pause', 'activate'].includes(op)) throw Error('Unknown operation');
      let query = table
        .update({
          updated_by,
          ...(op === 'archive'
            ? { archived_at: new Date().toISOString() }
            : { is_active: op === 'activate' }),
        })
        .in('id', selected)
        .is('archived_at', null);
      if (!campaigns && op === 'activate') query = query.eq('review_required', false).eq('draft', false);
      return json({ success: true, changed: result(await query.select('id')).length });
    }
    if (campaigns) {
      const values = {
        name: String(settings.name || '').trim(),
        description: settings.description || null,
        budget: settings.budget || null,
        start_date: settings.start_date || null,
        expiry_date: settings.expiry_date || null,
        is_active: settings.is_active === true,
        updated_by,
      };
      if (!values.name || (values.budget != null && !(Number(values.budget) > 0)))
        throw Error('Check name and budget');
      const q = id ? table.update(values).eq('id', id).is('archived_at', null) : table.insert(values);
      return json(result(await q.select('id').single()));
    }
    if (
      typeof settings?.apply_to_all_users !== 'boolean' ||
      typeof settings?.apply_to_all_trips !== 'boolean'
    )
      throw Error('Specify who can use this coupon');
    if (simulation) {
      return json(
        result(
          await db.rpc('simulate_coupon', {
            settings: couponSettings(settings),
            existing_id: id || null,
            customer: simulation.customer || null,
            trip: simulation.trip || null,
            departure: simulation.departure || null,
            amount: simulation.amount || null,
          }),
        ),
      );
    }
    const saved = await saveCoupon(db, settings, updated_by, id);
    return json({ success: true, id: saved.id });
  } catch (e: any) {
    return json({ error: e.message || 'Coupon update failed' }, { status: 400 });
  }
}
