'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

const OK_KEY = 'gk_profile_ok';

/** Remember (for this browser tab) that this user has a mobile number. */
function markProfileComplete(userId: string) {
  try {
    sessionStorage.setItem(OK_KEY, userId);
  } catch {
    // private mode etc. — the guard just checks again next time
  }
}

function isMarkedComplete(userId: string) {
  try {
    return sessionStorage.getItem(OK_KEY) === userId;
  } catch {
    return false;
  }
}

const SKIP = ['/auth', '/admin', '/api', '/b2b'];

/**
 * A user who signed up with Google but closed the "add your mobile number"
 * step is sent back to it on their next page view. Checks the database at most
 * once per tab; signed-out visitors cost nothing (local session read only).
 */
export default function ProfileCompletionGuard() {
  const pathname = usePathname() || '/';
  const router = useRouter();

  useEffect(() => {
    if (SKIP.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return;
    let cancelled = false;
    (async () => {
      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session || cancelled || isMarkedComplete(session.user.id)) return;
      const { data: profile, error } = await supabase
        .from('profiles')
        .select('phone, phone_number, role')
        .eq('id', session.user.id)
        .maybeSingle();
      if (cancelled || error) return;
      if (profile && (profile.phone || profile.phone_number || profile.role === 'admin')) {
        markProfileComplete(session.user.id);
        return;
      }
      const here = `${pathname}${window.location.search}`;
      router.replace(`/auth/complete-profile?next=${encodeURIComponent(here)}`);
    })();
    return () => {
      cancelled = true;
    };
  }, [pathname, router]);

  return null;
}
