'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Bug, Code2, IndianRupee, Mountain, Settings, Store, Ticket } from 'lucide-react';
import { useDesk } from './Shell';
import { send, type B2BLog } from './types';
import s from './desk.module.css';

const ICON = { booking: Ticket, payment: IndianRupee, seller: Store, trip: Mountain, api: Code2, setting: Settings, error: Bug };
const IST = { timeZone: 'Asia/Kolkata' } as const;
const dayKey = (iso: string | Date) => new Date(iso).toLocaleDateString('en-CA', IST);
const dayName = (iso: string) => {
  const key = dayKey(iso);
  if (key === dayKey(new Date())) return 'Today';
  if (key === dayKey(new Date(Date.now() - 864e5))) return 'Yesterday';
  return new Date(iso).toLocaleDateString('en-IN', { ...IST, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
};
const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { ...IST, hour: 'numeric', minute: '2-digit' });

/** Lines of the log, by day. `short`: inside the page of one booking or seller. `watch`: loads again when it changes. */
export default function LogList({ query, watch = '', short }: { query: string; watch?: string; short?: boolean }) {
  const { data } = useDesk();
  const [rows, setRows] = useState<B2BLog[] | null>(null);
  const [more, setMore] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [all, setAll] = useState(!short);
  const newest = useRef(0);

  const load = useCallback(async (before?: number) => {
    const mine = ++newest.current;
    setBusy(true);
    try {
      const page = await send('GET', `/api/admin/b2b/logs?${query}${before ? `&before=${before}` : ''}`);
      if (mine !== newest.current) return;
      setRows((old) => (before && old ? [...old, ...page.rows] : page.rows));
      setMore(page.more);
      setError('');
    } catch (e: any) {
      if (mine === newest.current) setError(e.message);
    }
    if (mine === newest.current) setBusy(false);
  }, [query]);
  useEffect(() => { load(); }, [load, watch]);

  if (error && !rows) return <p role="alert" className={s.problem}>{error} <button type="button" className={s.plain} onClick={() => load()}>Try again</button></p>;
  if (!rows) return <div className={s.ghost} aria-busy="true" aria-label="Loading"><i /><i /></div>;
  if (!rows.length) return <p className={short ? undefined : s.none}>{query.includes('problems') ? 'No problems. Failed calls, logins and messages would show here.' : 'Nothing here yet.'}</p>;

  const list = all ? rows : rows.slice(0, 6);
  const company = (id: string | null) => data.sellers.find((x) => x.id === id)?.company;
  return (
    <div className={s.log} data-busy={busy || undefined}>
      {list.map((row, i) => {
        const Icon = ICON[row.kind];
        const who = [row.actor === 'admin' ? 'You' : row.actor === 'api' ? 'API' : null, company(row.account_id)].filter(Boolean).join(', ');
        return (
          <div key={row.id}>
            {(i === 0 || dayKey(list[i - 1].created_at) !== dayKey(row.created_at)) && <h3>{dayName(row.created_at)}</h3>}
            <div className={s.entry} data-failed={row.failed || undefined}>
              <Icon aria-hidden />
              <div>
                <p>{row.failed && <span className="sr-only">Problem: </span>}{row.message}</p>
                {!(short && row.actor === 'seller') && who && <small>{who}</small>}
              </div>
              <span>
                <time dateTime={row.created_at}>{clock(row.created_at)}</time>
                {row.booking_id && !query.startsWith('booking') && <Link href={`/admin/b2b/bookings/${row.booking_id}`}>Open booking</Link>}
                {row.kind === 'error' && !row.booking_id && <Link href="/admin/error-logs">Error Logs</Link>}
              </span>
            </div>
          </div>
        );
      })}
      {error && <p role="alert" className={s.problem}>{error}</p>}
      {!all && rows.length > 6 ? <button type="button" onClick={() => setAll(true)} className="btn btn-secondary mt-4">Show more</button>
        : all && more && <button type="button" disabled={busy} onClick={() => load(more)} className="btn btn-secondary mt-4">{busy ? 'Loading…' : 'Show older'}</button>}
    </div>
  );
}
