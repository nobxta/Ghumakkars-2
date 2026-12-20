import { Bone } from '@/components/ui/Skeleton';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { ValuePlaceholder, Lines, panel, slots, Summary } from './SkeletonParts';

type TripStats = Record<'total' | 'ongoing' | 'active' | 'scheduled' | 'draft' | 'completed' | 'cancelled' | 'postponed', number>;

export function TripsHeader({ stats }: { stats?: TripStats }) {
  return (
    <>
      <div className="flex justify-between items-center gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-gray-900 tracking-tight">Trips</h1>
          <p className="text-[11px] sm:text-xs text-gray-500">{!stats ? <ValuePlaceholder /> : stats.total} total</p>
        </div>
        <Link
          href="/admin/trips/create"
          className="neon-button px-3 sm:px-5 py-2 sm:py-2.5 rounded-lg sm:rounded-xl text-xs sm:text-sm font-semibold flex items-center space-x-1.5 shadow-md whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          <span>New Trip</span>
        </Link>
      </div>

      {/* Stats - Compact */}
      <div className="grid grid-cols-4 md:grid-cols-4 lg:grid-cols-8 gap-2 sm:gap-3">
        <div className="bg-white rounded-lg sm:rounded-xl border-2 border-purple-200 p-2 sm:p-3 shadow-md">
          <p className="text-xs text-gray-600 mb-1">Total</p>
          <p className="text-lg sm:text-xl font-bold text-gray-900">{!stats ? <ValuePlaceholder /> : stats.total}</p>
        </div>
        <div className="bg-white rounded-lg sm:rounded-xl border-2 border-emerald-200 p-2 sm:p-3 shadow-md">
          <p className="text-xs text-gray-600 mb-1">Ongoing</p>
          <p className="text-xl font-bold text-emerald-600">{!stats ? <ValuePlaceholder /> : stats.ongoing}</p>
        </div>
        <div className="bg-white rounded-lg sm:rounded-xl border-2 border-green-200 p-2 sm:p-3 shadow-md">
          <p className="text-xs text-gray-600 mb-1">Active</p>
          <p className="text-xl font-bold text-green-600">{!stats ? <ValuePlaceholder /> : stats.active}</p>
        </div>
        <div className="bg-white rounded-lg sm:rounded-xl border-2 border-yellow-200 p-2 sm:p-3 shadow-md">
          <p className="text-xs text-gray-600 mb-1">Scheduled</p>
          <p className="text-xl font-bold text-yellow-600">{!stats ? <ValuePlaceholder /> : stats.scheduled}</p>
        </div>
        <div className="bg-white rounded-lg sm:rounded-xl border-2 border-gray-200 p-2 sm:p-3 shadow-md">
          <p className="text-xs text-gray-600 mb-1">Drafts</p>
          <p className="text-xl font-bold text-gray-600">{!stats ? <ValuePlaceholder /> : stats.draft}</p>
        </div>
        <div className="bg-white rounded-lg sm:rounded-xl border-2 border-blue-200 p-2 sm:p-3 shadow-md">
          <p className="text-xs text-gray-600 mb-1">Completed</p>
          <p className="text-xl font-bold text-blue-600">{!stats ? <ValuePlaceholder /> : stats.completed}</p>
        </div>
        <div className="bg-white rounded-lg sm:rounded-xl border-2 border-red-200 p-2 sm:p-3 shadow-md">
          <p className="text-xs text-gray-600 mb-1">Cancelled</p>
          <p className="text-xl font-bold text-red-600">{!stats ? <ValuePlaceholder /> : stats.cancelled}</p>
        </div>
        <div className="bg-white rounded-lg sm:rounded-xl border-2 border-orange-200 p-2 sm:p-3 shadow-md">
          <p className="text-xs text-gray-600 mb-1">Postponed</p>
          <p className="text-xl font-bold text-orange-600">{!stats ? <ValuePlaceholder /> : stats.postponed}</p>
        </div>
      </div>
    </>
  );
}

export function TripsSkeleton() {
  return <div className="space-y-6">
    <TripsHeader />
    <TripCards />
  </div>;
}

export function TripCards() {
  return <div role="status" aria-label="Loading trips">
      <div className="mb-4 flex h-7 items-center gap-2"><Bone className="h-5 w-5 rounded-full" /><Bone className="h-5 w-44" /></div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {slots(6).map(i => <div key={i} className="rounded-xl border-2 border-slate-100 bg-white p-4">
          <div className="mb-3 flex h-[60px] items-start justify-between gap-2">
            <div className="min-w-0 flex-1 pt-1">
              <Bone className={i % 2 ? 'h-5 w-4/5' : 'h-5 w-full'} />
              <div className="mt-2.5 flex items-center gap-1"><Bone className="h-4 w-4 rounded-full" /><Bone className="h-3 w-3/5" tone="soft" /></div>
            </div>
            <div className="flex gap-1">{slots(3).map(j => <div key={j} className="p-1.5"><Bone className="h-4 w-4" /></div>)}</div>
          </div>
          <div className="mb-3 grid grid-cols-2 gap-3">
            {slots(4).map(j => <div key={j} className="flex h-10 items-center gap-2">
              <Bone className="h-4 w-4 rounded" tone="purple" /><Lines narrow={j === 2} />
            </div>)}
          </div>
          <div className="flex items-center justify-between border-t border-slate-200 pt-3">
            <Bone className="h-[27px] w-20 rounded-full" tone="purple" /><Bone className="h-3 w-24" />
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
