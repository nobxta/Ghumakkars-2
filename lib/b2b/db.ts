import { createClient } from '@supabase/supabase-js';

/**
 * Service-role database client for everything B2B. Use it instead of
 * createAdminClient(): Next.js saves the answers of plain reads on disk and
 * reuses them, even in "force-dynamic" routes. A deleted API key or a paused
 * seller would keep working, and prices would be old.
 */
export function b2bDb() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('SUPABASE_SERVICE_ROLE_KEY is required for the B2B pages.');
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, { ...init, cache: 'no-store' }) },
  });
}
