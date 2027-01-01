import type { Metadata } from 'next';
import { DeadLink, ResetForm } from '@/components/b2b/AccountForms';
import Gate from '@/components/b2b/Gate';
import { linkWorks } from '@/lib/b2b/auth';

export const metadata: Metadata = { title: 'Set a new password', referrer: 'no-referrer' };

export default async function ResetPage({ params }: { params: { token: string } }) {
  return <Gate>{(await linkWorks('reset', params.token)) ? <ResetForm token={params.token} /> : <DeadLink kind="reset" />}</Gate>;
}
