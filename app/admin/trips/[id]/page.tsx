'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, CalendarDays, Clock, MoreHorizontal, Pencil, Plus } from 'lucide-react';
import DepartureCrew from '@/components/admin/DepartureCrew';
import OfflineBookingForm from '@/components/admin/OfflineBookingForm';
import { TripSkeleton } from '@/components/admin/trip/TripSkeleton';
import { BookingList, type Tab } from '@/components/admin/trip/BookingList';
import { DateStrip, type Departure } from '@/components/admin/trip/DateStrip';
import { Downloads } from '@/components/admin/trip/Downloads';
import { MoveDate } from '@/components/admin/trip/MoveDate';
import { Panel } from '@/components/admin/trip/Panel';
import { Toast, type Message } from '@/components/admin/trip/Toast';
import {
  dueOf, isCancelled, isGoing, isOffline, isPartner, money, needsYou, people, plural, rupees, shortDate, standing, tintOf, type Booking,
} from '@/components/admin/trip/booking';
import { isOver, placeLine, tripPhoto, tripStatus } from '@/components/admin/trips/TripCard';
import { TripDialog, type TripQuestion } from '@/components/admin/trips/TripDialog';
import { TripMenu } from '@/components/admin/trips/TripMenu';
import { TripSheet } from '@/components/admin/trips/TripSheet';
import { usePullToRefresh } from '@/components/admin/trips/usePullToRefresh';
import { partnerMoneyOf } from '@/lib/partner-money';
import { batchEndDate, scheduleLabel, toDateString, tripDepartures } from '@/lib/recurrence';
import { todayInIndia } from '@/lib/trip-dates';
import { listPriceOn, priceRange } from '@/lib/trip-price';
import { seatLimitOn } from '@/lib/trip-seats';
import s from '@/components/admin/trip/trip.module.css';

interface Part { tint: string; people: number; word: string }
interface Problem { title: string; text: string; signIn?: boolean; gone?: boolean }
const sum = (list: Booking[], of: (b: Booking) => number) => list.reduce((total, b) => total + of(b), 0);
const daysTo = (date: string, today: string) => Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000);
const STATUS: Record<string, string> = { ongoing: 'Running now', active: 'On sale', scheduled: 'Goes live later', draft: 'Draft', postponed: 'Postponed', completed: 'Completed', cancelled: 'Cancelled' };

