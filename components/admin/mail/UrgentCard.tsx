'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Bus, CreditCard, X } from 'lucide-react';
import { useAdminLive } from '@/components/admin/live/AdminLiveProvider';
import { useSaved } from './ui';

interface Departure { key: string; tripId: string; title: string; date: string; daysAway: number; pax: number; due: number }

/**
 * Only for things that cannot wait: a payment to approve, or a trip with
 * travellers that leaves today or tomorrow. With neither, it draws nothing.
 */
export function UrgentCard() {
  const { events, openReview, dataVersion } = useAdminLive();
  const [departures, setDepartures] = useState<Departure[]>([]);
  const [hidden, setHidden] = useSaved<string[]>('gk_mail_urgent_hidden', []);

  useEffect(() => {
    let live = true;
    fetch('/api/admin/dashboard', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (live && d) setDepartures((d.departures || []).filter((x: Departure) => x.daysAway <= 1 && x.pax > 0)); })
      .catch(() => { /* the mailbox works without it */ });
    return () => { live = false; };
  }, [dataVersion]);

  const items = useMemo(() => [
    ...events.filter((e) => e.type === 'payment_pending' && e.approval).map((e) => ({
      id: e.id, icon: CreditCard, title: e.title, line: `${e.meta}. Waiting for your approval.`, href: e.href, review: () => openReview(e.approval),
    })),
    ...departures.map((d) => ({
      id: `dep-${d.key}`, icon: Bus, title: `${d.title} leaves ${d.daysAway <= 0 ? 'today' : 'tomorrow'}`,
      line: `${d.pax} traveller${d.pax > 1 ? 's' : ''}${d.due > 1 ? `, ₹${Math.round(d.due).toLocaleString('en-IN')} still to collect` : ', all paid'}.`,
      href: `/admin/trips/${d.tripId}`, review: undefined as undefined | (() => void),
    })),
  ].filter((i) => !hidden.includes(i.id)), [events, departures, hidden, openReview]);

  const first = items[0];
  if (!first) return null;
  const button = 'inline-flex h-8 items-center rounded-lg px-3 text-[12.5px] font-semibold transition-colors [@media(pointer:coarse)]:h-10';
  return (
    <section aria-label="Urgent" className="m-in mx-3 mb-1 mt-3 rounded-2xl bg-mail-warn-bg p-3">
      <div className="flex items-start gap-2.5">
        <first.icon className="mt-0.5 h-[18px] w-[18px] shrink-0 text-mail-warn" />
        <div className="min-w-0 flex-1">
          <h3 className="text-[13.5px] font-semibold leading-snug text-mail-ink">{first.title}</h3>
          <p className="mt-0.5 text-[12.5px] leading-snug text-mail-soft">{first.line}</p>
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {first.review && <button type="button" onClick={first.review} className={`${button} bg-mail-solid text-mail-solid-ink hover:opacity-90`}>Review payment</button>}
            <Link href={first.href} className={`${button} ${first.review ? 'text-mail-ink hover:bg-mail-card' : 'bg-mail-solid text-mail-solid-ink hover:opacity-90'}`}>{first.review ? 'View booking' : 'View trip'}</Link>
            {items.length > 1 && <span className="ml-auto text-xs text-mail-soft">{items.length - 1} more after this</span>}
          </div>
        </div>
        <button type="button" onClick={() => setHidden([...hidden.slice(-40), first.id])} aria-label="Hide this" data-tip="Hide this" className="-mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-mail-soft hover:bg-mail-card hover:text-mail-ink"><X className="h-4 w-4" /></button>
      </div>
    </section>
  );
}
