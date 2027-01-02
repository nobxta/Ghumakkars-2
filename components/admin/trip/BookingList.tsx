'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CalendarDays, ChevronDown, Download, MapPin, MessageCircle, Phone, Plus, Search, UserRound, UserRoundX, Users, Wallet, X } from 'lucide-react';
import { formatDeparture } from '@/lib/recurrence';
import {
  addonsOf, ageGender, bookedBy, dueOf, emailOf, isCancelled, isGoing, isOffline, isPartner, moment, money, nameOf, needsYou, paidHow, paidWith,
  people, peopleIn, phoneOf, photoOf, plural, rupees, shortDate, standing, tintOf, travellers, whatsapp, type Booking,
} from './booking';
import { Panel } from './Panel';
import { useEnds } from './useEnds';
import { useGlide } from './useGlide';
import s from './trip.module.css';

export type Tab = 'all' | 'due' | 'confirmed' | 'seat_locked' | 'waiting' | 'completed' | 'partner' | 'cancelled';
const TABS: [Tab, string, (b: Booking, trip: any) => boolean][] = [
  ['all', 'All', (b) => !isCancelled(b)],
  ['due', 'To pay', (b, trip) => dueOf(b, trip) > 0],
  ['confirmed', 'Confirmed', (b) => b.booking_status === 'confirmed' && !isPartner(b)],
  ['seat_locked', 'Seat locked', (b) => b.booking_status === 'seat_locked' && !isPartner(b)],
  ['waiting', 'Waiting', (b) => !isCancelled(b) && !isPartner(b) && (needsYou(b) || b.booking_status === 'pending')],
  ['completed', 'Travelled', (b) => b.booking_status === 'completed' && !isPartner(b)],
  ['partner', 'Partner', (b) => isPartner(b) && !isCancelled(b)],
  ['cancelled', 'Cancelled', isCancelled],
];

interface Props {
  trip: any;
  bookings: Booking[];
  /** Bookings of several dates: each date gets its own heading and count. */
  byDate: boolean;
  today: string;
  tab: Tab;
  onTab: (tab: Tab) => void;
  onMove: (b: Booking) => void;
  onDownload: () => void;
  onAdd?: () => void;
}

const waitingLast = (b: Booking) => (isCancelled(b) ? 3 : isPartner(b) ? 2 : isGoing(b) ? 0 : 1);

