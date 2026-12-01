import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireAdmin } from '@/lib/auth-helpers';
import { razorpayClient } from '@/lib/razorpay-confirm';
import { withErrorLog } from '@/lib/error-log';
import { paymentsByRazorpayId } from '@/lib/razorpay-payment-lookup';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/admin/razorpay/refunds — the latest refunds, straight from Razorpay. */
async function handleGET() {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  let razorpay: any;
  try {
    razorpay = razorpayClient();
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
  const res: any = await razorpay.refunds.all({ count: 100 });
  const items: any[] = res?.items || [];
  const ours = await paymentsByRazorpayId(createAdminClient(), items.map((r) => r.payment_id));
  return NextResponse.json({
    refunds: items.map((r) => ({
      id: r.id,
      payment_id: r.payment_id,
      amount: Number(r.amount) / 100,
      status: r.status,
      speed: r.speed_processed || r.speed_requested || null,
      arn: r.acquirer_data?.arn || r.acquirer_data?.rrn || null,
      reason: r.notes?.reason || null,
      created_at: r.created_at,
      ours: ours[r.payment_id] || null,
    })),
  });
}

export const GET = withErrorLog('payment', 'List Razorpay refunds', handleGET);
