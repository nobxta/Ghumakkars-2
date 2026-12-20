'use client';

import Link from 'next/link';
import { CalendarDays, MapPin, ArrowRight, Users, Send, Loader2, Download } from 'lucide-react';
import { useState } from 'react';
import { Card, CardHeader, inrShort, inr, fmtDay } from './utils';

export interface Departure {
  key: string;
  tripId: string;
  date: string;
  daysAway: number;
  title: string;
  destination: string;
  cover: string | null;
  capacity: number;
  pax: number;
  bookings: number;
  collected: number;
  due: number;
  dueBookingIds: string[];
  pendingReview: number;
}

const countdownTone = (d: number) =>
  d <= 2 ? 'bg-rose-50 text-rose-700 ring-rose-200' : d <= 6 ? 'bg-amber-50 text-amber-700 ring-amber-200' : 'bg-slate-50 text-slate-600 ring-slate-200';

const fillTone = (pct: number) => (pct >= 100 ? 'bg-emerald-500' : pct >= 60 ? 'bg-violet-500' : pct >= 40 ? 'bg-amber-400' : 'bg-rose-400');

/** Next 14 days of departures — countdown, seats, money due, one-click chase. */
export default function DeparturesBoard({
  departures, reminded,
  onRemind,
}: {
  departures: Departure[]; reminded: Record<string, string>;
  onRemind: (bookingIds: string[], label: string) => Promise<string[]>;
}) {
  const [expanded, setExpanded] = useState(false);
  const [sending, setSending] = useState<string | null>(null);

  return (
    <Card className="overflow-hidden">
      <CardHeader
        icon={<CalendarDays className="h-4 w-4" />}
        title="Departures"
        right={
          <>
            <span className="hidden text-[11px] text-slate-400 sm:inline">Next 14 days</span>
            <Link href="/admin/trips" className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-violet-600 transition hover:bg-violet-50 hover:text-violet-700">
              All trips <ArrowRight className="h-3 w-3" />
            </Link>
          </>
        }
      />
      {departures.length === 0 ? (
        <div className="px-5 py-10 text-center">
          <CalendarDays className="mx-auto mb-2 h-8 w-8 text-slate-300" />
          <p className="text-sm font-medium text-slate-700">No departures in the next two weeks</p>
          <p className="mt-0.5 text-xs text-slate-500">Schedule a trip so customers have something to book.</p>
          <Link href="/admin/trips/create" className="mt-3 inline-flex items-center gap-1 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-700">
            Create trip
          </Link>
        </div>
      ) : (
        <><ul className="divide-y divide-slate-100">
          {(expanded ? departures : departures.slice(0, 5)).map((d) => {
            const eligible = d.dueBookingIds.filter(id => !reminded[id]);
            const pct = d.capacity > 0 ? Math.min(100, Math.round((d.pax / d.capacity) * 100)) : 0;
            return (
              <li key={d.key} className="group relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 px-4 sm:flex sm:gap-3 py-3 transition-colors hover:bg-slate-50/70 sm:py-2.5">
                {/* Countdown chip */}
                <div className={`flex w-14 shrink-0 flex-col items-center rounded-xl py-1.5 ring-1 ring-inset ${countdownTone(d.daysAway)}`}>
                  <span className="text-[13px] font-bold leading-tight">{d.daysAway <= 0 ? 'Today' : `${d.daysAway}d`}</span>
                  <span className="text-[10px] leading-tight opacity-80">{fmtDay(d.date)}</span>
                </div>

                {d.cover ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={d.cover} alt="" className="hidden h-9 w-9 shrink-0 rounded-lg border border-slate-100 object-cover sm:block" />
                ) : (
                  <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-50 sm:flex"><MapPin className="h-4 w-4 text-violet-300" /></div>
                )}

                <Link href={`/admin/trips/${d.tripId}`} title={d.title} className="min-w-0 flex-1 after:absolute after:inset-0">
                  <p className="truncate text-[13px] font-semibold text-slate-900 group-hover:text-violet-700">{d.title}</p>
                  <p className="truncate text-[11px] text-slate-500">
                    {!d.pax ? 'No seated travellers' : d.due > 1 ? 'Payment due' : 'Payments clear'}
                    {d.bookings > 0 && <> · {d.bookings} booking{d.bookings > 1 ? 's' : ''}</>}
                    {d.pendingReview > 0 && <span className="font-medium text-amber-600"> · {d.pendingReview} to review</span>}
                  </p>
                </Link>

                {/* Money */}
                <div className="col-start-2 row-start-2 flex gap-2 tabular-nums sm:block sm:w-20 sm:shrink-0 sm:text-right">
                  <p className="text-xs font-semibold text-emerald-700" title={`${inr(d.collected)} collected`}>{inrShort(d.collected)}</p>
                  <p className={`text-[11px] ${d.due > 0 ? 'font-medium text-orange-600' : 'text-slate-400'}`} title={d.due > 0 ? `${inr(d.due)} still due` : undefined}>
                    {d.due > 0 ? `${inrShort(d.due)} due` : 'nothing due'}
                  </p>
                </div>

                {/* Seats */}
                <div className="col-start-3 row-start-1 w-20 shrink-0 sm:w-24">
                  <div className="mb-1 flex items-center justify-between text-[11px] tabular-nums">
                    <span className="flex items-center gap-1 font-semibold text-slate-700"><Users className="h-3 w-3 text-slate-400" />{d.pax}{d.capacity > 0 ? `/${d.capacity}` : ' seated'}</span>
                    {d.capacity > 0 && <span className={pct >= 100 ? 'font-semibold text-emerald-600' : 'text-slate-400'}>{pct >= 100 ? 'Full' : `${pct}%`}</span>}
                  </div>
                  {d.capacity > 0 && <><div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className={`h-full rounded-full ${fillTone(pct)}`} style={{ width: `${pct}%` }} />
                  </div>
                  <p className="mt-1 text-[10px] text-slate-500">{d.pax > d.capacity ? 'Over capacity' : (d.capacity - d.pax) + ' seats left'}</p></>}
                </div>

                {/* Quick actions: passenger list + chase all balances on this departure */}
                <div className="relative z-[1] col-start-3 row-start-2 flex w-16 shrink-0 items-center justify-end gap-0.5">
                  {d.bookings > 0 && (
                    <a
                      href={`/api/admin/dashboard/passengers?tripId=${d.tripId}&date=${d.date}`}
                      download
                      title="Download passenger list (CSV)"
                      className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </a>
                  )}
                  {eligible.length === 0 && d.dueBookingIds.length > 0 && <span className="text-[10px] text-emerald-700">Sent</span>}
                  {eligible.length > 0 && (
                    <button
                      onClick={async () => {
                        setSending(d.key);
                        try { await onRemind(eligible, `${eligible.length} booking${eligible.length > 1 ? 's' : ''} on ${d.title}`); } catch { /* toast shown by page */ } finally { setSending(null); }
                      }}
                      disabled={sending !== null}
                      title={`WhatsApp a balance reminder to ${eligible.length} booking${eligible.length > 1 ? 's' : ''}`}
                      className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition hover:bg-emerald-50 hover:text-emerald-600 focus:opacity-100 group-hover:opacity-100 disabled:opacity-50 [@media(hover:none)]:opacity-100"
                    >
                      {sending === d.key ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        {departures.length > 5 && <button aria-expanded={expanded} className="w-full border-t border-slate-100 py-3 text-xs font-semibold text-violet-600" onClick={() => setExpanded(v => !v)}>
          {expanded ? 'Show less' : 'View all ' + departures.length + ' departures'}
        </button>}</>
      )}
    </Card>
  );
}
