'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { TripCards, TripsHeader } from '@/components/admin/BookingTripSkeletons';
import { TripCard, isOver, tripStatus, type AdminTrip, type BookedAhead, type TripStatus } from '@/components/admin/trips/TripCard';
import { TripDialog, type TripQuestion } from '@/components/admin/trips/TripDialog';
import { TripMenu } from '@/components/admin/trips/TripMenu';
import { TripSheet } from '@/components/admin/trips/TripSheet';
import { usePullToRefresh } from '@/components/admin/trips/usePullToRefresh';
import s from '@/components/admin/trips/trips.module.css';
import { SEAT_STATUSES } from '@/lib/booking-admin-sync';
import { toDateString } from '@/lib/recurrence';
import { createClient } from '@/lib/supabase/client';
import { TRIP_COLUMNS } from '@/lib/trip-columns';
import { todayInIndia } from '@/lib/trip-dates';

const GROUPS: [TripStatus, string][] = [
  ['ongoing', 'Ongoing'],
  ['active', 'Active'],
  ['scheduled', 'Scheduled'],
  ['draft', 'Drafts'],
  ['postponed', 'Postponed'],
  ['completed', 'Completed'],
  ['cancelled', 'Cancelled'],
];

/** Shows a message above everything, an open sheet included. */
function onTop(el: HTMLElement | null) {
  if (!el?.showPopover) return;
  el.setAttribute('popover', 'manual');
  el.showPopover();
}

type Filter = 'all' | 'off' | TripStatus;

/** On sale, except that an admin switched its bookings off. */
const switchedOff = (trip: AdminTrip) => !!trip.booking_disabled && ['active', 'ongoing'].includes(tripStatus(trip));

