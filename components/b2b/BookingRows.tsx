import Link from 'next/link';
import SafeImage from '@/components/SafeImage';
import type { B2BBooking, B2BStatus, PanelBooking } from '@/lib/b2b/bookings';
import { rupees } from '@/lib/b2b/money';
import { IMG } from '@/lib/image';
import { nextPayment } from '@/lib/b2b/terms';
import { formatDeparture, toDateString } from '@/lib/recurrence';
import { todayInIndia } from '@/lib/trip-dates';
import s from './b2b.module.css';

export const STATUS_TEXT: Record<B2BStatus, string> = {
  waiting: 'Waiting for us', confirmed: 'Confirmed', completed: 'Completed', cancelled: 'Cancelled',
};

/** "Asha Rao and 2 more" */
export const people = (b: Pick<B2BBooking, 'travellers'>) =>
  b.travellers[0].name + (b.travellers.length > 1 ? ` and ${b.travellers.length - 1} more` : '');

export const Status = ({ status }: { status: B2BStatus }) => <span className={`${s.status} ${s[status]}`}>{STATUS_TEXT[status]}</span>;

export function BookingRows({ bookings }: { bookings: PanelBooking[] }) {
  const today = toDateString(todayInIndia());
  return (
    <ul className={s.rows}>
      {bookings.map((b) => (
        <li key={b.id} className={b.status === 'cancelled' ? s.gone : undefined}>
          <Link href={`/b2b/bookings/${b.id}`}>
            <span className={s.photo}>{b.image && <SafeImage src={IMG.cardThumb(b.image)} alt="" hideParent={false} />}</span>
            <span className={s.name}>{people(b)}</span>
            <span className={s.what}>{b.trip.title}</span>
            <span className={s.on}>{b.departure_date && formatDeparture(b.departure_date)}</span>
            <Status status={b.status} />
            <span className={s.sum}>
              <b>{rupees(b.total)}</b>
              {b.status !== 'cancelled' && (b.due > 0 ? <span className={s.owed}>{rupees(b.due)} {nextPayment(b, today)?.late ? 'late' : 'to pay'}</span> : 'Paid')}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
