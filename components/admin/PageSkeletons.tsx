import { Bone } from '@/components/ui/Skeleton';
import Link from 'next/link';
import { Lines, panel, slots, Summary } from './SkeletonParts';

type LoadingProps = { dataOnly?: boolean };

function Page({ name, children, layout = 'space-y-4', dataOnly, back }: LoadingProps & {
  name: string; children: React.ReactNode; layout?: string; back?: string;
}) {
  return <div className={dataOnly ? 'space-y-3' : layout} aria-busy="true" aria-label={'Loading ' + name}>
    {!dataOnly && back && <Link className="text-sm font-medium text-purple-600" href={'/admin/' + back}>Back to {back}</Link>}
    {!dataOnly && <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">{name}</h1>}
    {children}
  </div>;
}

function Profile() {
  return <div className="flex min-w-0 flex-1 items-center gap-3"><Bone className="h-10 w-10 shrink-0 rounded-full" tone="purple" /><Lines /></div>;
}

function Chart() {
  return <div className={panel + ' space-y-5 p-4'}>
    <div className="flex h-52 items-end gap-2 border-b border-l border-slate-100 px-2">
      {[28,43,34,52,46,67,70,48,62,78,65,87].map((h,i) => <Bone key={i} className="flex-1 rounded-t-lg" tone="soft" style={{height:h+'%'}} />)}
    </div>
    <div className="flex justify-between">{slots(6).map(i => <Bone key={i} className="h-3 w-[10%]" />)}</div>
  </div>;
}

export function AnalyticsSkeleton({ dataOnly, tab = 'overview' }: LoadingProps & { tab?: string } = {}) {
  const labels = tab === 'overview' ? ['Revenue', 'Bookings', 'Travellers', 'New sign-ups', 'Avg. booking value', 'Sign-up → booking', 'Partner margin', 'Outstanding now']
    : tab === 'revenue' ? ['Net revenue', 'Refunds', 'Discounts given', 'Add-on sales']
    : tab === 'customers' ? ['Paying customers', 'New sign-ups', 'Repeat rate', 'Lifetime value'] : [];
  return <Page dataOnly={dataOnly} name="Analytics" layout="space-y-2.5">
    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      {labels.map((label, i) => <div key={label} className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
        <div className="flex items-center justify-between"><span className="truncate text-[11px] font-semibold text-slate-500">{label}</span><Bone className="h-4 w-9 rounded-full" /></div>
        <div className="flex items-center justify-between"><Bone className="h-5 w-2/5" />{i < 5 && <Bone className="h-5 w-1/3" tone="soft" />}</div>
        <Bone className="h-3 w-2/3" tone="soft" />
      </div>)}
    </div>
    {tab === 'trips' ? <Records columns={['pair','text','amount','pill']} /> : <Chart />}
  </Page>;
}

export function DashboardSkeleton({ dataOnly }: LoadingProps = {}) {
  return <Page dataOnly={dataOnly} name="Dashboard" layout="space-y-3 sm:space-y-4">
    {!dataOnly && <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{slots(4).map(i => <div key={i} className={panel + ' h-[134px] overflow-hidden p-3.5 sm:h-[142px] sm:p-4'}>
      <div className="flex items-center justify-between"><span className="text-xs text-slate-500">{['Collected','Bookings','Travellers','New sign-ups'][i]}</span><Bone className="h-7 w-7 rounded-lg" tone="purple" /></div>
      <Bone className="mt-2 h-5 w-2/3" /><Bone className="mt-2 h-3 w-2/5" />
      <Bone className="mt-3 h-7 w-full" tone="soft" />
    </div>)}</div>}
    <div className={panel + ' divide-y divide-slate-100'}><div className="flex h-[52px] items-center px-4"><Bone className="h-4 w-44" /></div>
      {slots(3).map(i => <div key={i} className="flex items-center gap-4 px-4 py-2.5"><Profile /><Bone className="h-8 w-20 rounded-lg" /></div>)}
    </div>
    <div className="grid gap-3 sm:gap-4 lg:grid-cols-12"><div className="lg:col-span-8"><Chart /></div><div className="lg:col-span-4"><Facts /></div></div>
  </Page>;
}

type Cell = 'user' | 'pair' | 'text' | 'pill' | 'actions' | 'amount';
function Records({ columns, rows = 7, header = true }: { columns: Cell[]; rows?: number; header?: boolean }) {
  const style = { gridTemplateColumns: columns.map(c => c === 'user' ? 'minmax(0,2fr)' : c === 'pair' ? 'minmax(0,1.5fr)' : 'minmax(0,1fr)').join(' ') };
  return <div className={panel + ' divide-y divide-slate-100 overflow-hidden'}>
    {header && <div className="hidden gap-4 bg-slate-50 px-4 py-3 md:grid" style={style}>{columns.map((_,i) => <Bone key={i} className="h-3 w-2/3" />)}</div>}
    {slots(rows).map(row => <div key={row} className="flex items-center gap-3 px-4 py-3.5 md:grid md:gap-4" style={style}>
      {columns.map((cell,i) => <div key={i} className={'min-w-0 ' + (i === 0 ? 'flex-1' : i === columns.length-1 ? 'w-16 md:w-auto' : i === 1 ? 'w-20 md:w-auto' : 'hidden md:block')}>
        {cell === 'user' ? <Profile /> : cell === 'pair' ? <Lines narrow={row % 2 === 1} /> :
          cell === 'actions' ? <div className="flex justify-end gap-1"><Bone className="h-7 w-7 rounded-lg" /><Bone className="h-7 w-7 rounded-lg" /></div> :
          cell === 'pill' ? <Bone className="h-5 w-4/5 max-w-20 rounded-full" tone="purple" /> :
          <Bone className={cell === 'amount' ? 'h-4 w-3/4' : 'h-3 w-2/3'} />}
      </div>)}
    </div>)}
  </div>;
}

const four = 'grid grid-cols-2 gap-3 lg:grid-cols-4';
const inset = '-m-4 sm:-m-6 min-h-[calc(100vh-4rem)] bg-[#F7F8FC] p-4 sm:p-8 space-y-5';

export function UsersSkeleton({ dataOnly }: LoadingProps = {}) {
  return <Page dataOnly={dataOnly} name="Users" layout="-m-4 sm:-m-6 space-y-4 p-3 sm:p-6 lg:p-8">
    {!dataOnly && <Summary count={4} swipe layout="flex gap-2.5 overflow-hidden sm:grid sm:grid-cols-2 sm:gap-3 lg:grid-cols-4" />}
    <Records columns={['user','pill','pair','amount','text','actions']} />
  </Page>;
}

export function PartnerRows() {
  return <div className="divide-y divide-slate-100" aria-busy="true" aria-label="Loading partners">
    {slots(5).map(i => <div key={i} className="flex items-center gap-3 px-4 py-3">
      <Bone className="h-9 w-9 rounded-full" tone="purple" />
      <div className="min-w-0 flex-1"><Bone className="h-3.5 w-32 max-w-full" /><Bone className="mt-2 h-3 w-64 max-w-full" tone="soft" /></div>
      <div className="w-20"><Lines /></div>
      <Bone className="h-4 w-4" />
    </div>)}
  </div>;
}

export function PartnersSkeleton() {
  return <Page name="Partners"><Summary count={3} layout="grid gap-3 sm:grid-cols-3" />
    <div className={panel}><PartnerRows /></div>
  </Page>;
}

export function PaymentsSkeleton() {
  return <Page name="Payments" layout="mx-auto max-w-7xl space-y-4">
    <Summary count={4} layout={four} /><Records columns={['pair','text','text','amount','pill']} />
  </Page>;
}

export function NewsletterSkeleton({ dataOnly }: LoadingProps = {}) {
  return <Page dataOnly={dataOnly} name="Newsletter" layout={inset}><Records header={false} columns={['pair','pill','text','actions']} /></Page>;
}

export function CouponsSkeleton() {
  return <Page name="Coupon Studio" layout="space-y-4"><Summary count={3} layout="grid grid-cols-3 gap-3" /><Records columns={['pair','amount','text','text','pill','actions']} /></Page>;
}

export function ReferralsSkeleton() {
  return <Page name="Referrals" layout="space-y-6"><Summary count={4} layout="grid grid-cols-2 gap-2 sm:gap-4 md:grid-cols-4" />
    <Records columns={['pair','pair','text','amount','pill','text']} /></Page>;
}

export function ContactsSkeleton({ dataOnly }: LoadingProps = {}) {
  return <Page dataOnly={dataOnly} name="Contacts" layout={inset}>
    <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">{slots(6).map(i => <div key={i} className={panel + ' space-y-4 p-4'}>
      <Profile /><Lines narrow /><div className="flex gap-2 border-t pt-3"><Bone className="h-8 flex-1 rounded-lg" /><Bone className="h-8 w-20 rounded-lg" /></div>
    </div>)}</div>
  </Page>;
}