export default function AdminTripsPage() {
  const [trips, setTrips] = useState<AdminTrip[]>();
  const [failed, setFailed] = useState(false);
  const [ahead, setAhead] = useState<BookedAhead>();
  const [filter, setFilter] = useState<Filter>('all');
  const [menu, setMenu] = useState<{ id: string; button: HTMLElement; sheet: boolean }>();
  const [asking, setAsking] = useState<{ question: TripQuestion; trip: AdminTrip }>();
  const [toast, setToast] = useState<{ text: string }>();
  const supabase = useMemo(() => createClient(), []);

  const fetchTrips = useCallback(async () => {
    const { data, error } = await supabase.from('trips').select(TRIP_COLUMNS).order('created_at', { ascending: false });
    if (error) {
      console.error('Error fetching trips:', error);
      setFailed(true);
      return;
    }
    setFailed(false);
    setTrips((data || []) as unknown as AdminTrip[]);
  }, [supabase]);

  // Who is booked on dates still to come. Online payments nobody finished don't count.
  const fetchBooked = useCallback(async () => {
    const { data, error } = await supabase
      .from('bookings')
      .select('trip_id, number_of_participants, booking_status, payment_mode')
      .gte('departure_date', toDateString(todayInIndia()))
      .in('booking_status', [...SEAT_STATUSES, 'pending']);
    if (error) {
      console.error('Error counting bookings:', error);
      setAhead(null);
      return;
    }
    const people: Record<string, number> = {};
    (data || []).forEach((b: any) => {
      if (b.booking_status === 'pending' && b.payment_mode === 'razorpay') return;
      people[b.trip_id] = (people[b.trip_id] || 0) + (Number(b.number_of_participants) || 1);
    });
    setAhead(people);
  }, [supabase]);

  const loadedAt = useRef(0);
  const load = useCallback(async () => {
    loadedAt.current = Date.now();
    try { await fetch('/api/admin/trips/sync-status', { method: 'POST' }); } catch { /* the list still loads */ }
    await Promise.all([fetchTrips(), fetchBooked()]);
  }, [fetchTrips, fetchBooked]);

  useEffect(() => { load(); }, [load]);

  // Coming back to the app after a while: show what changed meanwhile.
  useEffect(() => {
    const back = () => { if (document.visibilityState === 'visible' && Date.now() - loadedAt.current > 60_000) load(); };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [load]);

  const page = useRef<HTMLDivElement>(null);
  const { body, ring, busy } = usePullToRefresh(load);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(undefined), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const closeMenu = useCallback(() => setMenu(undefined), []);
  const closeQuestion = useCallback(() => setAsking(undefined), []);

  /** Shows the change at once, and takes it back if the server refuses. */
  const change = async (trip: AdminTrip, path: string, next: Partial<AdminTrip>, message: string) => {
    const before = Object.fromEntries(Object.keys(next).map((key) => [key, (trip as any)[key]]));
    const apply = (values: object) => setTrips((all) => all?.map((t) => (t.id === trip.id ? { ...t, ...values } : t)));
    apply(next);
    try {
      const response = await fetch(`/api/admin/trips/${trip.id}/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      });
      if (!response.ok) throw new Error();
      setToast({ text: message });
    } catch {
      apply(before);
      setToast({ text: 'That was not saved. Please try again.' });
    }
  };

  const frame = (children: ReactNode) => (
    <div className={s.page} ref={page}>
      <div ref={ring} className={s.pull} data-busy={busy} aria-hidden />
      <div ref={body} className={s.body}>{children}</div>
      <div role="status">{toast && <p key={toast.text} ref={onTop} className={s.toast}>{toast.text}</p>}</div>
    </div>
  );

  if (!trips) {
    return frame(
      <>
        <TripsHeader loading={!failed} />
        {failed ? (
          <div className={s.blank} role="alert">
            <h2>Your trips did not load</h2>
            <p>Check your internet connection, then try again.</p>
            <button type="button" className="btn btn-secondary" onClick={() => { setFailed(false); load(); }}>Try again</button>
          </div>
        ) : <TripCards />}
      </>,
    );
  }

  const groups = GROUPS
    .map(([key, label]) => ({ key, label, trips: trips.filter((trip) => tripStatus(trip) === key) }))
    .filter((group) => group.trips.length > 0);
  const off = trips.filter(switchedOff);
  const tabs: { key: Filter; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: trips.length },
    // With one kind of trip, its tab would repeat "All".
    ...(groups.length > 1 ? groups : []).map((group) => ({ key: group.key as Filter, label: group.label, count: group.trips.length })),
    ...(off.length ? [{ key: 'off' as Filter, label: 'Bookings off', count: off.length }] : []),
  ];
  // The last trip of a kind may have just moved on.
  const active = tabs.some((tab) => tab.key === filter) ? filter : 'all';
  // "All" keeps what is still to come together, and what is over after it.
  const join = (over: boolean) => groups.filter((group) => isOver(group.key) === over).flatMap((group) => group.trips);
  const shown = (active === 'off' ? [{ label: 'Bookings off', trips: off }]
    : active === 'all' ? [{ label: 'Coming up', trips: join(false) }, { label: 'Finished', trips: join(true) }]
    : groups.filter((group) => group.key === active)).filter((group) => group.trips.length > 0);
  const menuTrip = menu && trips.find((trip) => trip.id === menu.id);

  const star = (trip: AdminTrip) => change(trip, 'featured', { is_featured: !trip.is_featured },
    trip.is_featured ? 'No longer shown first' : 'Shown first on the trips page');
  const bookings = (trip: AdminTrip) => change(trip, 'booking', { booking_disabled: !trip.booking_disabled },
    trip.booking_disabled ? 'Bookings are on' : 'Bookings are off');
  const visibility = (trip: AdminTrip, show: boolean) => change(trip, 'visibility', { show_on_user_side: show },
    show ? 'Shown on the website' : 'Hidden from the website');

  return frame(
    <>
      <TripsHeader>
        {tabs.length > 1 && (
          <div className={s.track} role="group" aria-label="Show trips">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={s.tab}
                aria-pressed={active === tab.key}
                onClick={(e) => { setFilter(tab.key); e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); }}
              >
                {tab.label}<span>{tab.count}</span>
              </button>
            ))}
          </div>
        )}
      </TripsHeader>

      {trips.length === 0 ? (
        <div className={s.blank}>
          <h2>No trips yet</h2>
          <p>Add your first trip with its photos, dates and price. It can stay a draft until you are ready.</p>
          <Link href="/admin/trips/create" className="btn btn-primary">Add a trip</Link>
        </div>
      ) : (
        <>
          {shown.map((group) => (
            <section key={`${active}-${group.label}`} className={s.group} aria-label={group.label}>
              {shown.length > 1 && <h2>{group.label}</h2>}
              <div className={s.grid}>
                {group.trips.map((trip, i) => (
                  <TripCard
                    key={trip.id}
                    trip={trip}
                    index={i}
                    ahead={ahead}
                    menuOpen={menu?.id === trip.id}
                    onStar={() => star(trip)}
                    onBookings={() => bookings(trip)}
                    onMenu={(button) => setMenu(menu?.id === trip.id ? undefined : { id: trip.id, button, sheet: page.current!.clientWidth < 560 })}
                  />
                ))}
              </div>
            </section>
          ))}
        </>
      )}

      {menu?.sheet && menuTrip && (
        <TripSheet
          key={menu.id}
          trip={menuTrip}
          onClose={closeMenu}
          onAsk={(question) => setAsking({ question, trip: menuTrip })}
          onStar={() => star(menuTrip)}
          onBookings={() => bookings(menuTrip)}
          onVisibility={(show) => visibility(menuTrip, show)}
        />
      )}
      {menu && !menu.sheet && menuTrip && (
        <TripMenu
          key={menu.id}
          trip={menuTrip}
          button={menu.button}
          onClose={closeMenu}
          onAsk={(question) => setAsking({ question, trip: menuTrip })}
          onVisibility={(show) => visibility(menuTrip, show)}
        />
      )}
      {asking && (
        <TripDialog
          question={asking.question}
          trip={asking.trip}
          onClose={closeQuestion}
          onDone={(text) => { setToast({ text }); fetchTrips(); fetchBooked(); }}
        />
      )}
    </>,
  );
}
