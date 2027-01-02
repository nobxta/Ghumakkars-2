'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useAdminLive } from '@/components/admin/live/AdminLiveProvider';
import { EventIcon } from '@/components/admin/live/events';
import { Card, Skeleton, timeAgo, inr } from './utils';

const SHOW = 5;
const labels = { signup: 'New account', booking: 'Booking created', cancelled: 'Booking cancelled', payment_received: 'Payment received', payment_rejected: 'Payment rejected', payment_out: 'Money sent', payment_pending: 'Payment submitted' };

/** Newest sign-ups, bookings, payments and cancellations — fed by the admin live provider. */
export default function LiveActivity({ className = '' }: { className?: string }) {
  const { events, loaded, lastSeen, openReview } = useAdminLive();
  const [, tick] = useState(0);
  const [filter, setFilter] = useState('all');
  const previous = useRef<Set<string> | null>(null);
  const [arrivals, setArrivals] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!loaded) return;
    const known = previous.current;
    previous.current = new Set(events.map(e => e.id));
    if (!known) return;
    const added = events.filter(e => !known.has(e.id));
    if (!added.length) return;
    setArrivals(new Set(added.map(e => e.id)));
    const timer = setTimeout(() => setArrivals(new Set()), 420);
    return () => clearTimeout(timer);
  }, [events, loaded]);
  const filtered = events.filter(e => filter === 'all' || (filter === 'payments' ? e.type.startsWith('payment_') : filter === e.type));
  const [more, setMore] = useState(false);
  // Collapse consecutive sign-ups from the same IST date in the preview only.
  const groups: { event: typeof events[number]; count: number; day: string }[] = [];
  for (const event of filtered) {
    const day = new Date(Date.parse(event.at) + 330 * 60000).toISOString().slice(0, 10);
    const last = groups[groups.length - 1];
    if (!more && event.type === 'signup' && last?.event.type === 'signup' && last.day === day) {
      last.count++;
    } else {
      groups.push({ event, day, count: 1 });
    }
  }
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 30_000); return () => clearInterval(t); }, []);

  return (
    <Card className={`flex flex-col overflow-hidden ${className}`}>
      <div className="flex min-h-[48px] items-center gap-2 border-b border-slate-100 px-4 py-2.5">
        <span className="relative flex h-2 w-2">

          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
        </span>
        <h2 className="text-sm font-semibold text-slate-900">Live activity</h2>
        <select aria-label="Filter live activity" value={filter} className="ml-auto max-w-[45%] rounded-lg border border-slate-200 bg-white p-1 text-xs text-slate-600" onChange={e => { setFilter(e.target.value); setMore(false); }}>
          <option value="all">All activity</option><option value="payments">Payments</option>
          <option value="booking">Bookings</option><option value="signup">Sign-ups</option><option value="cancelled">Cancellations</option>
        </select>
      </div>
      {!loaded ? (
        <div className="space-y-2 p-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-8" />)}</div>
      ) : filtered.length === 0 ? (
        <p className="px-4 py-8 text-center text-xs text-slate-500">No matching recent activity.</p>
      ) : (
        <ul className="min-h-0 flex-1 divide-y divide-slate-100">
          {groups.slice(0, more ? groups.length : SHOW).map(({event: e, count}) => {
            const isNew = new Date(e.at).getTime() > lastSeen;
            return (
              <li key={e.id} data-arrival={arrivals.has(e.id)} className="flex items-center gap-2.5 px-4 py-2.5">
                <EventIcon type={e.type} size="h-7 w-7" />
                <Link href={count > 1 ? '/admin/users' : e.href} className="min-w-0 flex-1 hover:text-violet-700">
                  <p className="truncate text-xs font-medium text-slate-800">{count > 1 ? count + ' new accounts' : labels[e.type]} {e.amount != null && inr(e.amount)}</p>
                  <p className="truncate text-[11px] text-slate-500">{e.type === 'signup' ? new Date(e.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', ...(count === 1 ? { hour: '2-digit', minute: '2-digit' } : {}) }) : e.meta}</p>
                </Link>
                {e.type === 'payment_pending' && e.approval ? (
                  <button onClick={() => openReview(e.approval)} className="h-7 shrink-0 rounded-lg bg-violet-50 px-2.5 text-[11px] font-semibold text-violet-700 transition hover:bg-violet-100 active:scale-95">Review</button>
                ) : (
                  <span className={`shrink-0 text-[10px] ${isNew ? 'font-semibold text-violet-600' : 'text-slate-400'}`}>{timeAgo(e.at).replace(' ago', '')}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {loaded && (more || filtered.length > SHOW || groups.length < filtered.length) && (
        <button
          aria-expanded={more}
          onClick={() => setMore((m) => !m)}
          className="flex h-11 w-full items-center justify-center border-t border-slate-100 text-xs font-semibold text-slate-500 transition hover:bg-slate-50 hover:text-slate-800"
        >
          {more ? 'Show less' : `View all (${filtered.length})`}
        </button>
      )}
    </Card>
  );
}