export function BookingList({ trip, bookings, byDate, today, tab, onTab, onMove, onDownload, onAdd }: Props) {
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<string>();
  const [sheet, setSheet] = useState<Booking>();

  const counts = TABS.map(([key, , of]) => ({ key, count: bookings.filter((b) => of(b, trip)).length }));
  const everyone = counts[0].count;
  // A tab that would show nothing, or the same people again, is left out.
  const tabs = TABS.filter(([key], i) => key === 'all' || key === tab || (counts[i].count > 0 && (key === 'cancelled' || key === 'due' || counts[i].count < everyone)));

  const { row: tabRow, ends, measure } = useEnds<HTMLDivElement>(tabs.length);
  useGlide(tabRow, tab);
  const searchBox = useRef<HTMLInputElement>(null);

  // Seat numbers: the first to book is number 1, counted again for every date.
  const { ordered, seats } = useMemo(() => {
    const date = (b: Booking) => (byDate ? b.departure_date || '' : '');
    // The next date first, then the ones after it, then the past from the newest.
    const rank = (d: string) => (!d ? '0' : d >= today ? `1${d}` : `2${String(99999999 - Number(d.replace(/-/g, '')))}`);
    const list = [...bookings].sort((a, b) => rank(date(a)).localeCompare(rank(date(b)))
      || waitingLast(a) - waitingLast(b) || String(a.created_at).localeCompare(String(b.created_at)));
    const numbers: Record<string, string> = {};
    const taken: Record<string, number> = {};
    list.forEach((b) => {
      if (!isGoing(b)) return;
      const from = (taken[date(b)] || 0) + 1;
      const to = from + peopleIn(b) - 1;
      taken[date(b)] = to;
      numbers[b.id] = from === to ? String(from) : `${from}–${to}`;
    });
    return { ordered: list, seats: numbers };
  }, [bookings, byDate, today]);

  const words = search.trim().toLowerCase();
  const digits = words.replace(/\D/g, '');
  const matches = (b: Booking) => !words
    || [nameOf(b), bookedBy(b), emailOf(b), b.pickup_point, b.id, ...travellers(b).map((p) => p.name)].some((v) => String(v || '').toLowerCase().includes(words))
    || (digits.length > 2 && [phoneOf(b), b.contact_phone, b.profiles?.phone].some((v) => String(v || '').replace(/\D/g, '').includes(digits)));
  const found = ordered.filter((b) => TABS.find((t) => t[0] === tab)![2](b, trip) && matches(b));

  const groups = byDate
    ? Array.from(new Set(found.map((b) => b.departure_date || ''))).map((date) => ({ date, list: found.filter((b) => (b.departure_date || '') === date) }))
    : [{ date: '', list: found }];

  /** The name, with the part that was searched for marked. */
  const marked = (name: string) => {
    const at = words ? name.toLowerCase().indexOf(words) : -1;
    return at < 0 ? name : <>{name.slice(0, at)}<mark className={s.hit}>{name.slice(at, at + words.length)}</mark>{name.slice(at + words.length)}</>;
  };

  const press = (b: Booking) => {
    // The same width at which trip.module.css turns the list into columns.
    if ((document.getElementById('trip-people')?.closest('section')?.clientWidth ?? 0) < 880) setSheet(b);
    else setOpen(open === b.id ? undefined : b.id);
  };

  const row = (b: Booking) => {
    const state = standing(b);
    const { paid } = money(b, trip);
    const due = dueOf(b, trip);
    const others = travellers(b).slice(1).map((p) => p.name);
    const phone = phoneOf(b);
    const isOpen = open === b.id;
    return (
      <li key={b.id} className={s.booking} data-open={isOpen} data-gone={isCancelled(b)}>
        <div className={s.row}>
          <Face photo={photoOf(b)} tint={tintOf(state)} />
          <div className={s.who}>
            <div className={s.nameLine}>
              <button type="button" className={`no-min-touch ${s.press}`} aria-expanded={isOpen} onClick={() => press(b)}>{marked(nameOf(b))}</button>
              {(state.tone !== 'calm' || !['Confirmed', 'Travelled'].includes(state.text)) && <span className={`${s.pill} ${s.phoneOnly}`} data-tint={tintOf(state)}>{state.text}</span>}
            </div>
            <p>
              <span className={s.phoneOnly}>{[plural(peopleIn(b), 'person', 'people'), b.pickup_point].filter(Boolean).join(', ')}</span>
              <span className={s.deskOnly}>{others.length ? <>with {marked(others.join(', '))}</> : plural(peopleIn(b), 'person', 'people')}</span>
            </p>
          </div>
          <div className={s.phone}>{phone ? <a href={`tel:${phone}`}>{phone}</a> : <span>No phone</span>}</div>
          <div className={s.pickup}>{b.pickup_point || 'No pickup'}</div>
          <div className={s.seat}>{seats[b.id] || '–'}</div>
          <div className={s.state}><span className={s.pill} data-tint={tintOf(state)}>{state.text}</span></div>
          <div className={s.money}>
            {due > 0 ? <><b data-tone="due">{rupees(due)}</b><span data-tone="due">to pay</span></>
              : paid > 0 ? <><b>{rupees(paid)}</b><span data-tone={isCancelled(b) ? undefined : 'good'}>{isCancelled(b) ? 'kept' : 'paid'}</span></>
              : <><b data-none>{rupees(0)}</b><span>{isCancelled(b) ? 'nothing kept' : 'not paid'}</span></>}
          </div>
          <ChevronDown className={s.chevron} aria-hidden />
        </div>
        {isOpen && <div className={s.more}><Details b={b} trip={trip} onMove={onMove} /></div>}
      </li>
    );
  };

  return (
    <section className={`${s.box} ${s.people}`} aria-labelledby="trip-people">
      <div className={s.peopleHead}>
        <h2 id="trip-people">Travellers</h2>
        {bookings.length > 0 && (
          <div className={s.tools}>
            <label className={s.search}>
              <Search aria-hidden />
              <input ref={searchBox} type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or phone" aria-label="Search travellers" enterKeyHint="search" />
              {search && <button type="button" className="no-min-touch" aria-label="Clear the search" onClick={() => { setSearch(''); searchBox.current?.focus(); }}><X aria-hidden /></button>}
            </label>
            <button type="button" className={`no-min-touch ${s.button} ${s.get}`} title="Download a list" onClick={onDownload}><Download aria-hidden /><span>Download</span></button>
          </div>
        )}
      </div>

      {bookings.length > 0 && tabs.length > 1 && (
        <div className={s.tabs}><div ref={tabRow} className={`${s.segment} ${s.fade}`} data-start={ends.start} data-end={ends.end} onScroll={measure} role="group" aria-label="Show">
          {tabs.map(([key, label]) => (
            <button key={key} type="button" className={`no-min-touch ${s.tab}`} aria-pressed={tab === key}
              onClick={(e) => { onTab(key); e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); }}>
              {label} <span>{counts.find((c) => c.key === key)!.count}</span>
            </button>
          ))}
        </div></div>
      )}

      <p role="status" className={words && found.length > 0 ? s.found : 'sr-only'}>{words && found.length > 0 ? `${plural(found.length, 'booking')} found` : ''}</p>
      {found.length > 0 && <div className={s.heads} aria-hidden><span>Name</span><span>Phone</span><span>Pickup</span><span>Seat</span><span>Status</span><span>Payment</span></div>}
      {found.length > 0 ? groups.map((group) => (
        <div key={`${tab} ${group.date}`} className={s.fresh}>
          {byDate && (
            <h3 className={s.day}>
              {group.date ? formatDeparture(group.date, { weekday: 'long', day: 'numeric', month: 'long', ...(group.date.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }) }) : 'No date chosen'}
              <span>{plural(people(group.list), 'person', 'people')}</span>
            </h3>
          )}
          <ul className={s.list}>{group.list.map(row)}</ul>
        </div>
      )) : (
        <div className={`${s.nothing} ${s.fresh}`}>
          <span className={s.mark} data-tint={words || tab !== 'all' ? 'grey' : 'violet'}>{words ? <Search aria-hidden /> : tab !== 'all' || bookings.length ? <UserRoundX aria-hidden /> : <Users aria-hidden />}</span>
          {words ? (
            <>
              <h3>Nobody matches “{search.trim()}”</h3>
              <button type="button" className={s.button} onClick={() => setSearch('')}><X aria-hidden />Clear the search</button>
            </>
          ) : tab !== 'all' ? (
            <>
              <h3>Nobody here now</h3>
              <button type="button" className={s.button} onClick={() => onTab('all')}>Show everyone</button>
            </>
          ) : (
            <>
              <h3>{bookings.length ? 'Every booking here was cancelled' : 'No bookings yet'}</h3>
              <p>{onAdd ? 'They appear here as soon as someone books. You can also add one you took by phone or in person.' : 'Nobody booked this one.'}</p>
              {onAdd && <button type="button" className={s.button} onClick={onAdd}><Plus aria-hidden />Add a booking</button>}
            </>
          )}
        </div>
      )}

      {sheet && (
        <Panel title={nameOf(sheet)} sub={[seats[sheet.id] && `Seat ${seats[sheet.id]}`, standing(sheet).text].filter(Boolean).join(', ')} onClose={() => setSheet(undefined)}>
          {(close) => <Details b={sheet} trip={trip} onMove={(b) => { close(); setTimeout(() => onMove(b), 200); }} />}
        </Panel>
      )}
    </section>
  );
}

