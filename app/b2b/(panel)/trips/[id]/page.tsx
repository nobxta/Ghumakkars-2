import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import SafeImage from '@/components/SafeImage';
import CopyButton from '@/components/b2b/CopyButton';
import s from '@/components/b2b/b2b.module.css';
import { getSeller } from '@/lib/b2b/auth';
import { getB2BTrip, type B2BDeparture } from '@/lib/b2b/trips';
import { rupees } from '@/lib/b2b/money';
import { IMG } from '@/lib/image';
import { formatDeparture } from '@/lib/recurrence';

export const metadata: Metadata = { title: 'Trip' };

const seats = (d: B2BDeparture, usual: number) => (d.b2b_price !== usual ? `${rupees(d.b2b_price)}, ` : '') + seatsIn(d);
const seatsIn = (d: B2BDeparture) =>
  d.status === 'full' ? 'Full' : d.seats_left === null ? 'Open' : `${d.seats_left} ${d.seats_left === 1 ? 'seat' : 'seats'} left`;

/** Small photos per line, so that the last line is full when it can be. */
const perLine = (photos: number, sizes: number[]) => sizes.find((n) => photos % n === 0) ?? sizes[0];

const List = ({ title, items, mark = '' }: { title: string; items: string[]; mark?: string }) => (items.length ? (
  <div><h2>{title}</h2><ul className={`${s.list} ${mark}`}>{items.map((i) => <li key={i}>{i}</li>)}</ul></div>
) : null);

export default async function SellerTripPage({ params }: { params: { id: string } }) {
  if (!(await getSeller())) redirect('/b2b/login');
  const trip = await getB2BTrip(params.id);
  const back = <Link href="/b2b/trips" className={s.back}><ArrowLeft aria-hidden />All trips</Link>;
  if (!trip) {
    return (
      <div className={s.wrap}>
        <div className={s.head}>{back}<h1>This trip isn’t available</h1><p>It was closed for sellers, or the link is wrong.</p></div>
      </div>
    );
  }
  return (
    <div className={s.wrap}>
      <div className={s.head}>
        {back}
        <h1>{trip.title}</h1>
        <p>{[trip.duration, trip.destination].filter(Boolean).join(' · ')}</p>
      </div>
      <div className={`${s.split} ${s.tour}`}>
        {trip.images.length > 0 && (
          <div className={`${s.card} ${s.gallery}`} style={{ '--few': perLine(trip.images.length - 1, [4, 3, 5]), '--many': perLine(trip.images.length - 1, [6, 5, 4, 7]) } as React.CSSProperties}>
            {trip.images.map((src, i) => (
              <a key={src} href={src} target="_blank" rel="noopener noreferrer" className={s.photo}>
                <SafeImage src={i === 0 ? IMG.cardLarge(src) : IMG.cardThumb(src)} alt={`${trip.title}, photo ${i + 1}`} />
              </a>
            ))}
          </div>
        )}
        <div>
          {trip.description && (
            <div className={`${s.card} ${s.text}`}><h2>About this trip</h2>{trip.description.split('\n\n').map((p, i) => <p key={i}>{p}</p>)}</div>
          )}
          {trip.highlights.length > 0 && <div className={s.card}><List title="Highlights" items={trip.highlights} /></div>}
          {trip.itinerary.length > 0 && (
            <div className={s.card}>
              <h2>Day by day</h2>
              {trip.itinerary.map((d, i) => (
                <div key={i} className={`${s.day} ${s.text}`}>
                  <span>Day {d.day}</span>
                  <h3>{d.title}</h3>
                  {d.text && <p>{d.text}</p>}
                  {d.points.length > 0 && <ul className={s.list}>{d.points.map((p) => <li key={p}>{p}</li>)}</ul>}
                  {d.meals && <p>Meals: {d.meals}</p>}
                </div>
              ))}
            </div>
          )}
          {(trip.included.length > 0 || trip.not_included.length > 0) && (
            <div className={`${s.card} ${s.two}`}>
              <List title="Included" items={trip.included} mark={s.yes} />
              <List title="Not included" items={trip.not_included} mark={s.no} />
            </div>
          )}
          {trip.extras.length > 0 && <div className={s.card}><List title="Free extras" items={trip.extras} /></div>}
        </div>

        <aside className={s.side}>
          <div className={s.card}>
            <div className={s.prices}>
              <div><small>You pay per traveller</small><b>{rupees(trip.b2b_price)}</b></div>
              <div><small>On our site</small><b>{rupees(trip.public_price)}</b></div>
            </div>
            {trip.status === 'open' && <Link href={`/b2b/bookings/new?trip=${trip.id}`} className="btn btn-primary btn-lg w-full mt-5">Book this trip</Link>}
            <div className={s.apiId}>
              <div><small>Trip ID for the API</small><code>{trip.id}</code></div>
              <CopyButton text={trip.id} />
            </div>
          </div>
          <div className={s.card}>
            <h2>Departures</h2>
            {trip.departures.length === 0 ? <p>Not open for booking now.</p> : (
              <ul className={s.dates}>
                {trip.departures.map((d) => <li key={d.date}>{formatDeparture(d.date)}<span>{seats(d, trip.b2b_price)}</span></li>)}
              </ul>
            )}
          </div>
          {trip.pickup_points.length > 0 && <div className={s.card}><List title="Pickup points" items={trip.pickup_points} /></div>}
        </aside>
      </div>
    </div>
  );
}
