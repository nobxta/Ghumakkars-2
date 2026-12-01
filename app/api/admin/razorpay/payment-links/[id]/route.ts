import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth-helpers';
import { razorpayClient } from '@/lib/razorpay-confirm';
import { createAdminClient } from '@/lib/supabase/admin';
import { paymentsByRazorpayId } from '@/lib/razorpay-payment-lookup';
import { withErrorLog } from '@/lib/error-log';

export const runtime = 'nodejs';

/**
 * POST /api/admin/razorpay/payment-links/:id
 * Body: { action: 'cancel' } or { action: 'notify', medium: 'sms' | 'email' }
 */
async function handlePOST(request: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const body = await request.json().catch(() => ({}));
  const id = String(params.id || '');
  if (!/^plink_[A-Za-z0-9]+$/.test(id)) return NextResponse.json({ error: 'Invalid link id' }, { status: 400 });

  let razorpay: any;
  try {
    razorpay = razorpayClient();
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }

  try {
    if (body.action === 'cancel') {
      await razorpay.paymentLink.cancel(id);
      return NextResponse.json({ ok: true, message: 'Link cancelled' });
    }
    if (body.action === 'notify' && ['sms', 'email'].includes(body.medium)) {
      await razorpay.paymentLink.notifyBy(id, body.medium);
      return NextResponse.json({ ok: true, message: `Sent again by ${body.medium === 'sms' ? 'SMS' : 'email'}` });
    }
    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (e: any) {
    const msg = e?.error?.description || e?.message || 'Razorpay rejected the request';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

/**
 * GET /api/admin/razorpay/payment-links/:id
 * One link with its payments, and whether each payment is recorded on a booking.
 */
async function handleGET(_request: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  const id = String(params.id || '');
  if (!/^plink_[A-Za-z0-9]+$/.test(id)) return NextResponse.json({ error: 'Invalid link id' }, { status: 400 });

  let razorpay: any;
  try {
    razorpay = razorpayClient();
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
  let l: any;
  try {
    l = await razorpay.paymentLink.fetch(id);
  } catch (e: any) {
    return NextResponse.json({ error: e?.error?.description || 'Link not found on Razorpay' }, { status: 404 });
  }

  const admin = createAdminClient();
  const ids = (l.payments || []).map((p: any) => p.payment_id).filter(Boolean);
  const ours = await paymentsByRazorpayId(admin, ids);
  let booking: { id: string; trip: string | null; status: string } | null = null;
  if (l.notes?.bookingId) {
    const { data } = await admin.from('bookings').select('id, booking_status, trips(title)').eq('id', l.notes.bookingId).maybeSingle();
    if (data) {
      const t: any = Array.isArray((data as any).trips) ? (data as any).trips[0] : (data as any).trips;
      booking = { id: (data as any).id, trip: t?.title || null, status: (data as any).booking_status };
    }
  }

  return NextResponse.json({
    link: {
      id: l.id,
      short_url: l.short_url,
      amount: Number(l.amount) / 100,
      amount_paid: Number(l.amount_paid || 0) / 100,
      status: l.status,
      description: l.description || null,
      customer: l.customer || {},
      created_at: l.created_at,
      expire_by: l.expire_by || null,
      cancelled_at: l.cancelled_at || null,
      reference_id: l.reference_id || null,
      notify: l.notify || {},
      notes: l.notes || {},
    },
    booking,
    payments: (l.payments || []).map((p: any) => ({
      id: p.payment_id,
      amount: Number(p.amount) / 100,
      method: p.method || null,
      status: p.status,
      created_at: p.created_at,
      recorded: ours[p.payment_id] || null,
    })),
  });
}

export const GET = withErrorLog('payment', 'View Razorpay payment link', handleGET);
export const POST = withErrorLog('payment', 'Update Razorpay payment link', handlePOST);
