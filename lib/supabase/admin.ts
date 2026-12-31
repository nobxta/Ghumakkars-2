import { createClient } from '@supabase/supabase-js'

/**
 * Admin client with service role key - bypasses RLS
 * ⚠️ WARNING: Only use this in server-side code (API routes, Server Actions, etc.)
 * Never expose this key to the client!
 *
 * `fresh`: always read the database. Next.js otherwise saves the answers of plain
 * reads for up to a year when nothing reads cookies first, even on
 * "force-dynamic" pages. Use it on public pages that must be live, but not on
 * cached ones: it would stop them being cached.
 */
export function createAdminClient(options: { fresh?: boolean } = {}) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      'Missing Supabase admin environment variables. SUPABASE_SERVICE_ROLE_KEY is required for admin operations.'
    )
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    ...(options.fresh
      ? { global: { fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, { ...init, cache: 'no-store' }) } }
      : {}),
  })
}

