import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { planAccountDeletion, executeAccountDeletion } from '@/lib/account-delete';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function currentUser() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return { supabase, user };
}

/** What deleting this account would do — drives the warnings on /profile/delete. */
export async function GET() {
  try {
    const { user } = await currentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const plan = await planAccountDeletion(createAdminClient(), user.id);
    return NextResponse.json({
      isAdmin: plan.isAdmin,
      walletBalance: plan.walletBalance,
      referrals: plan.referrals,
      totalBookings: plan.totalBookings,
      active: plan.active,
      keptBookings: plan.keptBookings,
      removedBookings: plan.removedBookings,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Could not check your account' }, { status: 500 });
  }
}

/** Delete the signed-in user's own account. Body: { confirm: "DELETE" }. */
export async function DELETE(request: NextRequest) {
  try {
    const { supabase, user } = await currentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json().catch(() => ({}));
    if (String(body?.confirm || '').trim().toUpperCase() !== 'DELETE') {
      return NextResponse.json({ error: 'Type DELETE to confirm.' }, { status: 400 });
    }

    const admin = createAdminClient();
    const plan = await planAccountDeletion(admin, user.id);
    if (plan.isAdmin) {
      return NextResponse.json({ error: 'Admin accounts can’t be deleted here. Ask another admin to remove it.' }, { status: 403 });
    }
    if (plan.active.length) {
      return NextResponse.json(
        { error: 'You have an active booking. Finish or cancel it before deleting your account.', code: 'ACTIVE_BOOKINGS', active: plan.active },
        { status: 409 },
      );
    }

    await executeAccountDeletion(admin, user.id, plan);
    await supabase.auth.signOut().catch(() => {});
    return NextResponse.json({ ok: true, keptBookings: plan.keptBookings });
  } catch (e: any) {
    console.error('Account delete failed:', e);
    return NextResponse.json({ error: e?.message || 'Failed to delete your account' }, { status: 500 });
  }
}
