import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireAdmin } from '@/lib/auth-helpers';
import { authAvatarUrl } from '@/lib/auth-avatar';
import { googleIdentity } from '@/lib/google-identity';

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdmin();
    if (auth instanceof NextResponse) return auth;

    const adminClient = createAdminClient();

    const { data: users, error: usersError } = await adminClient
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false });

    if (usersError) {
      console.error('Error fetching users:', usersError);
      return NextResponse.json(
        { error: usersError.message || 'Failed to fetch users' },
        { status: 500 }
      );
    }

    // Auth records hold the Google details (photo, whether they use Google
    // sign-in), which profiles don't. One paged read covers every user.
    const authAvatars = new Map<string, string>();
    const googleUsers = new Map<string, { signedUp: boolean; picture: string | null }>();
    try {
      for (let page = 1; page <= 50; page++) {
        const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage: 1000 });
        if (error || !data?.users?.length) break;
        for (const au of data.users) {
          const url = authAvatarUrl(au);
          if (url) authAvatars.set(au.id, url);
          const google = googleIdentity(au);
          if (google) googleUsers.set(au.id, { signedUp: google.signedUpWithGoogle, picture: google.picture });
        }
        if (data.users.length < 1000) break;
      }
    } catch (e) {
      console.error('Error fetching auth users:', e);
    }

    const merged = (users || []).map((u: any) => {
      const google = googleUsers.get(u.id);
      return {
        ...u,
        avatar_url: u.avatar_url || authAvatars.get(u.id) || null,
        google_linked: Boolean(google),
        google_signup: Boolean(google?.signedUp),
      };
    });

    return NextResponse.json({ users: merged });
  } catch (error: any) {
    console.error('Error fetching users:', error);
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}
