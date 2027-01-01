import type { Metadata } from 'next';
import Unsubscribe from './Unsubscribe';

export const metadata: Metadata = { title: 'Unsubscribe', robots: { index: false, follow: false } };

export default function Page({ searchParams }: { searchParams: { t?: string | string[] } }) {
  return <Unsubscribe token={typeof searchParams.t === 'string' ? searchParams.t : ''} />;
}
