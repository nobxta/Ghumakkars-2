import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireAdmin } from '@/lib/auth-helpers';
import { razorpayClient } from '@/lib/razorpay-confirm';
import { withErrorLog } from '@/lib/error-log';
import { paymentsByRazorpayId } from '@/lib/razorpay-payment-lookup';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/admin/razorpay/disputes — chargebacks raised by customers' banks. */
async function handleGET() {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  let razorpay: any;
  try {
    razorpay = razorpayClient();
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
  const res: any = await razorpay.disputes.all({ count: 100 });
  const items: any[] = res?.items || [];
  const ours = await paymentsByRazorpayId(createAdminClient(), items.map((d) => d.payment_id));
  return NextResponse.json({
    disputes: items.map((d) => ({
      id: d.id,
      payment_id: d.payment_id,
      amount: Number(d.amount) / 100,
      amount_deducted: Number(d.amount_deducted || 0) / 100,
      status: d.status,
      phase: d.phase || null,
      reason: d.reason_description || d.reason_code || null,
      respond_by: d.respond_by || null,
      created_at: d.created_at,
      ours: ours[d.payment_id] || null,
    })),
  });
}

export const GET = withErrorLog('payment', 'List Razorpay disputes', handleGET);
