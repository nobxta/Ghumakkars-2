import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import BookingsView from '@/components/b2b/BookingsView';
import s from '@/components/b2b/b2b.module.css';
import { getSeller } from '@/lib/b2b/auth';
import { listBookings } from '@/lib/b2b/bookings';

export const metadata: Metadata = { title: 'Bookings' };

export default async function BookingsPage({ searchParams }: { searchParams: { show?: string } }) {
  const seller = await getSeller();
  if (!seller) redirect('/b2b/login');
  const bookings = await listBookings(seller.id);
  return (
    <div className={s.wrap}>
      <div className={s.head}><h1>Bookings</h1><p>Amounts are what you pay us, not what your customer paid you.</p></div>
      {bookings.length ? <BookingsView unpaid={searchParams.show === 'unpaid'} bookings={bookings.map(({ account_id, payments, ...b }) => b)} /> : (
        <div className={`${s.card} ${s.empty}`}>
          <h2>No bookings yet</h2>
          <p>Add one with New booking, or send it from your website with the <Link href="/b2b/docs#bookings" className={s.link}>API</Link>.</p>
        </div>
      )}
    </div>
  );
}
