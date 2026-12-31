import { NextRequest } from 'next/server';
import { mailRoute } from '@/lib/mailbox/http';
import type { MailPerson } from '@/lib/mailbox/types';
import { createAdminClient } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET ?q= → registered users with an email address: the newest ones, or those that match. */
export async function GET(request: NextRequest) {
  return mailRoute(async () => {
    // These characters break the filter syntax of the database API.
    const q = (request.nextUrl.searchParams.get('q') || '').replace(/[,()"\\%*]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
    let query = createAdminClient().from('profiles').select('id, full_name, first_name, last_name, email, phone').not('email', 'is', null);
    if (q) {
      const digits = q.replace(/\D/g, '');
      query = query.or([
        ...['full_name', 'first_name', 'last_name', 'email'].map((c) => `${c}.ilike.%${q}%`),
        ...(digits.length >= 4 ? [`phone.ilike.%${digits.slice(-10)}%`] : []),
      ].join(','));
    }
    const { data, error } = await query.order('created_at', { ascending: false }).limit(30);
    if (error) throw error;
    const people: MailPerson[] = (data || []).filter((u: any) => u.email?.includes('@')).map((u: any) => ({
      id: u.id,
      name: u.full_name || [u.first_name, u.last_name].filter(Boolean).join(' ') || '',
      email: u.email.toLowerCase(),
      phone: u.phone || null,
    }));
    return { people };
  });
}
