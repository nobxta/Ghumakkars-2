'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import type { Icon } from '@phosphor-icons/react/dist/lib/types';
import { ArrowLeftIcon as ArrowLeft } from '@phosphor-icons/react/dist/csr/ArrowLeft';
import { ArrowRightIcon as ArrowRight } from '@phosphor-icons/react/dist/csr/ArrowRight';
import { BirdIcon as Bird } from '@phosphor-icons/react/dist/csr/Bird';
import { BusIcon as Bus } from '@phosphor-icons/react/dist/csr/Bus';
import { CalendarBlankIcon as CalendarBlank } from '@phosphor-icons/react/dist/csr/CalendarBlank';
import { CalendarCheckIcon as CalendarCheck } from '@phosphor-icons/react/dist/csr/CalendarCheck';
import { CaretDownIcon as CaretDown } from '@phosphor-icons/react/dist/csr/CaretDown';
import { CheckIcon as Check } from '@phosphor-icons/react/dist/csr/Check';
import { CheckCircleIcon as CheckCircle } from '@phosphor-icons/react/dist/csr/CheckCircle';
import { ClockIcon as Clock } from '@phosphor-icons/react/dist/csr/Clock';
import { ForkKnifeIcon as ForkKnife } from '@phosphor-icons/react/dist/csr/ForkKnife';
import { GiftIcon as Gift } from '@phosphor-icons/react/dist/csr/Gift';
import { LockSimpleIcon as LockSimple } from '@phosphor-icons/react/dist/csr/LockSimple';
import { MapPinIcon as MapPin } from '@phosphor-icons/react/dist/csr/MapPin';
import { ShareNetworkIcon as ShareNetwork } from '@phosphor-icons/react/dist/csr/ShareNetwork';
import { ShieldCheckIcon as ShieldCheck } from '@phosphor-icons/react/dist/csr/ShieldCheck';
import { StarIcon as Star } from '@phosphor-icons/react/dist/csr/Star';
import { TagIcon as Tag } from '@phosphor-icons/react/dist/csr/Tag';
import { WhatsappLogoIcon as WhatsappLogo } from '@phosphor-icons/react/dist/csr/WhatsappLogo';
import { XIcon as X } from '@phosphor-icons/react/dist/csr/X';
import { XCircleIcon as XCircle } from '@phosphor-icons/react/dist/csr/XCircle';
import { createClient, getSessionUser } from '@/lib/supabase/client';
import { formatDeparture, scheduleLabel, type DateSettings } from '@/lib/recurrence';
import { todayInIndia, upcomingDepartures } from '@/lib/trip-dates';
import { returnToList } from '@/lib/trips-list-view';
import { askAboutTripLink, tripQuestionLink } from '@/lib/contact';
import { bookingEnded, isClosedForBooking, seatCount, seatsLeftOn } from '@/lib/trip-seats';
import { placeLine, tidyTitle } from '@/lib/regions';
import { startCityLabel } from '@/lib/start-cities';
import { blocks, dayText, dayTitle, lengthInWords, listItems, pickupPoints, plain } from '@/lib/trip-text';
import TripCard, { isBookable, type Trip as CardTrip } from '@/components/trips/TripCard';
import cardStyles from '@/components/trips/TripCard.module.css';
import Gallery from './Gallery';
import { effectivePerPersonPrice } from '@/lib/early-bird';
import { listPriceOn, priceRange } from '@/lib/trip-price';
import { dueInWords } from '@/lib/payment-due';
import { iconFor, placeIcon } from './included-icon';

interface ItineraryDay { day?: number; title?: string; description?: string; activities?: string[] }

interface Trip {
  id: string;
  slug?: string;
  title: string;
  description: string;
  short_description?: string;
  full_description?: string;
  destination: string;
  original_price: number;
  discounted_price: number;
  discount_percentage: number;
  seat_lock_price?: number;
  early_bird_price?: number;
  early_bird_conditions?: any;
  duration_days: number;
  max_participants: number;
  current_participants: number;
  start_date: string;
  end_date?: string;
  booking_deadline_date?: string;
  image_url?: string;
  cover_image_url?: string;
  gallery_images?: string[];
  included_features?: string[];
  excluded_features?: string[];
  highlights?: string[];
  free_perks?: string[];
  duration_text?: string;
  display_sections?: {
    photos?: boolean;
    itinerary?: boolean;
    highlights?: boolean;
    perks?: boolean;
    included?: boolean;
  };
  day_wise_itinerary?: ItineraryDay[] | any;
  is_active: boolean;
  status?: string;
  completed_at?: string;
  postponed_to_date?: string;
  cancellation_reason?: string;
  payment_due_days_before?: number | null;
  booking_disabled?: boolean;
  is_featured?: boolean | null;
  is_recurring?: boolean;
  recurrence_day?: number | null;
  recurrence_weeks_ahead?: number | null;
  custom_dates?: string[] | null;
  date_settings?: DateSettings | null;
  pickup_points?: string[] | null;
  seats_taken?: Record<string, number> | null;
}

