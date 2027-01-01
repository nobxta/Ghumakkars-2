import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import BookingForm from '@/components/b2b/BookingForm';
import s from '@/components/b2b/b2b.module.css';
import { getSeller } from '@/lib/b2b/auth';
import { getSettings } from '@/lib/b2b/settings';
import { payText, termsFor } from '@/lib/b2b/terms';
import { listBookable } from '@/lib/b2b/trips';

export const metadata: Metadata = { title: 'New booking' };

export default async function NewBookingPage({ searchParams }: { searchParams: { trip?: string } }) {
  const seller = await getSeller();
  if (!seller) redirect('/b2b/login');
  const [trips, settings] = await Promise.all([listBookable(), getSettings()]);
  return (
    <div className={s.wrap}>
      <div className={s.head}>
        <Link href="/b2b/bookings" className={s.back}><ArrowLeft aria-hidden />All bookings</Link>
        <h1>New booking</h1>
      </div>
      {trips.length ? (
        <BookingForm trips={trips} startTrip={trips.some((t) => t.id === searchParams.trip) ? searchParams.trip! : ''} sendTickets={seller.send_tickets} paying={payText(termsFor(seller.terms, settings))} />
      ) : (
        <div className={`${s.card} ${s.empty}`}><h2>{settings.bookings_open ? 'No trip can be booked right now' : 'New bookings are paused'}</h2><p>{settings.bookings_open ? 'All dates are full or closed.' : 'We aren’t taking new seller bookings for a moment.'} Please look again later.</p></div>
      )}
    </div>
  );
}
