'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { IMG } from '@/lib/image';
import { formatDeparture } from '@/lib/recurrence';
import { upcomingDepartures, todayInIndia } from '@/lib/trip-dates';
import { tidyTitle, durationLabel } from '@/lib/regions';
import { Clock, Calendar, ArrowRight, Star, Mountain, Flame } from 'lucide-react';

/**
 * The one trip card used everywhere a trip is listed (the /trips page and
 * "More trips nearby" on a trip page), so every list looks the same.
 */

export interface Trip {
  id: string;
  slug?: string;
  title: string;
  short_description?: string;
  description: string;
  destination: string;
  original_price: number;
  discounted_price: number;
  discount_percentage: number;
  duration_days: number;
  duration_text?: string;
  max_participants: number;
  current_participants: number;
  start_date: string;
  end_date?: string;
  image_url?: string;
  cover_image_url?: string;
  included_features?: string[];
  highlights?: string[];
  is_active: boolean;
  status?: string;
  completed_at?: string;
  postponed_to_date?: string;
  booking_deadline_date?: string;
  seat_lock_price?: number;
  early_bird_price?: number;
  booking_disabled?: boolean;
  is_recurring?: boolean;
  recurrence_day?: number | null;
  recurrence_weeks_ahead?: number | null;
  custom_dates?: string[] | null;
  is_featured?: boolean;
  created_at?: string;
}

const inr = (n: number | string | null | undefined) =>
  Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const fmtShort = (d: string) => formatDeparture(d, { day: 'numeric', month: 'short' });

/** Days from today (India) to a YYYY-MM-DD date. */
function daysUntil(dateStr: string, today: Date) {
  const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000);
}

/** Can this trip be booked right now? (Shown on /trips, not switched off by admin, not full.) */
export function isBookable(trip: Trip): boolean {
  const seatsLeft = trip.max_participants ? Math.max(0, trip.max_participants - (trip.current_participants || 0)) : null;
  const open = trip.is_active || ['active', 'scheduled'].includes(trip.status || '');
  return seatsLeft !== 0 && open && !trip.booking_disabled;
}

export default function TripCard({ trip, departures: given, today: givenToday, eager }: { trip: Trip; departures?: string[]; today?: Date; eager?: boolean }) {
  const today = useMemo(() => givenToday || todayInIndia(), [givenToday]);
  const departures = useMemo(() => given || upcomingDepartures(trip as any, today), [given, trip, today]);
  const [imgBroken, setImgBroken] = useState(false);
  const href = `/trips/${trip.slug || trip.id}`;
  const image = trip.cover_image_url || trip.image_url;
  const seatsLeft = trip.max_participants ? Math.max(0, trip.max_participants - (trip.current_participants || 0)) : null;
  const price = Number(trip.discounted_price);
  const original = Number(trip.original_price);
  const seatLock = Number(trip.seat_lock_price || 0);
  const full = seatsLeft === 0;
  const closed = !isBookable(trip);
  const next = departures[0];
  const inDays = next ? daysUntil(next, today) : null;
  const duration = durationLabel(trip.duration_text, trip.duration_days);
  const title = tidyTitle(trip.title);

  // One badge on the photo, most useful first.
  const photoBadge = full ? { text: 'Fully booked', cls: 'bg-slate-900/80 text-white' }
    : seatsLeft != null && seatsLeft > 0 && seatsLeft < 5 ? { text: `Only ${seatsLeft} ${seatsLeft === 1 ? 'seat' : 'seats'} left`, cls: 'bg-orange-500 text-white', icon: <Flame className="h-3.5 w-3.5" aria-hidden /> }
    : inDays != null && inDays >= 0 && inDays <= 7 ? { text: inDays === 0 ? 'Leaves today' : inDays === 1 ? 'Leaves tomorrow' : `Leaves in ${inDays} days`, cls: 'bg-white/95 text-slate-900' }
    : null;

  return (
    <article className="group relative flex flex-col bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200">
      {/* Photo */}
      <div className="relative aspect-[16/10] bg-gradient-to-br from-purple-100 to-purple-50 overflow-hidden">
        {image && !imgBroken ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={IMG.cardLarge(image)}
            alt=""
            loading={eager ? 'eager' : 'lazy'}
            onError={() => setImgBroken(true)}
            className={`absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] ${full ? 'grayscale-[40%]' : ''}`}
          />
        ) : (
          <Mountain className="absolute inset-0 m-auto h-10 w-10 text-purple-300" aria-hidden />
        )}
        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2.5">
          {trip.is_featured ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-1 text-xs font-semibold text-amber-950 shadow-sm">
              <Star className="h-3 w-3" fill="currentColor" aria-hidden />Featured
            </span>
          ) : <span />}
          {trip.discount_percentage > 0 && (
            <span className="rounded-full bg-purple-700 px-2.5 py-1 text-xs font-bold text-white shadow-sm">{trip.discount_percentage}% off</span>
          )}
        </div>
        {photoBadge && (
          <span className={`absolute left-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold shadow-sm ${photoBadge.cls}`}>
            {photoBadge.icon}{photoBadge.text}
          </span>
        )}
      </div>

      {/* Details */}
      <div className="flex flex-1 flex-col p-4">
        <h3 className="text-[15px] sm:text-base font-bold leading-snug text-slate-900 line-clamp-2 sm:min-h-[2.75em] group-hover:text-purple-700 transition-colors">
          {/* The whole card is the link (stretched over it). */}
          <Link href={href} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
            {title}
          </Link>
        </h3>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-slate-600">
          <span className="inline-flex items-center gap-1.5"><Clock className="h-4 w-4 text-slate-400" aria-hidden />{duration}</span>
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="h-4 w-4 text-slate-400" aria-hidden />
            {next ? (
              <span>
                <span className="font-semibold text-slate-800">{fmtShort(next)}</span>
                {departures.length > 1 && <span className="text-slate-500"> + {departures.length - 1} more {departures.length - 1 === 1 ? 'date' : 'dates'}</span>}
              </span>
            ) : 'Dates coming soon'}
          </span>
        </div>

        {/* Price + action */}
        <div className="mt-auto pt-3">
          <div className="flex items-end justify-between gap-2 border-t border-slate-100 pt-3">
            <div className="min-w-0">
              <p className="flex items-baseline gap-1.5 leading-none whitespace-nowrap">
                <span className="text-xl font-bold tracking-tight text-slate-900 tabular-nums">₹{inr(price)}</span>
                {original > price && <span className="text-xs text-slate-400 line-through tabular-nums">₹{inr(original)}</span>}
              </p>
              <p className="mt-1.5 text-xs leading-snug text-slate-500">
                per person
                {closed
                  ? <span className="font-semibold text-slate-700"> · {full ? 'fully booked' : 'bookings paused'}</span>
                  : seatLock > 0 ? <> · reserve for <span className="font-semibold text-slate-700">₹{inr(seatLock)}</span></> : null}
              </p>
            </div>
            <span
              aria-hidden
              className={`shrink-0 inline-flex items-center gap-1 rounded-xl px-3 h-9 text-sm font-semibold transition-colors ${
                closed ? 'bg-slate-100 text-slate-500' : 'bg-purple-700 text-white group-hover:bg-purple-800'
              }`}
            >
              {closed ? 'Details' : 'View'}
              {!closed && <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />}
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}
