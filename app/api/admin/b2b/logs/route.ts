import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth-helpers';
import { b2bDb } from '@/lib/b2b/db';
import { withErrorLog } from '@/lib/error-log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PAGE = 60;
const KINDS = ['booking', 'payment', 'seller', 'trip', 'api', 'setting'];
const API_DAYS = 30;

/**
 * GET ?kind=&account=&booking=&before= → newest first, 60 at a time. `more` says if older ones exist.
 * kind=problems: failed calls and logins, together with the B2B lines of the Error Logs page.
 */
export const GET = withErrorLog('admin', 'B2B logs', async (request: NextRequest) => {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const q = request.nextUrl.searchParams;
  const [kind, account, booking, before] = [q.get('kind'), q.get('account'), q.get('booking'), Number(q.get('before')) || 0];
  const db = b2bDb();

  // API calls are many and soon useless. Everything else stays.
  if (!before) {
    const { error } = await db.from('b2b_logs').delete().eq('kind', 'api').lt('created_at', new Date(Date.now() - API_DAYS * 864e5).toISOString());
    if (error) throw error;
  }

  let query = db.from('b2b_logs').select('id, created_at, kind, actor, message, failed, account_id, booking_id');
  if (kind === 'problems') query = query.eq('failed', true);
  else if (kind && KINDS.includes(kind)) query = query.eq('kind', kind);
  if (account) query = query.eq('account_id', account);
  if (booking) query = query.eq('booking_id', booking);
  if (before) query = query.lt('id', before);
  const { data, error } = await query.order('id', { ascending: false }).limit(PAGE + 1);
  if (error) throw error;
  const rows: any[] = data.slice(0, PAGE);

  let errors: any[] = [];
  if (kind === 'problems' && !account && !before) {
    const found = await db.from('error_logs').select('id, created_at, process, message, booking_id').like('process', 'B2B%').order('created_at', { ascending: false }).limit(PAGE);
    if (found.error) throw found.error;
    errors = found.data.map((e) => ({ id: `e${e.id}`, created_at: e.created_at, kind: 'error', actor: null, message: `${e.process}: ${e.message}`, failed: true, account_id: null, booking_id: e.booking_id }));
  }
  return NextResponse.json({
    rows: errors.length ? [...rows, ...errors].sort((a, b) => b.created_at.localeCompare(a.created_at)) : rows,
    more: data.length > PAGE ? rows[rows.length - 1].id : null,
  });
});
