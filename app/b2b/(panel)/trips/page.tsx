import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import TripCard from '@/components/b2b/TripCard';
import s from '@/components/b2b/b2b.module.css';
import { getSeller } from '@/lib/b2b/auth';
import { listB2BTrips } from '@/lib/b2b/trips';

export const metadata: Metadata = { title: 'Trips' };

export default async function SellerTripsPage() {
  if (!(await getSeller())) redirect('/b2b/login');
  const trips = await listB2BTrips();
  return (
    <div className={s.wrap}>
      <div className={s.head}>
        <h1>Trips you can sell</h1>
        <p>You pay us the B2B price for each traveller. Sell at any price you like: the difference is yours.</p>
      </div>
      {trips.length === 0 ? (
        <div className={`${s.card} ${s.empty}`}>
          <h2>No trips yet</h2>
          <p>We haven’t opened any trips for sellers. They will show here and in the API as soon as we do.</p>
        </div>
      ) : <div className={s.grid}>{trips.map((t) => <TripCard key={t.id} trip={t} />)}</div>}
    </div>
  );
}
