'use client';

import { useState } from 'react';
import LogList from '@/components/admin/b2b/LogList';
import { Head, useDesk } from '@/components/admin/b2b/Shell';
import s from '@/components/admin/b2b/desk.module.css';

const SHOW = [['', 'All'], ['booking', 'Bookings'], ['payment', 'Payments'], ['seller', 'Sellers'], ['trip', 'Prices'], ['api', 'API'], ['setting', 'Settings'], ['problems', 'Problems']];

export default function B2BLogs() {
  const { data } = useDesk();
  const [kind, setKind] = useState('');
  const [seller, setSeller] = useState('');
  return (
    <>
      <Head title="Logs">
        {data.sellers.length > 1 && (
          <select className="field" value={seller} onChange={(e) => setSeller(e.target.value)} aria-label="Seller">
            <option value="">All sellers</option>
            {data.sellers.map((x) => <option key={x.id} value={x.id}>{x.company}</option>)}
          </select>
        )}
      </Head>
      <div className={s.card}>
        <div className={s.filters} role="group" aria-label="Show">
          {SHOW.map(([key, label]) => <button key={key} type="button" aria-pressed={kind === key} onClick={() => setKind(key)}>{label}</button>)}
        </div>
        <LogList key={`${kind} ${seller}`} query={`kind=${kind}&account=${seller}`} />
      </div>
    </>
  );
}
