import { redirect } from 'next/navigation';
import Shell from '@/components/b2b/Shell';
import { getSeller } from '@/lib/b2b/auth';

/** Everything in here needs a signed-in seller. Pages check again themselves before reading prices. */
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const seller = await getSeller();
  if (!seller) redirect('/b2b/login');
  return <Shell company={seller.company}>{children}</Shell>;
}
