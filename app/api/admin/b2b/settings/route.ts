import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth-helpers';
import { logB2B } from '@/lib/b2b/log';
import { saveSettings, type B2BSettings } from '@/lib/b2b/settings';
import { payText, readTerms } from '@/lib/b2b/terms';
import { withErrorLog } from '@/lib/error-log';

export const runtime = 'nodejs';

/** PATCH { bookings_open?, auto_confirm?, close_days?, terms?, pay_note?, extra_rules? } → how B2B works for all sellers. */
export const PATCH = withErrorLog('admin', 'B2B settings', async (request: NextRequest) => {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const body = await request.json().catch(() => ({}));
  const change: Partial<B2BSettings> = {};
  const news: string[] = [];
  if (typeof body?.bookings_open === 'boolean') {
    change.bookings_open = body.bookings_open;
    news.push(body.bookings_open ? 'Sellers can book again' : 'Paused new seller bookings');
  }
  if (typeof body?.auto_confirm === 'boolean') {
    change.auto_confirm = body.auto_confirm;
    news.push(body.auto_confirm ? 'Turned automatic confirm on' : 'Turned automatic confirm off');
  }
  if (Number.isInteger(body?.close_days) && body.close_days >= 0 && body.close_days <= 60) {
    change.close_days = body.close_days;
    news.push(body.close_days ? `Booking closes ${body.close_days} ${body.close_days === 1 ? 'day' : 'days'} before a trip leaves` : 'Sellers can book until the day a trip leaves');
  }
  if (body?.terms) {
    const terms = readTerms(body.terms);
    if ('error' in terms) return NextResponse.json({ error: terms.error }, { status: 400 });
    Object.assign(change, terms.value);
    news.push(`Changed the payment terms. ${payText(terms.value)}`);
  }
  for (const [key, what] of [['pay_note', 'the note about paying you'], ['extra_rules', 'your own seller rules']] as const) {
    if (typeof body?.[key] !== 'string') continue;
    change[key] = body[key].trim().slice(0, 2000) || null;
    news.push(change[key] ? `Changed ${what}` : `Removed ${what}`);
  }
  if (!news.length) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  await saveSettings(change);
  for (const message of news) await logB2B({ kind: 'setting', actor: 'admin', message });
  return NextResponse.json({ ok: true });
});
