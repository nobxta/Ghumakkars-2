import { Bone } from '@/components/ui/Skeleton';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { Lines, panel, slots, Summary } from './SkeletonParts';
import s from './trips/trips.module.css';

export function TripsHeader({ loading, children }: { loading?: boolean; children?: ReactNode }) {
  return (
    <>
      <h1>Trips</h1>
      {(loading || children) && <div className={s.tabs}>
        {children || <div className={s.track} aria-hidden>
          {slots(2).map(i => <div key={i} className={`${s.tab} flex items-center justify-center`}><Bone className="h-3.5 w-16" /></div>)}
        </div>}
      </div>}
      <Link href="/admin/trips/create" className={s.new}><Plus aria-hidden /><span>New trip</span></Link>
    </>
  );
}

export function TripsSkeleton() {
  return <div className={s.page}><div className={s.body}>
    <TripsHeader loading />
    <TripCards />
  </div></div>;
}

export function TripCards() {
  return <div role="status" aria-label="Loading trips" className={s.group}>
    <div className={s.grid}>
      {slots(8).map(i => <div key={i} className={`${s.card} ${s.bone}`}>
        <Bone className={s.photo} />
        <div className={s.about}><div>
          <Bone className={i % 2 ? 'mt-1 h-4 w-4/5' : 'mt-1 h-4 w-full'} />
          <Bone className="mt-2.5 h-3 w-3/5" tone="soft" />
        </div></div>
        <div className={s.figures}>
          {slots(3).map(j => <div key={j}><Bone className="h-3.5 w-12" tone="soft" /><Bone className="my-1 hidden h-4 w-14 sm:block" /></div>)}
        </div>
        <div className={s.foot}>
          <div className={s.sell}><Bone className="h-6 w-11 rounded-full" /><Bone className="h-3 w-16" tone="soft" /></div>
        </div>
      </div>)}
    </div>
  </div>;
}

export function BookingRows() {
  return <>{slots(6).map(i => <tr key={i} className="h-[88px]" aria-hidden>
    <td className="px-4"><div className="flex items-center gap-3"><Bone className="h-9 w-9 rounded-full" tone="purple" /><Lines narrow={i % 2 === 0} /></div></td>
    <td className="px-3"><Lines /><Bone className="mt-2 h-3 w-1/2" tone="soft" /></td>
    <td className="px-3"><Lines narrow /><Bone className="mt-2 h-1.5 w-4/5 rounded-full" tone="purple" /></td>
    <td className="px-3"><Bone className="h-5 w-20 rounded-full" /><Bone className="mt-2 h-3 w-14" tone="soft" /></td>
    <td className="px-3"><Bone className="h-5 w-full rounded-full" tone="purple" /></td>
    <td className="px-4"><div className="flex justify-end gap-1"><Bone className="h-7 w-7 rounded-lg" /><Bone className="h-7 w-7 rounded-lg" /></div></td>
  </tr>)}</>;
}

export function BookingCards() {
  return <>{slots(4).map(i => <div key={i} className={panel + ' p-4'} aria-hidden>
    <div className="flex items-center gap-3"><Bone className="h-10 w-10 rounded-full" tone="purple" /><Lines /><Bone className="h-5 w-16 rounded-full" /></div>
    <Bone className="mt-3 h-4 w-4/5" />
    <div className="mt-2 flex gap-2"><Bone className="h-5 w-24 rounded-full" /><Bone className="h-5 w-16 rounded-full" /></div>
    <div className="mt-3 grid grid-cols-3 divide-x rounded-xl bg-slate-50 py-2.5">
      {slots(3).map(j => <div key={j} className="px-3"><Lines /></div>)}
    </div>
    <div className="mt-3 flex items-center justify-between"><Bone className="h-3 w-24" /><Bone className="h-5 w-20 rounded-full" tone="purple" /></div>
  </div>)}</>;
}

export function BookingSummary() {
  return <Summary labels={['Collected', 'Outstanding', 'Needs review', 'Active bookings', 'Partner margin']} count={5} swipe layout="-mx-3 -my-1.5 flex gap-2.5 overflow-hidden px-3 py-1.5 sm:mx-0 sm:my-0 sm:grid sm:grid-cols-3 sm:gap-3 sm:p-0 xl:grid-cols-5" />;
}

export function BookingsSkeleton() {
  return <div role="status" aria-label="Loading bookings" aria-busy="true" className="space-y-3 sm:space-y-4">
    <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Bookings</h1>
    <BookingSummary />
    <div className={panel + ' hidden overflow-hidden lg:block'}>
      <table className="w-full min-w-[960px] table-fixed">
        <thead><tr className="h-10 bg-slate-50">{[24,22,17,17,10,10].map((w,i) => <th key={i} style={{width:w+'%'}} className="px-3 text-left text-xs text-slate-500">{['Customer', 'Trip', 'Money', 'Payment', 'Status', 'Actions'][i]}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100"><BookingRows /></tbody>
      </table>
    </div>
    <div className="grid gap-3 md:grid-cols-2 lg:hidden"><BookingCards /></div>
  </div>;
}