export function ErrorLogsSkeleton({ dataOnly }: LoadingProps = {}) {
  return <Page dataOnly={dataOnly} name="Error Logs" layout="mx-auto max-w-[1200px] space-y-5">
    {slots(4).map(i => <div key={i} className={panel + ' flex items-start gap-3 p-4'}><Bone className="h-9 w-9 rounded-xl" />
      <div className="flex-1 space-y-3"><Lines /><Bone className="h-4 w-1/3 rounded-full" /></div><Bone className="h-5 w-16" /></div>)}
  </Page>;
}

export function InstagramSkeleton() {
  return <Page name="Instagram" layout="mx-auto max-w-[1440px] space-y-4">
    <div className={panel + ' space-y-4 p-4'}><div className="flex gap-4"><Bone className="h-[52px] w-[52px] rounded-full" /><Lines /><Bone className="h-9 w-24" /></div></div>
    <Summary count={4} layout={four} /><Chart />
  </Page>;
}

function Facts() {
  return <div className={panel + ' space-y-4 p-5'}><Bone className="h-5 w-36 max-w-full" />
    {slots(5).map(i => <div key={i} className="flex items-center justify-between gap-2"><Bone className="h-3 w-1/3" tone="soft" /><Bone className="h-3.5 w-2/5" /></div>)}
  </div>;
}

