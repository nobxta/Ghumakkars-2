import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import V2Shell from '@/components/admin-v2/Shell';
// Shared admin dialogs (payment review, quick add, search, offline booking) use these.
import '../admin/admin-styles.css';
import '../admin/admin-dark.css';
import './v2.css';

const jakarta = localFont({ src: '../fonts/jakarta-latin.woff2', weight: '200 800', display: 'swap' });

export const metadata: Metadata = { title: 'Admin V2', robots: { index: false, follow: false } };

/** Same gate as app/admin/layout.tsx: signed-out visitors go home, non-admins get a 404. */
export default async function AdminV2Layout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/');
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single();
  if (profile?.role !== 'admin') notFound();
  return <V2Shell fontClass={jakarta.className}>{children}</V2Shell>;
}