export default function AdminTripPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [trip, setTrip] = useState<any>();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [problem, setProblem] = useState<Problem>();
  const [chosen, setChosen] = useState<string>();
  const [tab, setTab] = useState<Tab>('all');
  const [message, setMessage] = useState<Message>();
  const [panel, setPanel] = useState<'add' | 'download'>();
  const [moving, setMoving] = useState<Booking>();
  const [menu, setMenu] = useState<{ button: HTMLElement; sheet: boolean }>();
  const [asking, setAsking] = useState<TripQuestion>();
  const loadedAt = useRef(0);
  const loaded = useRef(false);

  const load = useCallback(async () => {
    loadedAt.current = Date.now();
    let found: Problem | undefined;
    try {
      const response = await fetch(`/api/admin/trips/${id}`, { cache: 'no-store' });
      const data = await response.json().catch(() => null);
      if (response.ok && data?.trip) {
        setTrip(data.trip);
        setBookings(data.bookings || []);
        loaded.current = true;
      } else if (response.status === 404) found = { title: 'This trip is not here any more', text: 'It may have been deleted.', gone: true };
      else if (response.status === 401 || response.status === 403) found = { title: 'You are signed out', text: 'Sign in again to see this trip.', signIn: true };
      else found = { title: 'This trip did not load', text: data?.error || `The server answered with error ${response.status}.` };
    } catch {
      found = { title: 'This trip did not load', text: 'Check your internet connection, then try again.' };
    }
    // What is on screen stays there when only a refresh fails.
    if (found && loaded.current && !found.gone) setMessage({ text: `Could not refresh, so this may be old. ${found.text}`, bad: true });
    else {
      setProblem(found);
      if (found) setMessage(undefined);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const back = () => { if (document.visibilityState === 'visible' && Date.now() - loadedAt.current > 60_000) load(); };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [load]);
  const { body, ring, busy } = usePullToRefresh(load);

  const closeToast = useCallback(() => setMessage(undefined), []);
  const closePanel = useCallback(() => setPanel(undefined), []);
  const closeMenu = useCallback(() => setMenu(undefined), []);
  const closeQuestion = useCallback(() => setAsking(undefined), []);
  const closeMove = useCallback(() => setMoving(undefined), []);
  const saved = useCallback((text: string) => { setMessage({ text }); load(); }, [load]);
  const say = useCallback((text: string) => setMessage({ text }), []);

  const today = toDateString(todayInIndia());
  const dates = useMemo<Departure[]>(() => {
    if (!trip?.is_recurring) return [];
    // Dates on sale, and every date somebody booked, past ones too.
    const count: Record<string, { people: number; partner: number; bookings: number }> = Object.fromEntries(tripDepartures(trip).map((d) => [d, { people: 0, partner: 0, bookings: 0 }]));
    bookings.forEach((b) => {
      if (!b.departure_date || isCancelled(b)) return;
      const on = (count[b.departure_date] ||= { people: 0, partner: 0, bookings: 0 });
      // A payment nobody finished is not a booking yet.
      if (isGoing(b) || isPartner(b) || isOffline(b) || needsYou(b)) on.bookings += 1;
      if (isGoing(b)) on.people += people([b]);
      if (isPartner(b)) on.partner += people([b]);
    });
    return Object.entries(count).map(([date, n]) => ({ date, ...n, past: date < today, over: batchEndDate(date, trip.duration_days) < today })).sort((a, b) => a.date.localeCompare(b.date));
  }, [trip, bookings, today]);

  const frame = (children: ReactNode) => (
    <div className={s.page}>
      <div ref={ring} className={s.pull} data-busy={busy} aria-hidden />
      <div ref={body}>{children}</div>
      <Toast message={message} onClose={closeToast} />
    </div>
  );

  if (problem) return frame(
    <div className={`${s.box} ${s.failed}`} role="alert">
      <h1>{problem.title}</h1>
      <p>{problem.text}</p>
      <div className={s.acts}>
        {problem.signIn ? <Link className={`${s.button} ${s.main}`} href={`/auth/signin?redirect=/admin/trips/${id}`}>Sign in</Link>
          : !problem.gone && <button type="button" className={`${s.button} ${s.main}`} onClick={() => { setProblem(undefined); load(); }}>Try again</button>}
        <Link className={s.button} href="/admin/trips">All trips</Link>
      </div>
    </div>,
  );
  if (!trip) return frame(<TripSkeleton />);

  /* ── What is on screen ── */
  const many = !!trip.is_recurring;
  const undated = many ? bookings.filter((b) => !b.departure_date && !isCancelled(b)) : [];
  // The next date with bookings opens first. A refresh, or coming back, keeps the one that was open.
  const linked = typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('date') || '';
  const known = (d?: string) => !!d && (d === 'all' || (d === 'none' && undated.length > 0) || dates.some((x) => x.date === d));
  const view = !many ? 'all' : [chosen, linked, (dates.find((d) => !d.past && d.bookings > 0) || dates.find((d) => !d.past))?.date].find(known) || 'all';
  const date: string = many ? (/^\d/.test(view) ? view : '') : String(trip.postponed_to_date || trip.start_date || '').slice(0, 10);
  const here = !many || view === 'all' ? bookings : view === 'none' ? undated : bookings.filter((b) => b.departure_date === view);
  const choose = (next: string) => {
    setChosen(next);
    setTab('all');
    window.history.replaceState(window.history.state, '', next === 'all' ? '?date=all' : `?date=${next}`);
  };

  const going = here.filter(isGoing);
  const count = people(going);
  const ours = here.filter((b) => !isCancelled(b) && !isPartner(b));
  const received = sum(ours, (b) => money(b, trip).paid);
  const due = sum(ours, (b) => dueOf(b, trip));
  const kept = sum(here.filter((b) => isCancelled(b) && !isPartner(b)), (b) => money(b, trip).paid);
  const partners = here.filter((b) => isPartner(b) && !isCancelled(b));
  const margin = sum(here.filter((b) => isPartner(b) && b.booking_status !== 'rejected'), (b) => partnerMoneyOf(b, trip).margin);
  const waiting = here.filter(needsYou);

  const status = tripStatus(trip);
  const over = isOver(status);
  const end = date && (many || !trip.end_date || trip.postponed_to_date ? batchEndDate(date, trip.duration_days) : String(trip.end_date).slice(0, 10));
  const limit = many && !date ? 0 : seatLimitOn(trip, date);
  const closedDate = many && !!date && !!trip.date_settings?.[date]?.off;

  const called = status === 'cancelled';
  const ended = !!end && end < today;

  /* ── When it leaves, then the figures ── */
  const headline = (() => {
    if (called) return 'This trip is cancelled';
    if (view === 'none') return 'No date chosen';
    if (!date) return many ? 'All dates' : 'No date yet';
    if (ended) return `Came back on ${shortDate(end as string)}`;
    const days = daysTo(date, today);
    return days < 0 ? 'Travelling now' : days === 0 ? 'Leaves today' : days === 1 ? 'Leaves tomorrow' : `Leaves in ${days} days`;
  })();
  const label = view === 'none' ? 'These people still need a date' : !date ? (many ? 'Every departure together' : 'Add one in Edit trip') : `${shortDate(date)}${end && end !== date ? ` to ${shortDate(end)}` : ''}`;

  const overall = many && !date && view !== 'none';
  const before = overall ? people(going.filter((b) => b.departure_date && b.departure_date < today)) : 0;
  // The bar: everyone who travels on this date, by where their booking stands.
  const riders = view === 'none' ? undated : overall ? going.filter((b) => b.departure_date >= today) : going;
  const seats = limit > 0 && !called && !ended ? limit : 0;
  const share = (tint: string) => people(riders.filter((b) => tintOf(standing(b)) === tint));
  // A date where everyone went with a partner is not an empty date.
  const allPartner = !overall && riders.length === 0 && partners.length > 0;
  const parts: Part[] = allPartner ? [{ tint: 'blue', people: people(partners), word: 'with a partner' }] : [
    { tint: 'green', people: share('green'), word: ended && !share('violet') ? 'travelled' : 'confirmed' },
    { tint: 'violet', people: share('violet'), word: 'seat locked' },
    { tint: 'amber', people: share('amber'), word: 'to check' },
    { tint: 'grey', people: share('grey'), word: 'not paid' },
  ].filter((p) => p.people > 0);
  const all = people(allPartner ? partners : riders);
  const owing = ours.filter((b) => dueOf(b, trip) > 0).length;
  const notes = [
    before > 0 && `${plural(before, 'person', 'people')} travelled before`,
    closedDate && 'This date is not on sale',
    allPartner ? margin > 0 && `${rupees(margin)} earned from the partner` : partners.length > 0 && `${people(partners)} more with a partner${margin > 0 ? `, ${rupees(margin)} earned` : ''}`,
    kept > 0 && `${rupees(kept)} kept from cancelled bookings`,
  ].filter(Boolean) as string[];

  const change = async (path: string, next: Record<string, unknown>, done: string) => {
    const before = Object.fromEntries(Object.keys(next).map((key) => [key, trip[key]]));
    setTrip((t: any) => ({ ...t, ...next }));
    try {
      const response = await fetch(`/api/admin/trips/${id}/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(next) });
      if (!response.ok) throw new Error();
      setMessage({ text: done });
    } catch {
      setTrip((t: any) => ({ ...t, ...before }));
      setMessage({ text: 'That was not saved. Check your internet and try again.', bad: true });
    }
  };
  const setOnSale = () => change('booking', { booking_disabled: !trip.booking_disabled }, trip.booking_disabled ? 'Bookings are on' : 'Bookings are off');
  const setShown = (show: boolean) => change('visibility', { show_on_user_side: show }, show ? 'Shown on the website' : 'Hidden from the website');

  const photo = tripPhoto(trip, 240);
  const { from, varies } = priceRange(trip);
  const canAdd = !over && (!many || tripDepartures(trip).length > 0);

  return frame(
    <>
      <header className={s.top}>
        <Link href="/admin/trips" className={s.back}><ArrowLeft aria-hidden />All trips</Link>
        <div className={s.trip}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {photo && <img className={s.photo} src={photo} alt="" />}
          <div className={s.title}>
            <div className={s.nameOf}>
              <h1>{trip.title?.trim() || 'Untitled trip'}</h1>
              {trip.booking_disabled && !over ? <span className={s.pill} data-tint="amber">Bookings off</span>
                : <span className={s.pill} data-tint={called ? 'rose' : ['active', 'ongoing'].includes(status) ? 'green' : 'grey'}>{STATUS[status]}</span>}
            </div>
            <p>{[placeLine(trip), many && scheduleLabel(trip), from > 0 && `${varies ? 'from ' : ''}${rupees(from)}`].filter(Boolean).join(', ')}</p>
            {status === 'cancelled' && trip.cancellation_reason && <p>{trip.cancellation_reason}</p>}
          </div>
        </div>
        <div className={s.acts1}>
          {!over && (
            <label className={s.sell}>
              <span>{trip.booking_disabled ? 'Bookings off' : 'Bookings on'}</span>
              <button type="button" role="switch" className="switch" aria-checked={!trip.booking_disabled} aria-label="Take bookings" onClick={setOnSale}><span /></button>
            </label>
          )}
          <Link href={`/admin/trips/edit/${id}`} className={`${s.button} ${s.edit}`}><Pencil aria-hidden />Edit trip</Link>
          <button type="button" className={`no-min-touch ${s.button} ${s.square}`} aria-label="More for this trip" aria-haspopup="menu" aria-expanded={!!menu}
            onClick={(e) => setMenu(menu ? undefined : { button: e.currentTarget, sheet: window.innerWidth < 768 })}><MoreHorizontal /></button>
          {canAdd && <button type="button" className={`no-min-touch ${s.button} ${s.main} ${s.add}`} aria-label="Add booking" onClick={() => setPanel('add')}><Plus aria-hidden /><span>Add<i> booking</i></span></button>}
        </div>
      </header>

      {many && (dates.length > 0 || undated.length > 0) && (
        <DateStrip dates={dates} selected={view} total={people(bookings.filter(isGoing))} undated={people(undated)} onSelect={choose} />
      )}

      <section className={`${s.box} ${s.sum}`} aria-label="At a glance">
        <div className={s.lead}>
          <span className={s.mark} data-tint={called ? 'rose' : 'violet'}><CalendarDays aria-hidden /></span>
          <div key={view} className={s.fresh}>
            <h2>{headline}</h2>
            <p>{label}</p>
          </div>
          {date && !called && <p className={s.price}><b>{rupees(listPriceOn(trip, many ? date : undefined))}</b>per person</p>}
        </div>

        <dl key={`${view} figures`} className={`${s.figures} ${s.fresh}`}>
          <div>
            <dt>{allPartner ? 'With a partner' : 'Travellers'}</dt>
            <dd>{called ? 0 : all}{!called && seats > 0 && !allPartner && <small> of {seats}</small>}</dd>
            <dd>{called ? 'everyone is cancelled' : seats > 0 && !allPartner ? (count < seats ? `${plural(seats - count, 'seat')} left` : 'full') : plural(allPartner ? partners.length : riders.length, 'booking')}</dd>
          </div>
          {(!allPartner || received > 0) && (
            <div>
              <dt>Received</dt>
              <dd data-tone={received > 0 ? 'good' : undefined}>{rupees(received)}</dd>
              <dd>{!received && !due ? 'nothing yet' : called ? 'before it was cancelled' : due ? `of ${rupees(received + due)}` : 'all paid'}</dd>
            </div>
          )}
          {!called && (!allPartner || due > 0) && (
            <div>
              <dt>To collect</dt>
              <dd data-tone={due > 0 ? 'due' : undefined}>{rupees(due)}</dd>
              <dd>{due > 0 ? `from ${plural(owing, 'booking')}` : received > 0 ? 'nothing left' : 'nothing yet'}</dd>
            </div>
          )}
        </dl>

        {!called && parts.length > 0 && (
          <div className={date ? undefined : s.whole}>
            <div key={view} className={s.split} aria-hidden>
              {parts.map((part) => <i key={part.tint} data-tint={part.tint} style={{ flexGrow: part.people }} />)}
              {seats > all && !allPartner && <i style={{ flexGrow: seats - all }} />}
            </div>
            <ul className={s.key}>{parts.map((part) => <li key={part.tint} data-tint={part.tint}><span><b>{part.people}</b> {part.word}</span></li>)}</ul>
          </div>
        )}

        {date && !called && <DepartureCrew tripId={id} date={date} onDone={say} />}

        {waiting.length > 0 && (
          <div className={s.waiting} data-tint="amber">
            <Clock aria-hidden />
            <p>{waiting.length === 1 ? '1 booking is' : `${waiting.length} bookings are`} waiting for you to check</p>
            <button type="button" className={`no-min-touch ${s.button}`} onClick={() => { setTab('waiting'); document.getElementById('trip-people')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>Show</button>
          </div>
        )}
        {notes.length > 0 && <ul className={s.notes}>{notes.map((note) => <li key={note}>{note}</li>)}</ul>}
      </section>

      <BookingList
        key={view}
        trip={trip}
        bookings={here}
        byDate={many && view === 'all'}
        today={today}
        tab={tab}
        onTab={setTab}
        onMove={setMoving}
        onDownload={() => setPanel('download')}
        onAdd={canAdd ? () => setPanel('add') : undefined}
      />

      {panel === 'add' && (
        <Panel wide title="Add a booking" sub="For someone who booked by phone or in person." onClose={closePanel}>
          {(close) => (
            <OfflineBookingForm
              initialTrip={trip}
              initialDate={date}
              lockTrip
              onCreated={(booked) => {
                close();
                if (many && booked?.date) choose(booked.date);
                saved(booked ? `${booked.name} is added${booked.people > 1 ? `, ${booked.people} people` : ''}` : 'Booking added');
              }}
            />
          )}
        </Panel>
      )}
      {panel === 'download' && <Downloads source={{ trip, bookings: here, date: many ? view : '' }} about={`${date ? label : headline}, ${plural(here.length, 'booking')}`} onClose={closePanel} onDone={say} />}
      {moving && <MoveDate b={moving} trip={trip} dates={dates} onClose={closeMove} onDone={saved} />}
      {menu?.sheet && (
        <TripSheet trip={trip} onClose={closeMenu} onAsk={setAsking} onBookings={setOnSale} onVisibility={setShown}
          onStar={() => change('featured', { is_featured: !trip.is_featured }, trip.is_featured ? 'No longer shown first' : 'Shown first on the trips page')} />
      )}
      {menu && !menu.sheet && <TripMenu trip={trip} button={menu.button} onClose={closeMenu} onAsk={setAsking} onVisibility={setShown} />}
      {asking && (
        <TripDialog question={asking} trip={trip} onClose={closeQuestion}
          onDone={(text) => { if (asking === 'delete') router.push('/admin/trips'); else saved(text); }} />
      )}
    </>,
  );
}
