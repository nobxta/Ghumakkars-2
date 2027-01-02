import { TripSkeleton } from '@/components/admin/trip/TripSkeleton';
import s from '@/components/admin/trip/trip.module.css';

export default function Loading() {
  return <div className={s.page}><TripSkeleton /></div>;
}
