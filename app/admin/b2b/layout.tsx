import type { Metadata } from 'next';
import B2BShell from '@/components/admin/b2b/Shell';

export const metadata: Metadata = { title: 'B2B' };

/** The admin layout above has already checked that this is an admin. */
export default function B2BLayout({ children }: { children: React.ReactNode }) {
  return <B2BShell>{children}</B2BShell>;
}
