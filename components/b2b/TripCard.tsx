import Link from 'next/link';
import SafeImage from '@/components/SafeImage';
import { rupees } from '@/lib/b2b/money';
import type { B2BTrip } from '@/lib/b2b/trips';
import { IMG } from '@/lib/image';
import { formatDeparture } from '@/lib/recurrence';
import s from './b2b.module.css';

const when = (t: B2BTrip) =>
  t.next_departure ? `Next: ${formatDeparture(t.next_departure)}` : t.status === 'full' ? 'All dates are full' : 'Not open for booking now';

export default function TripCard({ trip: t }: { trip: B2BTrip }) {
  return (
    <Link href={`/b2b/trips/${t.id}`} className={s.trip}>
      <div className={`${s.photo} ${t.status === 'open' ? '' : s.off}`}>
        {t.images[0] && <SafeImage src={IMG.cardThumb(t.images[0])} alt="" hideParent={false} />}
      </div>
      <div>
        <h2>{t.title}</h2>
        <p>{t.duration}</p>
        <p>{when(t)}</p>
        <div className={s.prices}>
          <div><small>You pay</small><b>{rupees(t.b2b_price)}</b></div>
          <div><small>On our site</small><b>{rupees(t.public_price)}</b></div>
        </div>
      </div>
    </Link>
  );
}