/** The person's photo, or the usual blank user in the colour of their booking, as in the ring. */
function Face({ photo, tint }: { photo: string; tint: string }) {
  const [broken, setBroken] = useState(false);
  return (
    <span aria-hidden className={s.face} data-tint={tint}>
      {photo && !broken
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={photo} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
        : <UserRound fill="currentColor" strokeWidth={1} />}
    </span>
  );
}

/** Everything about one booking: opens under its row on a computer, in a sheet on a phone. */
function Details({ b, trip, onMove }: { b: Booking; trip: any; onMove: (b: Booking) => void }) {
  const list = travellers(b);
  const missing = peopleIn(b) - list.length;
  const { owed, paid, refunded, waived } = money(b, trip);
  const due = dueOf(b, trip);
  const phone = phoneOf(b);
  const chat = whatsapp(phone);
  const emergency = [b.emergency_contact_name, b.emergency_contact_phone].filter(Boolean);
  const extras = addonsOf(b);
  const by = bookedBy(b);
  const fact = (label: string, value: React.ReactNode) => value ? <div><dt>{label}</dt><dd>{value}</dd></div> : null;

  return (
    <div className={s.details}>
      <div className={s.acts}>
        {phone && <a className={s.button} href={`tel:${phone}`}><Phone aria-hidden data-tint="blue" />Call</a>}
        {chat && <a className={s.button} href={`https://wa.me/${chat}`} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden data-tint="green" />WhatsApp</a>}
        {trip.is_recurring && !isCancelled(b) && <button type="button" className={s.button} onClick={() => onMove(b)}><CalendarDays aria-hidden data-tint="violet" />Change date</button>}
        {b.user_id && <Link className={s.button} href={`/admin/users/${b.user_id}`}><UserRound aria-hidden data-tint="grey" />Customer</Link>}
        <Link className={`${s.button} ${s.main}`} href={`/admin/bookings/${b.id}`}>Open booking<ArrowRight aria-hidden /></Link>
      </div>
      <div className={s.cols}>
        <div>
          <h4><Users aria-hidden data-tint="violet" />{plural(peopleIn(b), 'traveller')}</h4>
          <ol className={s.names}>
            {list.map((p, i) => <li key={i}><b>{p.name}</b> <span>{ageGender(p)}</span></li>)}
          </ol>
          {missing > 0 && <p className={s.soft}>{plural(missing, 'name')} not given</p>}
        </div>
        <div>
          <h4><MapPin aria-hidden data-tint="blue" />Trip</h4>
          <dl>
            {fact('Date', b.departure_date ? shortDate(b.departure_date) : trip.is_recurring && 'Not chosen')}
            {fact('Pickup', b.pickup_point)}
            {fact('Emergency', emergency.length > 0 && <>{b.emergency_contact_name} {b.emergency_contact_phone && <a href={`tel:${b.emergency_contact_phone}`}>{b.emergency_contact_phone}</a>}</>)}
            {fact('Add-ons', extras.length > 0 && extras.map((a) => <span key={a.id} className={s.line}>{a.name}{a.selected_passenger_names?.length ? ` for ${a.selected_passenger_names.join(', ')}` : ''}, {rupees(Number(a.addon_total))}</span>))}
            {fact('Asked for', b.special_requests)}
            {fact('Your note', b.internal_notes)}
          </dl>
        </div>
        <div>
          <h4><Wallet aria-hidden data-tint="green" />Money</h4>
          <dl>
            {fact('Full price', rupees(owed))}
            {fact('Paid', <b data-tone={paid > 0 ? 'good' : undefined}>{rupees(paid)}</b>)}
            {fact('To pay', due > 0 && <b data-tone="due">{rupees(due)}</b>)}
            {fact('Refunded', refunded > 0 && rupees(refunded))}
            {fact('Let off', waived > 0 && rupees(waived))}
            {fact('Paid with', [paidWith(b), paidHow(b)].filter(Boolean).join(', '))}
            {fact('Coupon', b.coupon_code)}
            {fact('Booked', moment(b.created_at))}
            {fact('Booked by', b.b2b_account_id ? 'A B2B seller' : isOffline(b) ? 'You, offline' : by)}
            {fact('Reason', isCancelled(b) && b.rejection_reason)}
          </dl>
        </div>
      </div>
    </div>
  );
}
