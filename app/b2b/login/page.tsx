import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/b2b/AccountForms';
import Gate from '@/components/b2b/Gate';
import { getSeller } from '@/lib/b2b/auth';

export const metadata: Metadata = { title: 'Seller login' };

export default async function SellerLoginPage({ searchParams }: { searchParams: { changed?: string } }) {
  if (await getSeller()) redirect('/b2b');
  return <Gate><LoginForm passwordChanged={searchParams.changed === '1'} /></Gate>;
}