export type NearbyGroup = { title: string; trips: CardTrip[] };

const rupees = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
const longDate = (d: string) => formatDeparture(d.slice(0, 10), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const dayMonth = (d: string) => formatDeparture(d.slice(0, 10), { day: 'numeric', month: 'short' });

/** How many to show before "N more": never a button for a single leftover. */
const atFirst = (total: number, first: number) => (total <= first + 1 ? total : first);
/** Hides item `i` of a long list until it is opened. Phones show fewer than larger screens. */
const cut = (i: number, total: number, phone: number, pc: number) =>
  `${i >= atFirst(total, phone) ? 'max-sm:hidden' : ''} ${i >= atFirst(total, pc) ? 'sm:hidden' : ''}`;

const card = 'rounded-2xl border border-gray-200 bg-white shadow-sm';
const textButton = 'no-min-touch inline-flex h-10 items-center gap-1 text-sm font-semibold text-purple-700 hover:text-purple-800';

/**
 * A trip's page. The trip comes from the server (page.tsx); this part owns the
 * photos, the day plan, sharing and the way to the booking form, where the date and
 * pickup point are chosen. Here they are only told.
 */
export default function TripDetailClient({ trip, nearby = [], dueDays }: { trip: Trip; nearby?: NearbyGroup[]; dueDays: number }) {
  const params = useParams();
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [openDays, setOpenDays] = useState<number[]>([0]);
  const [copied, setCopied] = useState(false);
  const [more, setMore] = useState<Record<string, boolean>>({}); // which "show more" are open

  useEffect(() => {
    getSessionUser(createClient()).then(({ data }) => setUser(data.user));
  }, []);

  // Left open in the background for a while (an installed app often is): get the current price, dates and seats.
  useEffect(() => {
    let left = 0;
    const onChange = () => {
      if (document.hidden) left = Date.now();
      else if (left && Date.now() - left > 60_000) router.refresh();
    };
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, [router]);

  const isCompleted = trip.status === 'completed';
  const isCancelled = trip.status === 'cancelled';
  const isPostponed = trip.status === 'postponed';
  const isPastTrip = isCompleted || isCancelled || isPostponed;
  const seats = seatCount(trip); // over all upcoming dates; null when there is no limit
  const isPaused = isClosedForBooking(trip); // switched off by us, as opposed to full
  const isEnded = !trip.booking_disabled && trip.is_active && bookingEnded(trip); // past its last booking day
  // Can't be booked now but may open again. The page then sells nothing: no discount,
  // dates or deadline, only the trip itself, its last price and a way to ask us.
  const isResting = !isPastTrip && (isPaused || seats?.left === 0);
  const isOpen = !isPastTrip && !isResting;

  // A date can have its own price: then the page tells the lowest one.
  const { from: price, varies } = priceRange(trip, (date) => (isOpen ? effectivePerPersonPrice(trip, date) : listPriceOn(trip, date)));

  // Early bird: the same rule the server charges by (lib/early-bird.ts). Below it is only put into words.
  const earlyBird = !isOpen ? null : (() => {
    const eb: any = trip.early_bird_conditions;
    const ebPrice = trip.early_bird_price;
    if (!ebPrice || price !== Number(ebPrice) || effectivePerPersonPrice(trip) >= Number(trip.discounted_price)) return null;
    const conditions = Array.isArray(eb.conditions) ? eb.conditions : [];

    const now = new Date();
    let status = '';
    let seatsLeft: number | null = null;
    let daysLeft: number | null = null;

    for (const c of conditions) {
      if (c.type === 'date_range' && c.value) {
        const [start, end] = String(c.value).split('|');
        if (start && end) {
          daysLeft = Math.ceil((new Date(end).getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
        }
      }
      if (c.type === 'first_bookings' && c.value) {
        seatsLeft = parseInt(c.value) - (trip.current_participants || 0);
      }
    }
    if (seatsLeft !== null && seatsLeft <= 3) {
      status = seatsLeft === 1 ? 'Last early bird seat' : `Only ${seatsLeft} early bird seats left`;
    } else if (daysLeft !== null && daysLeft <= 3) {
      status = daysLeft === 0 ? 'Last day' : daysLeft === 1 ? 'Ends tomorrow' : `Ends in ${daysLeft} days`;
    } else if (seatsLeft !== null) {
      status = `${seatsLeft} early bird seats left`;
    } else if (daysLeft !== null) {
      status = `Ends in ${daysLeft} days`;
    } else {
      status = 'For a limited time';
    }

    return { price: ebPrice, status };
  })();

  const title = tidyTitle(plain(trip.title)) || 'Group trip';
  const place = placeLine(trip.destination, trip.title);
  const photos = Array.from(new Set([trip.cover_image_url || trip.image_url, ...(trip.display_sections?.photos !== false && Array.isArray(trip.gallery_images) ? trip.gallery_images : [])].filter(Boolean))) as string[];

  const before = Number(earlyBird ? trip.discounted_price : trip.original_price) || 0;
  const off = isOpen && price > 0 && before > price ? Math.round((1 - price / before) * 100) : 0;
  // Early bird is paid in full; and a lock price that isn't below the price locks nothing.
  const lock = Number(trip.seat_lock_price) || 0;

  // Dates. A trip with one fixed date has nothing to choose.
  const dates = (isOpen ? upcomingDepartures(trip, todayInIndia()) : []).map((date) => {
    const left = trip.is_recurring ? seatsLeftOn(trip, date) : seats?.left ?? null;
    return { date, full: left === 0, few: left !== null && left > 0 && left < 5 };
  });
  const oneDate = dates.length === 1 && !dates[0].full ? dates[0] : null;
  const range = oneDate && !trip.is_recurring && trip.end_date && trip.end_date.slice(0, 10) > oneDate.date
    ? `${dayMonth(oneDate.date)} – ${dayMonth(trip.end_date)}` : oneDate ? longDate(oneDate.date) : '';
  const departs = !isOpen ? '' : !dates.length ? 'Dates coming soon' : oneDate ? range
    : (trip.is_recurring && scheduleLabel(trip)) || `From ${dayMonth((dates.find((d) => !d.full) || dates[0]).date)}`;

  const pickups = pickupPoints(trip.pickup_points);
  /** "a, b, c + 4 more" */
  const some = (all: string[]) => { const n = atFirst(all.length, 3); return all.slice(0, n).join(', ') + (all.length > n ? ` + ${all.length - n} more` : ''); };
  const openDates = dates.filter((d) => !d.full);
  const when = oneDate ? range : some(openDates.map((d) => dayMonth(d.date)));

  // Open, but without a price or a date there is nothing to book yet: offer to ask instead.
  const canBook = isOpen && price > 0 && dates.length > 0;
  const canLock = canBook && !earlyBird && lock > 0 && lock < price;

  const show = trip.display_sections || {};
  const days: ItineraryDay[] = show.itinerary !== false && Array.isArray(trip.day_wise_itinerary) ? trip.day_wise_itinerary : [];
  const about = blocks(trip.full_description || trip.description || trip.short_description);
  const longAbout = about.reduce((n, b) => n + (b.kind === 'list' ? b.items.join(' ').length + b.items.length * 30 : b.text.length + 40), 0) > 520;
  const highlights = show.highlights !== false ? listItems(trip.highlights) : [];
  const perks = show.perks !== false ? listItems(trip.free_perks) : [];
  const included = show.included !== false ? listItems(trip.included_features) : [];
  const excluded = show.included !== false ? listItems(trip.excluded_features) : [];

  const status = isCompleted ? 'Completed' : isCancelled ? 'Cancelled' : isPostponed ? 'Postponed' : isEnded ? 'Bookings closed' : isPaused ? 'Paused' : isResting ? 'Fully booked'
    : seats && seats.left < 5 ? 'Few seats left' : 'Bookings open';
  // Only what we know about this trip: a box without an answer is left out.
  const facts = [
    { Icon: CalendarBlank, label: 'Departs', value: departs, tone: 'bg-purple-100 text-purple-700' },
    { Icon: Clock, label: 'Duration', value: lengthInWords(trip.duration_text, trip.duration_days), tone: 'bg-blue-100 text-blue-700' },
    { Icon: Bus, label: 'Starts from', value: startCityLabel(trip.pickup_points, isOpen ? 24 : 40), tone: 'bg-amber-100 text-amber-700' },
    { Icon: CheckCircle, label: 'Status', value: canBook ? status : '', tone: seats && seats.left < 5 ? 'bg-orange-100 text-orange-700' : 'bg-green-100 text-green-700' },
  ].filter((f) => f.value);

  // Suggest trips people can book. Only when there is none, the closed ones.
  const openRails = nearby.map((g) => ({ ...g, trips: g.trips.filter(isBookable) })).filter((g) => g.trips.length);
  const rails = openRails.length ? openRails : nearby.slice(0, 1);

  const book = () => {
    const chosen = new URLSearchParams();
    // With only one of something there is nothing to choose: the form starts with it filled in.
    if (openDates.length === 1) chosen.set('date', openDates[0].date);
    if (pickups.length === 1) chosen.set('pickup', pickups[0].value);
    const form = `/trips/${params?.id || trip.slug || trip.id}/book${chosen.size ? `?${chosen}` : ''}`;
    router.push(user ? form : `/auth/signin?redirect=${encodeURIComponent(form)}`);
  };

  const share = async () => {
    const url = `${window.location.origin}/trips/${trip.slug || trip.id}`;
    const text = isOpen && price > 0 ? `${title}, ${varies ? 'from ' : ''}${rupees(price)} per person` : title;
    if (navigator.share) {
      try { await navigator.share({ title, text, url }); return; } catch (e: any) { if (e?.name === 'AbortError') return; }
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard blocked */ }
  };

  const whatsapp = isOpen ? tripQuestionLink(title) : askAboutTripLink(title);
  const overPhoto = 'pointer-events-auto inline-flex h-10 items-center gap-2 rounded-full bg-white/95 px-4 text-sm font-semibold text-gray-900 shadow-md transition-colors hover:bg-white';
  const askButton = 'flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0b7a4b] text-[15px] font-semibold text-white transition-colors hover:bg-[#096640]';
  const lineButton = 'mt-3 flex h-12 w-full items-center justify-center rounded-xl border border-gray-300 text-[15px] font-semibold text-gray-800 transition-colors hover:border-purple-400 hover:text-purple-700';

  return (
    <div className="bk-app min-h-screen touch-manipulation bg-gray-50/60 pb-8 pt-14 text-gray-900 sm:pt-16 md:pt-20 lg:pb-14">
      {/* One column on phones. On a PC the booking box stands beside everything else and follows the scroll. */}
      <div className="mx-auto grid max-w-[1200px] gap-3 px-4 pt-3 sm:gap-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_344px] lg:grid-rows-[auto_1fr] lg:px-8 lg:pt-6">
        <div className="min-w-0 lg:col-start-1">
          <Gallery photos={photos} title={title}>
            <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex items-center justify-between sm:inset-x-4 sm:top-4">
              <Link
                href="/trips"
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // new tab / window
                  const list = returnToList();
                  if (!list) return; // came here directly: open the plain list
                  e.preventDefault();
                  router.push(list, { scroll: false }); // the list scrolls itself back
                }}
                className={overPhoto}
              >
                <ArrowLeft size={16} weight="bold" aria-hidden />Back
              </Link>
              <button type="button" onClick={share} className={overPhoto}>
                {copied ? <Check size={16} weight="bold" className="text-green-700" aria-hidden /> : <ShareNetwork size={16} weight="bold" aria-hidden />}{copied ? 'Copied' : 'Share'}
              </button>
            </div>
          </Gallery>

          <header className="mt-4 sm:mt-6">
            {(!isOpen || off > 0 || (isOpen && trip.is_featured)) && (
              <div className="mb-2 flex flex-wrap gap-2">
                {isOpen && trip.is_featured && <Chip Icon={Star} className="bg-purple-100 text-purple-800">Must go</Chip>}
                {off > 0 && <Chip Icon={Tag} className="bg-green-100 text-green-800">{off}% OFF</Chip>}
                {!isOpen && <Chip className="bg-gray-200 text-gray-700">{status}</Chip>}
              </div>
            )}
            <h1 className="text-[22px] font-extrabold leading-tight tracking-tight [overflow-wrap:anywhere] [text-wrap:balance] sm:text-[26px] lg:text-[28px]">{title}</h1>
            {place && <p className="mt-1.5 flex items-center gap-1.5 text-sm text-gray-600"><MapPin size={17} weight="fill" className="shrink-0 text-purple-600" aria-hidden />{place}</p>}
          </header>

          <dl className="mt-3 grid auto-rows-fr grid-cols-2 gap-2 sm:mt-4 sm:gap-3">
            {facts.map(({ Icon, label, value, tone }) => (
              <div key={label} className={`${card} flex min-h-[56px] items-center gap-2 px-2.5 py-2 last:odd:col-span-2 sm:min-h-[72px] sm:gap-3 sm:px-4`}>
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full sm:h-10 sm:w-10 ${tone}`}><Icon size={20} weight="duotone" aria-hidden /></span>
                <div className="min-w-0">
                  <dt className="text-xs font-medium leading-4 text-gray-500">{label}</dt>
                  <dd className="text-[13px] font-bold leading-snug [overflow-wrap:anywhere] sm:text-[15px]">{value}</dd>
                </div>
              </div>
            ))}
          </dl>
        </div>

        <aside className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div className={`${card} p-4 sm:p-5 lg:sticky lg:top-24`}>
            {isOpen ? (
              <>
                {earlyBird && (
                  <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                    <p className="flex items-center gap-1.5 font-bold"><Bird size={20} weight="duotone" className="text-amber-700" aria-hidden />Early bird price</p>
                    <p className="mt-0.5">{earlyBird.status}. This price is paid in full when you book.</p>
                  </div>
                )}
                {price > 0 ? (
                  <>
                    <p className="text-sm text-gray-600">{varies && 'From '}<b className="text-[28px] font-extrabold leading-8 tracking-tight tabular-nums text-gray-900">{rupees(price)}</b> / person</p>
                    {off > 0 && (
                      <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm leading-5">
                        <s className="text-gray-500"><span className="sr-only">Usual price </span>{rupees(before)}</s>
                        <span className="rounded-md bg-green-700 px-1.5 text-xs font-bold leading-5 text-white">{off}% OFF</span>
                        <span className="font-semibold text-green-800">You save {rupees(before - price)}</span>
                      </p>
                    )}
                  </>
                ) : <p className="text-lg font-bold">Price coming soon</p>}

                <dl className="mt-4 space-y-3 border-t border-gray-100 pt-4">
                  <Info Icon={CalendarCheck} label={oneDate ? 'Date' : 'Next dates'}>
                    {when || 'Coming soon. Message us and we\'ll tell you first.'}
                    {oneDate?.few && <span className="block text-[13px] text-orange-700">Few seats left</span>}
                    {trip.booking_deadline_date && !trip.is_recurring && <span className="block text-[13px] font-normal text-gray-600">Book by {longDate(trip.booking_deadline_date)}</span>}
                  </Info>
                  {pickups.length > 0 && <Info Icon={MapPin} label={pickups.length === 1 ? 'Pickup point' : 'Pickup points'}>{some(pickups.map((p) => p.label))}</Info>}
                </dl>

                {canBook ? (
                  <button type="button" onClick={book} className="mt-4 hidden h-12 w-full items-center justify-center gap-2 rounded-2xl bg-purple-700 text-base font-bold text-white transition hover:bg-purple-800 active:scale-[0.98] lg:flex">
                    Book this trip<ArrowRight size={18} weight="bold" aria-hidden />
                  </button>
                ) : <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={`${askButton} mt-4 max-lg:hidden`}><WhatsappLogo size={20} weight="fill" aria-hidden />Ask on WhatsApp</a>}
                {canLock && (
                  <p className="mt-4 flex gap-2 rounded-xl bg-purple-50 p-3 text-[13px] leading-5 text-gray-700 lg:mt-3">
                    <LockSimple size={18} weight="duotone" className="mt-px shrink-0 text-purple-700" aria-hidden />
                    <span>Lock your seat with <b className="text-gray-900">{rupees(lock)}</b>. Pay {varies ? 'the rest' : rupees(price - lock)} {dueInWords(dueDays)}, or all at once.</span>
                  </p>
                )}

                {canBook && (
                  <div className="mt-4 border-t border-gray-100 pt-3 text-[13px] leading-5 text-gray-700">
                    <div className="flex flex-wrap justify-between gap-x-4 gap-y-1.5">
                      <span className="flex items-center gap-1.5"><ShieldCheck size={18} weight="duotone" className="text-green-700" aria-hidden />Secure payment</span>
                      <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="relative flex items-center gap-1.5 font-semibold after:absolute after:-inset-x-1 after:-inset-y-2.5 hover:text-green-800"><WhatsappLogo size={18} weight="duotone" className="text-green-700" aria-hidden />Ask on WhatsApp</a>
                    </div>
                    <p className="mt-2 text-xs leading-5 text-gray-500">Our <Link href="/terms" className="text-purple-700 underline underline-offset-2">Terms</Link> and <Link href="/refund-policy" className="text-purple-700 underline underline-offset-2">Refund policy</Link> apply.</p>
                  </div>
                )}
              </>
            ) : (
              <>
                {isPastTrip && (
                  <span className={`mb-3 flex h-12 w-12 items-center justify-center rounded-full ${isCancelled ? 'bg-red-100 text-red-700' : isPostponed ? 'bg-orange-100 text-orange-700' : 'bg-blue-100 text-blue-700'}`}>
                    {isCancelled ? <XCircle size={28} weight="duotone" aria-hidden /> : isPostponed ? <Clock size={28} weight="duotone" aria-hidden /> : <CheckCircle size={28} weight="duotone" aria-hidden />}
                  </span>
                )}
                <h2 className="text-lg font-bold tracking-tight">{isCompleted ? 'This trip is over' : isCancelled ? 'This trip was cancelled' : isPostponed ? 'This trip was postponed' : isEnded ? 'Bookings are closed' : isPaused ? 'Not running right now' : 'Fully booked'}</h2>
                <p className="mt-1 text-sm leading-relaxed text-gray-600">
                  {isCompleted ? 'You can still look through the plan.'
                    : isCancelled ? 'Booked on it? Message us about your refund.'
                      : isPostponed ? 'Bookings are closed for the old dates.'
                        : isEnded ? "The last day to book has passed. Message us and we'll tell you about the next one."
                          : `${isPaused ? 'Bookings are paused for this trip.' : 'All seats on this trip are taken.'} Message us and we'll tell you when you can book it.`}
                </p>
                {isCompleted && trip.completed_at && <Note tone="border-blue-200 bg-blue-50" label="Completed on">{longDate(trip.completed_at)}</Note>}
                {isPostponed && trip.postponed_to_date && <Note tone="border-orange-200 bg-orange-50" label="New date">{longDate(trip.postponed_to_date)}</Note>}
                {isCancelled && plain(trip.cancellation_reason) && <Note tone="border-red-200 bg-red-50" label="Reason">{plain(trip.cancellation_reason)}</Note>}
                {price > 0 && (
                  <div className="mt-4 border-t border-gray-100 pt-4 text-sm text-gray-600">
                    <p>{isPaused ? 'Last price' : 'Price'}</p>
                    <p><b className="text-2xl font-extrabold tracking-tight text-gray-900">{rupees(price)}</b> / person</p>
                    {isResting && isPaused && <p className="mt-0.5 text-[13px]">It can change when the trip opens again.</p>}
                  </div>
                )}
                <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={`${askButton} mt-4`}><WhatsappLogo size={20} weight="fill" aria-hidden />Ask on WhatsApp</a>
                <Link href="/trips?open=1" className={lineButton}>See trips you can book</Link>
              </>
            )}
          </div>
        </aside>

        {about.length + days.length + perks.length + highlights.length + included.length + excluded.length > 0 && (
          <div className={`${card} min-w-0 self-start p-4 sm:p-6 lg:col-start-1`}>
            {about.length > 0 && (
              <Section title="About this trip">
                <div className={`space-y-3 text-sm leading-relaxed text-gray-700 sm:text-[15px] ${longAbout && !more.about ? 'max-h-[128px] overflow-hidden sm:max-h-[168px] [mask-image:linear-gradient(#000_65%,transparent)]' : ''}`}>
                  {about.map((b, i) => b.kind === 'list' ? <ul key={i} className="space-y-1.5">{b.items.map((t, n) => <Point key={n}>{t}</Point>)}</ul>
                    : b.kind === 'heading' ? <h3 key={i} className="pt-1 font-bold text-gray-900">{b.text}</h3> : <p key={i}>{b.text}</p>)}
                </div>
                {longAbout && <More open={more.about} onClick={() => setMore({ ...more, about: !more.about })}>{more.about ? 'Show less' : 'Read more'}</More>}
              </Section>
            )}

            {days.length > 0 && (
              <Section title="Day-by-day plan" action={days.length > 1 && (
                <button type="button" onClick={() => setOpenDays(openDays.length === days.length ? [] : days.map((_, i) => i))} className={`${textButton} -my-2 shrink-0`}>
                  {openDays.length === days.length ? 'Close all' : 'Open all'}
                </button>
              )}>
                <ol className="space-y-2 sm:space-y-3">
                  {days.map((d, i) => (
                    <Day key={i} n={i + 1} day={d} last={i === days.length - 1} open={openDays.includes(i)}
                      onToggle={() => setOpenDays(openDays.includes(i) ? openDays.filter((o) => o !== i) : [...openDays, i])} />
                  ))}
                </ol>
              </Section>
            )}

            {perks.length > 0 && (
              <Section title="Free with this trip">
                <ul className="grid gap-3 rounded-xl bg-purple-700 p-4 text-sm font-medium text-white sm:grid-cols-2 sm:text-[15px]">
                  {perks.map((t, i) => <li key={i} className="flex gap-2"><Gift size={20} weight="duotone" className="shrink-0 text-yellow-300" aria-hidden /><span className="min-w-0 [overflow-wrap:anywhere]">{t}</span></li>)}
                </ul>
              </Section>
            )}

            {highlights.length > 0 && (
              <Section title="Trip highlights">
                {/* Phones: one panel. Larger screens: a tile each. */}
                <ul className="space-y-2.5 rounded-xl border border-gray-100 bg-gray-50 p-3 sm:grid sm:grid-cols-2 sm:gap-3 sm:space-y-0 sm:border-0 sm:bg-transparent sm:p-0">
                  {highlights.map((t, i) => {
                    const I = placeIcon(t);
                    return (
                      <li key={i} className={`flex gap-2.5 text-sm leading-5 text-gray-800 sm:min-h-[46px] sm:items-center sm:rounded-xl sm:border sm:border-gray-100 sm:bg-gray-50 sm:p-3 sm:last:odd:col-span-2 ${more.highlights ? '' : cut(i, highlights.length, 5, 8)}`}>
                        <I size={20} weight="duotone" className="shrink-0 text-purple-700" aria-hidden /><span className="min-w-0 [overflow-wrap:anywhere]">{t}</span>
                      </li>
                    );
                  })}
                </ul>
                {highlights.length > 6 && <div className={highlights.length > 9 ? '' : 'sm:hidden'}><More open={more.highlights} onClick={() => setMore({ ...more, highlights: !more.highlights })}>{more.highlights ? 'Show fewer' : 'Show all highlights'}</More></div>}
              </Section>
            )}

            {included.length + excluded.length > 0 && (
              <Section title="What's in and what's not" note={isResting && isPaused ? 'As it was on the last trip. It can change when it opens again.' : undefined}>
                <div className={`grid gap-3 ${included.length && excluded.length ? 'md:grid-cols-2' : ''}`}>
                  {included.length > 0 && (
                    <div className="rounded-xl border border-green-200 bg-green-50/50 p-3 sm:p-4">
                      <h3 className="mb-3 flex items-center gap-2 text-[15px] font-bold leading-5"><CheckCircle size={20} weight="fill" className="text-green-700" aria-hidden />Included</h3>
                      <ul className="space-y-2.5 sm:space-y-3">{included.map((t, i) => { const I = iconFor(t); return <li key={i} className={`flex gap-2 text-sm leading-5 text-gray-800 ${more.included ? '' : cut(i, included.length, 6, 99)}`}><I size={20} weight="duotone" className="shrink-0 text-green-700" aria-hidden /><span className="min-w-0 [overflow-wrap:anywhere]">{t}</span></li>; })}</ul>
                      {included.length > 7 && <div className="sm:hidden"><More open={more.included} onClick={() => setMore({ ...more, included: !more.included })}>{more.included ? 'Show fewer' : `${included.length - 6} more included`}</More></div>}
                    </div>
                  )}
                  {excluded.length > 0 && (
                    <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 sm:p-4">
                      <h3 className="mb-3 flex items-center gap-2 text-[15px] font-bold leading-5"><XCircle size={20} weight="fill" className="text-gray-500" aria-hidden />Not included</h3>
                      <ul className="space-y-2.5 sm:space-y-3">{excluded.map((t, i) => <li key={i} className={`flex gap-2 text-sm leading-5 text-gray-600 ${more.excluded ? '' : cut(i, excluded.length, 5, 99)}`}><X size={20} weight="bold" className="shrink-0 p-[3px] text-gray-400" aria-hidden /><span className="min-w-0 [overflow-wrap:anywhere]">{t}</span></li>)}</ul>
                      {excluded.length > 6 && <div className="sm:hidden"><More open={more.excluded} onClick={() => setMore({ ...more, excluded: !more.excluded })}>{more.excluded ? 'Show fewer' : `${excluded.length - 5} more not included`}</More></div>}
                    </div>
                  )}
                </div>
              </Section>
            )}
          </div>
        )}
      </div>

      {/* More trips in the same region, then nearby regions */}
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        {rails.map((g) => (
          <section key={g.title} className="mt-8 lg:mt-12" aria-labelledby={`nearby-${g.title}`}>
            <div className="mb-4 flex items-baseline justify-between gap-3">
              <h2 id={`nearby-${g.title}`} className="text-lg font-bold tracking-tight sm:text-xl">{g.title}</h2>
              <Link href="/trips" className="shrink-0 text-sm font-semibold text-purple-700 hover:text-purple-800">See all trips</Link>
            </div>
            {/* Swipe on phones and tablets, four in a row on a PC */}
            <ul className={`${cardStyles.rail} -mx-4 snap-x snap-mandatory scroll-px-4 overflow-x-auto px-4 pb-4 pt-1 [scrollbar-width:none] sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:mx-0 lg:overflow-visible lg:px-0 lg:py-0 [&::-webkit-scrollbar]:hidden`}>
              {g.trips.map((t) => <li key={t.id} className="snap-start lg:[&:nth-child(n+5)]:hidden"><TripCard trip={t} /></li>)}
            </ul>
          </section>
        ))}
      </div>

      {/* Phones: price and button always in reach */}
      {!isPastTrip && (
        <div data-trip-booking-bar className="bk-safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white shadow-[0_-4px_16px_rgba(27,16,54,0.07)] lg:hidden">
          <div className="flex items-center justify-between gap-3 px-4 py-2.5">
            <div className="min-w-0 flex-1 text-xs leading-4 text-gray-600">
              {price > 0 ? (
                <>
                  <p className="flex h-7 flex-wrap items-center gap-x-2 overflow-hidden">
                    <b className="whitespace-nowrap text-xl font-extrabold leading-7 tracking-tight text-gray-900">{varies && <span className="text-sm font-semibold text-gray-600">From </span>}{rupees(price)}</b>
                    {off > 0 && <s className="leading-7 text-gray-500"><span className="sr-only">Usual price </span>{rupees(before)}</s>}
                  </p>
                  <p className={canBook && (earlyBird || canLock) ? 'font-semibold text-green-800' : ''}>{!isOpen ? (isPaused ? 'Last price' : 'Fully booked') : !canBook ? 'Dates coming soon' : earlyBird ? 'Early bird price' : canLock ? `Lock seat for ${rupees(lock)}` : 'per person'}</p>
                </>
              ) : <p className="text-[15px] font-bold text-gray-900">{isOpen ? 'Price coming soon' : status}</p>}
            </div>
            {canBook ? (
              <button type="button" onClick={book} className="flex h-12 shrink-0 items-center gap-2 whitespace-nowrap rounded-2xl bg-purple-700 px-5 text-[15px] font-bold text-white transition-transform active:scale-95 active:bg-purple-800">
                Book now<ArrowRight size={16} weight="bold" aria-hidden />
              </button>
            ) : (
              <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="flex h-12 shrink-0 items-center gap-2 whitespace-nowrap rounded-2xl bg-[#0b7a4b] px-5 text-[15px] font-semibold text-white active:bg-[#096640]"><WhatsappLogo size={20} weight="fill" aria-hidden />Ask us</a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Chip({ Icon, className, children }: { Icon?: Icon; className: string; children: ReactNode }) {
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${className}`}>{Icon && <Icon size={13} weight="fill" aria-hidden />}{children}</span>;
}

/** A plain line in the booking box: nothing to choose here. */
function Info({ Icon, label, children }: { Icon: Icon; label: string; children: ReactNode }) {
  return (
    <div className="flex gap-2.5">
      <Icon size={20} weight="duotone" className="mt-0.5 shrink-0 text-purple-700" aria-hidden />
      <div className="min-w-0">
        <dt className="text-xs leading-4 text-gray-500">{label}</dt>
        <dd className="text-sm font-semibold leading-5 [overflow-wrap:anywhere]">{children}</dd>
      </div>
    </div>
  );
}

function More({ open, onClick, children }: { open?: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" aria-expanded={!!open} onClick={onClick} className={`${textButton} -mb-2 mt-1`}>{children}<CaretDown size={14} weight="bold" className={open ? 'rotate-180' : ''} aria-hidden /></button>;
}

function Note({ tone, label, children }: { tone: string; label: string; children: ReactNode }) {
  return <div className={`mt-4 rounded-xl border p-3 ${tone}`}><p className="text-xs text-gray-600">{label}</p><p className="text-sm font-semibold [overflow-wrap:anywhere]">{children}</p></div>;
}

/** A titled part of the big card, with the purple line beside its title. */
function Section({ title, note, action, children }: { title: string; note?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-5 border-t border-gray-100 pt-5 first:mt-0 first:border-0 first:pt-0 sm:mt-6 sm:pt-6">
      <div className={`flex items-center justify-between gap-3 ${note ? '' : 'mb-3 sm:mb-4'}`}>
        <h2 className="border-l-4 border-purple-600 pl-3 text-lg font-bold leading-6 tracking-tight sm:text-xl sm:leading-7">{title}</h2>
        {action}
      </div>
      {note && <p className="mb-3 mt-1 text-[13px] leading-5 text-gray-500 sm:mb-4">{note}</p>}
      {children}
    </section>
  );
}

function Point({ children }: { children: ReactNode }) {
  return <li className="relative pl-4 [overflow-wrap:anywhere] before:absolute before:left-0.5 before:top-[0.6em] before:h-1.5 before:w-1.5 before:rounded-full before:bg-purple-300">{children}</li>;
}

/** One day on the timeline. A day with nothing written under it doesn't pretend to open. */
function Day({ n, day, last, open, onToggle }: { n: number; day: ItineraryDay; last: boolean; open: boolean; onToggle: () => void }) {
  const { text, points, meals } = dayText(day.description, day.activities);
  const title = dayTitle(day.title);
  const empty = !text.length && !points.length && !meals;
  const isOpen = open && !empty;
  const head = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold text-purple-700">Day {n}</span>
        <span className="block text-[15px] font-semibold leading-snug [overflow-wrap:anywhere] sm:text-base">{title || (empty ? 'Details before the trip' : 'Plan for the day')}</span>
      </span>
      {!empty && <CaretDown size={18} weight="bold" className={`shrink-0 text-gray-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden />}
    </>
  );
  const row = 'flex min-h-[54px] w-full items-center gap-3 px-3 py-1.5 text-left sm:min-h-[64px] sm:px-4';
  return (
    <li className="relative pl-11 sm:pl-[52px]">
      {!last && <span className="absolute -bottom-5 left-4 top-4 sm:-bottom-6 w-px bg-purple-200 sm:left-5" aria-hidden />}
      <span className={`absolute left-0 top-[11px] flex h-8 w-8 transition-colors items-center justify-center rounded-full text-sm font-bold sm:top-[13px] sm:h-10 sm:w-10 ${isOpen ? 'bg-purple-700 text-white' : 'border-2 border-purple-200 bg-white text-purple-700'}`} aria-hidden>{n}</span>
      <div className={`rounded-xl border transition-colors ${isOpen ? 'border-purple-200 bg-purple-50/50' : 'border-gray-200 bg-white hover:border-purple-300'}`}>
        <h3>{empty ? <span className={row}>{head}</span> : <button type="button" aria-expanded={isOpen} aria-controls={`day-${n}`} onClick={onToggle} className={`no-min-touch ${row} rounded-xl`}>{head}</button>}</h3>
        {!empty && (
          // Slides open. Closed, it is `invisible`, so the keyboard and screen readers skip it too.
          <div id={`day-${n}`} className={`grid transition-[grid-template-rows,visibility] duration-200 ease-out motion-reduce:transition-none ${isOpen ? 'grid-rows-[1fr]' : 'invisible grid-rows-[0fr]'}`}>
            <div className="min-h-0 overflow-hidden">
              <div className="space-y-2.5 px-3 pb-3 text-sm leading-relaxed text-gray-700 sm:px-4 sm:pb-4 sm:text-[15px]">
                {text.map((t, i) => <p key={i} className="[overflow-wrap:anywhere]">{t}</p>)}
                {points.length > 0 && <ul className="space-y-1.5">{points.map((t, i) => <Point key={i}>{t}</Point>)}</ul>}
                {meals && <p className="flex items-center gap-2 font-medium text-gray-800"><ForkKnife size={18} weight="duotone" className="shrink-0 text-purple-700" aria-hidden />{meals}</p>}
              </div>
            </div>
          </div>
        )}
      </div>
    </li>
  );
}
