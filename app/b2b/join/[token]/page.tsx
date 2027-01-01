import type { Metadata } from 'next';
import { DeadLink, JoinForm } from '@/components/b2b/AccountForms';
import Gate from '@/components/b2b/Gate';
import { linkWorks } from '@/lib/b2b/auth';

export const metadata: Metadata = { title: 'Create your seller account', referrer: 'no-referrer' };

export default async function JoinPage({ params }: { params: { token: string } }) {
  return <Gate>{(await linkWorks('invite', params.token)) ? <JoinForm token={params.token} /> : <DeadLink kind="invite" />}</Gate>;
}
