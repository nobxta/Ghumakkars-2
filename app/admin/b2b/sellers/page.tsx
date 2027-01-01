'use client';

import Link from 'next/link';
import { ChevronRight, Plus } from 'lucide-react';
import { Mark, many, useAct } from '@/components/admin/b2b/parts';
import { Head, useDesk } from '@/components/admin/b2b/Shell';
import { send } from '@/components/admin/b2b/types';
import s from '@/components/admin/b2b/desk.module.css';
import { day, rupees } from '@/lib/b2b/money';

export default function B2BSellers() {
  const { data, makeLink } = useDesk();
  const { busy, error, act } = useAct();
  return (
    <>
      <Head title="Sellers"><button type="button" onClick={() => makeLink({ kind: 'invite' })} className="btn btn-primary"><Plus aria-hidden />Invite a seller</button></Head>
      {!data.sellers.length ? (
        <div className={`${s.card} ${s.empty}`}><h2>No sellers yet</h2><p>Make an invite link and send it to an agent. They fill in their details and can log in.</p></div>
      ) : (
        <div className={s.card}>
          <ul className={`${s.rows} ${s.sellers}`}>
            {data.sellers.map((x) => (
              <li key={x.id} className={x.status === 'paused' ? s.gone : undefined}>
                <Mark seller={x} />
                <Link href={`/admin/b2b/sellers/${x.id}`} className={s.name}>{x.company}</Link>
                <span className={s.what}>{x.first_name} {x.last_name}<small>{x.phone}</small></span>
                <span className={s.who}>{many(x.bookings, 'booking')}<small>{many(x.travellers, 'traveller')}</small></span>
                <span className={`${s.status} ${x.status === 'active' ? s.confirmed : s.waiting}`}>{x.status === 'active' ? 'Active' : 'Paused'}</span>
                <span className={s.sum}><b>{rupees(x.sold)}</b><small className={x.due > 0 ? s.owed : undefined}>{x.due > 0 ? `${rupees(x.due)} to collect` : x.sold ? 'Paid' : 'No sales yet'}</small></span>
                <span className={s.next}><ChevronRight aria-hidden /></span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {data.invites.length > 0 && (
        <section className={s.card}>
          <h2>Invites not used yet</h2>
          {error && <p role="alert" className={s.problem}>{error}</p>}
          <ul className={s.lines}>
            {data.invites.map((i) => (
              <li key={i.id}>
                <div><b>{i.note || 'No name'}</b><small>Works until {day(i.expires_at)}</small></div>
                <button type="button" disabled={busy} onClick={() => act(() => send('DELETE', `/api/admin/b2b/links?id=${i.id}`))} className={`btn btn-secondary btn-sm ${s.red}`}>Cancel link</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