export function SettingsSkeleton() {
  return <Page name="Settings" layout="mx-auto max-w-6xl space-y-5">
    <div className="space-y-4 lg:grid lg:grid-cols-[232px_minmax(0,1fr)] lg:gap-8 lg:space-y-0">
      <div className="flex gap-2 overflow-hidden lg:flex-col">{slots(5).map(i => <Bone key={i} className="h-10 w-28 shrink-0 rounded-xl lg:w-full" />)}</div>
      <div className="grid gap-4 sm:grid-cols-2"><Facts /><Facts /><Facts /><Facts /></div>
    </div></Page>;
}

export function TripFormSkeleton({ dataOnly }: LoadingProps = {}) {
  return <Page dataOnly={dataOnly} name="Edit trip" layout="mx-auto max-w-4xl space-y-6">
    <div className={panel + ' space-y-5 p-5'}>{slots(4).map(i => <div key={i} className="space-y-2"><Bone className="h-3 w-28" /><Bone className={i === 2 ? 'h-32 rounded-xl' : 'h-11 rounded-xl'} tone="soft" /></div>)}</div>
  </Page>;
}

export function BookingDetailSkeleton() {
  return <Page name="Booking details" back="bookings">
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_312px]">
      <div className="space-y-4"><div className={panel + ' space-y-4 p-4'}><Profile /><Lines /></div><Facts /></div>
      <div className="space-y-4"><Facts /><Bone className="h-10 rounded-xl" tone="purple" /></div>
    </div>
  </Page>;
}

export function TripDetailSkeleton() {
  return <Page name="Trip details" back="trips" layout="space-y-6">
    <Summary count={4} layout="grid grid-cols-2 gap-px lg:grid-cols-4" /><Records columns={['user','pair','amount','pill','actions']} />
  </Page>;
}

export function PartnerDetailSkeleton() {
  return <Page name="Partner details" back="partners"><Summary count={4} layout={four} />
    <Records columns={['pair','text','amount','amount','amount','pill']} /><Facts />
  </Page>;
}

export function UserDetailSkeleton() {
  return <Page name="User details" back="users" layout="mx-auto max-w-[1280px] space-y-4 px-3 pt-3 sm:px-6 sm:pt-5 lg:px-8">
    <div className={panel + ' overflow-hidden'}><Bone className="h-24 sm:h-28" tone="purple" />
      <div className="flex flex-col items-center gap-3 px-5 pb-6 sm:flex-row sm:gap-5">
        <Bone className="relative -mt-12 h-24 w-24 shrink-0 rounded-full border-4 border-white sm:rounded-[28px]" />
        <div className="w-full max-w-sm pt-4"><Lines /></div>
      </div>
    </div>
    <Summary count={4} layout={four} />
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]"><Facts /><Facts /></div>
  </Page>;
}
