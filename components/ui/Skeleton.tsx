/**
 * Skeleton placeholders shown while a page's data loads.
 *
 * Each page skeleton mirrors the real page's outer layout (same container
 * width, padding, background and card shapes) so content drops in without
 * the page jumping. Used both by route `loading.tsx` files (shown instantly
 * on navigation) and by client pages while their first fetch is in flight.
 *
 * Server-safe: no hooks, no 'use client'.
 */

type BoneProps = {
  className?: string;
  tone?: 'default' | 'soft' | 'purple' | 'dark';
  style?: React.CSSProperties;
};

export function Bone({ className = '', tone = 'default', style }: BoneProps) {
  const toneClass =
    tone === 'soft' ? 'sk-soft' : tone === 'purple' ? 'sk-purple' : tone === 'dark' ? 'sk-on-dark' : '';
  return <div aria-hidden="true" className={`sk ${toneClass} ${className}`} style={style} />;
}

/** Wrapper that announces loading to screen readers once. */
function Busy({ className, label, children }: { className: string; label: string; children: React.ReactNode }) {
  return (
    <div className={className} role="status" aria-busy="true" aria-live="polite">
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

const repeat = (n: number) => Array.from({ length: n }, (_, i) => i);

/* ═══════════════════════════ Customer pages ═══════════════════════════ */

/** Shared frame for the app screens: phone app bar + desktop header space. */
function AppShellSkeleton({ label, back, children }: { label: string; back?: boolean; children: React.ReactNode }) {
  return (
    <Busy label={label} className="min-h-[100dvh] bg-[#F6F5FB] -mb-16 md:mb-0">
      <div className="pt-[env(safe-area-inset-top,0px)] md:hidden">
        <div className="flex h-14 items-center gap-3 px-4">
          {back ? <Bone className="h-6 w-6 rounded-full" tone="soft" /> : null}
          <Bone className={back ? 'mx-auto h-5 w-32' : 'h-7 w-40'} />
          {back ? <span className="w-6" /> : <Bone className="ml-auto h-10 w-10 rounded-full" tone="soft" />}
        </div>
      </div>
      <div className="mx-auto w-full max-w-6xl px-4 pb-28 pt-1 sm:px-6 md:pb-16 md:pt-28">
        <Bone className="mb-6 hidden h-9 w-56 md:block" />
        {children}
      </div>
    </Busy>
  );
}

function RowsSkeleton({ n }: { n: number }) {
  return (
    <div className="overflow-hidden rounded-[20px] border border-[#ECE9F6] bg-white">
      {repeat(n).map((i) => (
        <div key={i} className="flex items-center gap-3 border-b border-[#F1EFF7] px-4 py-3.5 last:border-0">
          <Bone className="h-9 w-9 rounded-xl" tone="soft" />
          <div className="flex-1 space-y-2"><Bone className="h-4 w-1/2" /><Bone className="h-3 w-1/3" tone="soft" /></div>
        </div>
      ))}
    </div>
  );
}

/** /bookings — tabs + booking cards. */
export function BookingsListSkeleton() {
  return (
    <AppShellSkeleton label="Loading your bookings">
      <Bone className="mb-4 h-12 w-full rounded-2xl md:w-80" tone="soft" />
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4">
        {repeat(4).map((i) => (
          <div key={i} className="overflow-hidden rounded-[22px] border border-[#ECE9F6] bg-white">
            <div className="flex gap-3 p-3">
              <Bone className="h-[92px] w-[92px] rounded-2xl sm:h-[104px] sm:w-[120px]" />
              <div className="flex-1 space-y-2 py-1">
                <Bone className="h-4 w-20 rounded-full" tone="soft" />
                <Bone className="h-4 w-4/5" />
                <Bone className="h-3 w-1/2" tone="soft" />
              </div>
            </div>
            <div className="flex justify-between border-t border-[#F1EFF7] px-4 py-3">
              <Bone className="h-3.5 w-28" tone="soft" />
              <Bone className="h-3.5 w-16" />
            </div>
          </div>
        ))}
      </div>
    </AppShellSkeleton>
  );
}


/** /bookings/[id] — hero image, status card, two-column details + summary. */
export function BookingDetailSkeleton() {
  return (
    <Busy label="Loading booking details" className="min-h-screen bg-gray-50 pt-16 pb-32 lg:pb-12">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6">
        <Bone className="h-4 w-28 mb-4" tone="purple" />
        <Bone className="h-44 sm:h-56 w-full rounded-2xl mb-5" />
        <div className="grid lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-5">
            <div className="bg-white rounded-2xl border border-gray-100 p-5 space-y-3">
              <div className="flex items-center gap-3">
                <Bone className="h-10 w-10 rounded-full" tone="purple" />
                <div className="flex-1 space-y-2">
                  <Bone className="h-4 w-1/2" />
                  <Bone className="h-3 w-1/3" tone="soft" />
                </div>
              </div>
              <Bone className="h-2 w-full rounded-full" tone="soft" />
            </div>
            {repeat(2).map((i) => (
              <div key={i} className="bg-white rounded-2xl border border-gray-100 p-5 space-y-3">
                <Bone className="h-5 w-40" />
                {repeat(4).map((j) => (
                  <div key={j} className="flex justify-between">
                    <Bone className="h-3.5 w-1/3" tone="soft" />
                    <Bone className="h-3.5 w-1/4" />
                  </div>
                ))}
              </div>
            ))}
          </div>
          <div className="bg-white rounded-2xl border border-gray-100 p-5 space-y-3 h-fit">
            <Bone className="h-5 w-32" />
            {repeat(5).map((j) => (
              <div key={j} className="flex justify-between">
                <Bone className="h-3.5 w-1/3" tone="soft" />
                <Bone className="h-3.5 w-16" />
              </div>
            ))}
            <Bone className="h-11 w-full rounded-xl mt-2" tone="purple" />
          </div>
        </div>
      </div>
    </Busy>
  );
}

/** /profile — identity card, stats, menu groups. */
export function ProfileSkeleton() {
  return (
    <AppShellSkeleton label="Loading your profile">
      <div className="lg:grid lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] lg:gap-8">
        <div>
          <div className="rounded-[20px] border border-[#ECE9F6] bg-white p-5">
            <div className="flex items-center gap-4">
              <Bone className="h-16 w-16 rounded-full" tone="purple" />
              <div className="flex-1 space-y-2"><Bone className="h-5 w-2/3" /><Bone className="h-3.5 w-1/2" tone="soft" /></div>
            </div>
            <Bone className="mt-4 h-11 w-full rounded-2xl" tone="soft" />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Bone className="h-[118px] rounded-[20px]" tone="soft" />
            <Bone className="h-[118px] rounded-[20px]" tone="soft" />
          </div>
        </div>
        <div className="mt-6 space-y-6 lg:mt-0">
          <RowsSkeleton n={4} />
          <RowsSkeleton n={2} />
        </div>
      </div>
    </AppShellSkeleton>
  );
}

/** /profile/edit — photo card + grouped form sections. */
export function ProfileEditSkeleton() {
  return (
    <AppShellSkeleton label="Loading your details" back>
      <div className="mx-auto max-w-2xl space-y-6 md:max-w-3xl md:space-y-5 lg:grid lg:max-w-none lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start lg:gap-6 lg:space-y-0 xl:grid-cols-[320px_minmax(0,1fr)]">
        <div className="flex flex-col items-center gap-2 pt-2 md:flex-row md:gap-5 md:rounded-[24px] md:border md:border-[#ECE9F6] md:bg-white md:p-6 lg:flex-col">
          <Bone className="h-24 w-24 shrink-0 rounded-full lg:h-28 lg:w-28" tone="purple" />
          <div className="flex flex-col items-center gap-2 md:items-start lg:items-center">
            <Bone className="mt-2 h-5 w-40" />
            <Bone className="h-3.5 w-48" tone="soft" />
          </div>
        </div>
        <div className="space-y-6 md:space-y-5">
          {repeat(2).map((i) => (
            <div key={i} className="overflow-hidden rounded-[20px] border border-[#ECE9F6] bg-white md:rounded-[24px] md:p-6">
              <Bone className="mb-5 hidden h-5 w-36 md:block" />
              <div className="md:grid md:grid-cols-2 md:gap-x-5 md:gap-y-4">
                {repeat(i === 0 ? 4 : 2).map((j) => (
                  <div key={j} className="space-y-2 border-b border-[#F1EFF7] px-4 py-3 last:border-0 md:border-0 md:p-0">
                    <Bone className="h-3 w-24" tone="soft" />
                    <Bone className="h-5 w-2/3 md:h-11 md:w-full md:rounded-xl" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </AppShellSkeleton>
  );
}

/** /wallet — balance card + history. */
export function WalletSkeleton() {
  return (
    <AppShellSkeleton label="Loading your wallet">
      <div className="lg:grid lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] lg:gap-8">
        <div>
          <Bone className="h-[190px] w-full rounded-[24px]" tone="purple" />
          <Bone className="mt-3 h-[84px] w-full rounded-[20px]" tone="soft" />
          <div className="mt-3 grid grid-cols-2 gap-3"><Bone className="h-12 rounded-2xl" tone="purple" /><Bone className="h-12 rounded-2xl" tone="soft" /></div>
        </div>
        <div className="mt-6 lg:mt-0"><RowsSkeleton n={5} /></div>
      </div>
    </AppShellSkeleton>
  );
}

/** /referral — invite card, stats, friends list. */
export function ReferralSkeleton() {
  return (
    <AppShellSkeleton label="Loading referrals" back>
      <div className="lg:grid lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:gap-8">
        <div>
          <Bone className="h-[330px] w-full rounded-[24px]" tone="purple" />
          <div className="mt-3 grid grid-cols-3 gap-2.5">
            {repeat(3).map((i) => <Bone key={i} className="h-[68px] rounded-[18px]" tone="soft" />)}
          </div>
        </div>
        <div className="mt-6 space-y-6 lg:mt-0"><RowsSkeleton n={3} /><RowsSkeleton n={4} /></div>
      </div>
    </AppShellSkeleton>
  );
}


/** /trips/[id]/book — stepper + form + price summary. */
export function BookTripSkeleton() {
  // Mirrors the app-style checkout: fixed app bar, form cards, bottom action bar.
  return (
    <Busy label="Loading booking form" className="min-h-[100dvh] -mb-16 md:mb-0 bg-[#F6F5FB]">
      <div className="bk-safe-top fixed top-0 inset-x-0 z-40 bg-white/90 border-b border-slate-100">
        <div className="bk-safe-x max-w-[680px] lg:max-w-6xl mx-auto h-12 sm:h-14 lg:h-16 flex items-center gap-3">
          <Bone className="h-9 w-9 rounded-full shrink-0" tone="soft" />
          <div className="flex-1 flex flex-col items-center gap-1.5">
            <Bone className="h-3.5 w-40 max-w-full" />
            <Bone className="h-2.5 w-24" tone="purple" />
          </div>
          <Bone className="h-9 w-9 rounded-full shrink-0" tone="soft" />
        </div>
        <div className="bk-safe-x max-w-[680px] mx-auto pb-2 flex lg:hidden gap-1">
          {repeat(3).map((i) => <Bone key={i} className="h-1 flex-1 rounded-full" tone={i === 0 ? 'purple' : 'soft'} />)}
        </div>
      </div>
      <div className="bk-safe-x bk-content max-w-[680px] lg:max-w-6xl mx-auto lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-10 lg:items-start" style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + var(--bk-top, 70px))', paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + var(--bk-bottom, 92px))' }}>
        <div className="space-y-5 min-w-0">
        <div className="space-y-2">
          <Bone className="h-6 sm:h-7 w-56 max-w-full" />
          <Bone className="h-4 w-72 max-w-full" tone="soft" />
        </div>
        <Bone className="h-[46px] sm:h-[52px] w-full rounded-xl sm:rounded-2xl" tone="soft" />
        <div className="bg-white rounded-[20px] border border-[#E2E8F0] p-3.5 sm:p-5 space-y-3 sm:space-y-4">
          <Bone className="h-5 w-44" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {repeat(4).map((i) => (
              <div key={i} className={`space-y-2 ${i === 0 ? 'sm:col-span-2' : ''}`}>
                <Bone className="h-3.5 w-24" />
                <Bone className="h-11 sm:h-12 w-full rounded-xl sm:rounded-[14px]" tone="soft" />
              </div>
            ))}
          </div>
        </div>
      </div>
        <div className="hidden lg:block bg-white rounded-3xl border border-[#ECE9F6] overflow-hidden">
          <Bone className="h-36 w-full rounded-none" tone="purple" />
          <div className="p-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">{repeat(4).map((i) => <Bone key={i} className="h-8 w-full rounded-lg" tone="soft" />)}</div>
            <Bone className="h-4 w-full" tone="soft" />
            <Bone className="h-7 w-1/2 ml-auto" />
            <Bone className="h-12 w-full rounded-2xl" tone="purple" />
          </div>
        </div>
      </div>
      <div className="bk-safe-bottom lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-100">
        <div className="bk-safe-x max-w-[680px] mx-auto py-2 sm:py-3 flex items-center gap-3">
          <div className="flex-1 space-y-1.5">
            <Bone className="h-2.5 w-28" tone="soft" />
            <Bone className="h-5 w-20" />
          </div>
          <Bone className="h-11 sm:h-12 w-[50%] sm:w-[240px] rounded-xl sm:rounded-2xl" tone="purple" />
        </div>
      </div>
    </Busy>
  );
}

/** /booking-success/[id] — centered confirmation card. */
export function BookingSuccessSkeleton() {
  return (
    <Busy label="Loading your booking" className="fixed inset-0 z-50 overflow-auto bg-[#F6F5FB]">
      {/* Status header */}
      <div className="bg-[#E9E6F7] pb-14 pt-[env(safe-area-inset-top,0px)] sm:pb-16 lg:pb-20">
        <div className="mx-auto flex h-14 max-w-[600px] items-center justify-between px-4 lg:max-w-5xl">
          <Bone className="h-10 w-10 rounded-full" tone="soft" />
          <Bone className="h-5 w-28" tone="purple" />
          <Bone className="h-10 w-10 rounded-full" tone="soft" />
        </div>
        <div className="mx-auto flex max-w-[600px] flex-col items-center space-y-3 px-4 pt-3 text-center sm:pt-6">
          <Bone className="h-16 w-16 rounded-full sm:h-20 sm:w-20" tone="purple" />
          <Bone className="h-4 w-24 rounded-full" tone="soft" />
          <Bone className="h-7 w-60 max-w-full sm:h-9" />
          <Bone className="h-4 w-72 max-w-full" tone="soft" />
        </div>
      </div>
      {/* Ticket card + desktop side panel */}
      <div className="mx-auto -mt-8 max-w-[600px] px-4 pb-32 lg:-mt-12 lg:grid lg:max-w-5xl lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-8 lg:pb-14">
        <div className="space-y-4 rounded-[24px] border border-[#ECE9F6] bg-white p-5 sm:p-7">
          <div className="flex justify-between">
            <div className="space-y-2"><Bone className="h-3 w-16" tone="soft" /><Bone className="h-5 w-28" /></div>
            <div className="space-y-2"><Bone className="ml-auto h-3 w-12" tone="soft" /><Bone className="ml-auto h-5 w-8" /></div>
          </div>
          <div className="border-t-2 border-dashed border-[#ECE9F6]" />
          <Bone className="h-5 w-3/4" />
          <Bone className="h-3.5 w-1/2" tone="soft" />
          {repeat(3).map((j) => (
            <div key={j} className="flex justify-between">
              <Bone className="h-3.5 w-1/3" tone="soft" />
              <Bone className="h-3.5 w-20" />
            </div>
          ))}
        </div>
        <div className="hidden space-y-3 rounded-3xl border border-[#ECE9F6] bg-white p-5 lg:block">
          <Bone className="h-4 w-40" />
          <Bone className="h-12 w-full rounded-2xl" tone="purple" />
          <Bone className="h-12 w-full rounded-2xl" tone="soft" />
        </div>
      </div>
      {/* Phone action bar */}
      <div className="fixed inset-x-0 bottom-0 border-t border-black/[0.06] bg-white px-4 pb-[calc(env(safe-area-inset-bottom,0px)+10px)] pt-2.5 lg:hidden">
        <div className="mx-auto flex max-w-[600px] gap-2.5">
          <Bone className="h-12 flex-1 rounded-2xl" tone="purple" />
          <Bone className="h-12 flex-1 rounded-2xl" tone="soft" />
        </div>
      </div>
    </Busy>
  );
}

/* ═══════════════════════════ Admin pages ═══════════════════════════ */

/**
 * Generic admin list page: title row, KPI cards, filter bar, table.
 * Renders inside AdminPanelLayout's content area, so no outer chrome.
 */
export function AdminListSkeleton({
  stats = 4,
  rows = 8,
  label = 'Loading',
}: { stats?: number; rows?: number; label?: string }) {
  return (
    <Busy label={label} className="mx-auto w-full max-w-[1400px] space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-2">
          <Bone className="h-7 w-48" />
          <Bone className="h-4 w-72 max-w-full" tone="soft" />
        </div>
        <div className="flex gap-2">
          <Bone className="h-9 w-24 rounded-lg" tone="soft" />
          <Bone className="h-9 w-32 rounded-lg" tone="purple" />
        </div>
      </div>
      {stats > 0 && (
        <div className={`grid grid-cols-2 gap-3 sm:gap-4 ${stats >= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
          {repeat(stats).map((i) => (
            <div key={i} className="rounded-2xl border border-slate-200/80 bg-white p-4 space-y-3">
              <div className="flex items-center justify-between">
                <Bone className="h-3.5 w-20" tone="soft" />
                <Bone className="h-8 w-8 rounded-lg" tone="purple" />
              </div>
              <Bone className="h-7 w-24" />
              <Bone className="h-3 w-16" tone="soft" />
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-col sm:flex-row gap-2">
        <Bone className="h-10 flex-1 rounded-xl" tone="soft" />
        <Bone className="h-10 sm:w-36 rounded-xl" tone="soft" />
        <Bone className="h-10 sm:w-36 rounded-xl" tone="soft" />
      </div>
      <div className="rounded-2xl border border-slate-200/80 bg-white overflow-hidden">
        <div className="hidden md:flex gap-4 px-4 py-3 border-b border-slate-100 bg-slate-50/60">
          {[30, 18, 16, 14, 12].map((w, i) => (
            <Bone key={i} className="h-3" style={{ width: `${w}%` }} tone="soft" />
          ))}
        </div>
        <div className="divide-y divide-slate-100">
          {repeat(rows).map((i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3.5">
              <Bone className="h-9 w-9 rounded-full flex-shrink-0" tone="purple" />
              <div className="flex-1 min-w-0 space-y-2">
                <Bone className="h-3.5 w-2/5" />
                <Bone className="h-3 w-1/4" tone="soft" />
              </div>
              <Bone className="hidden sm:block h-3.5 w-20" tone="soft" />
              <Bone className="hidden md:block h-3.5 w-16" />
              <Bone className="h-6 w-20 rounded-full" tone="soft" />
            </div>
          ))}
        </div>
      </div>
    </Busy>
  );
}

/** Admin record detail (booking / trip / user): header, tabs, main + side cards. */
export function AdminDetailSkeleton({ label = 'Loading details' }: { label?: string }) {
  return (
    <Busy label={label} className="mx-auto w-full max-w-[1320px] space-y-5">
      <Bone className="h-4 w-28" tone="purple" />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Bone className="h-14 w-14 rounded-2xl" tone="purple" />
          <div className="space-y-2">
            <Bone className="h-7 w-56 max-w-full" />
            <Bone className="h-4 w-40" tone="soft" />
          </div>
        </div>
        <div className="flex gap-2">
          <Bone className="h-9 w-24 rounded-lg" tone="soft" />
          <Bone className="h-9 w-28 rounded-lg" tone="purple" />
        </div>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {repeat(4).map((i) => (
          <div key={i} className="rounded-2xl border border-slate-200/80 bg-white p-4 space-y-2">
            <Bone className="h-3 w-20" tone="soft" />
            <Bone className="h-6 w-24" />
          </div>
        ))}
      </div>
      <div className="flex gap-2 overflow-hidden border-b border-slate-200 pb-2">
        {[20, 24, 18, 22, 16].map((w, i) => (
          <Bone key={i} className="h-8 rounded-lg flex-shrink-0" style={{ width: `${w * 4}px` }} tone={i === 0 ? 'purple' : 'soft'} />
        ))}
      </div>
      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-5">
          {repeat(2).map((i) => (
            <div key={i} className="rounded-2xl border border-slate-200/80 bg-white p-5 space-y-3">
              <Bone className="h-5 w-40" />
              {repeat(5).map((j) => (
                <div key={j} className="flex justify-between gap-4">
                  <Bone className="h-3.5 w-1/3" tone="soft" />
                  <Bone className="h-3.5 w-1/4" />
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 space-y-3 h-fit">
          <Bone className="h-5 w-32" />
          {repeat(4).map((j) => (
            <Bone key={j} className="h-10 w-full rounded-xl" tone="soft" />
          ))}
        </div>
      </div>
    </Busy>
  );
}

/** Admin form (trip create/edit, settings): step rail + form card. */
export function AdminFormSkeleton({ label = 'Loading form' }: { label?: string }) {
  return (
    <Busy label={label} className="mx-auto w-full max-w-[1100px] space-y-5">
      <div className="space-y-2">
        <Bone className="h-7 w-52" />
        <Bone className="h-4 w-72 max-w-full" tone="soft" />
      </div>
      <div className="flex gap-2 overflow-hidden">
        {repeat(5).map((i) => (
          <Bone key={i} className="h-9 w-28 rounded-lg flex-shrink-0" tone={i === 0 ? 'purple' : 'soft'} />
        ))}
      </div>
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {repeat(6).map((i) => (
            <div key={i} className="space-y-2">
              <Bone className="h-3.5 w-28" />
              <Bone className="h-10 w-full rounded-lg" tone="soft" />
            </div>
          ))}
        </div>
        <div className="space-y-2">
          <Bone className="h-3.5 w-28" />
          <Bone className="h-28 w-full rounded-lg" tone="soft" />
        </div>
        <div className="flex justify-end gap-2">
          <Bone className="h-10 w-24 rounded-lg" tone="soft" />
          <Bone className="h-10 w-32 rounded-lg" tone="purple" />
        </div>
      </div>
    </Busy>
  );
}

/** Admin dashboard: KPI row, inbox + departures, activity. */
export function AdminDashboardSkeleton() {
  return (
    <Busy label="Loading dashboard" className="mx-auto w-full max-w-[1400px] space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-2">
          <Bone className="h-7 w-44" />
          <Bone className="h-4 w-56" tone="soft" />
        </div>
        <Bone className="h-9 w-64 max-w-full rounded-lg" tone="soft" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {repeat(4).map((i) => (
          <div key={i} className="rounded-2xl border border-slate-200/80 bg-white p-4 space-y-3">
            <Bone className="h-3.5 w-24" tone="soft" />
            <Bone className="h-7 w-28" />
            <Bone className="h-8 w-full" tone="purple" />
          </div>
        ))}
      </div>
      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-2xl border border-slate-200/80 bg-white p-5 space-y-3">
          <Bone className="h-5 w-36" />
          {repeat(5).map((i) => (
            <div key={i} className="flex items-center gap-3">
              <Bone className="h-9 w-9 rounded-lg" tone="purple" />
              <div className="flex-1 space-y-2">
                <Bone className="h-3.5 w-1/2" />
                <Bone className="h-3 w-1/3" tone="soft" />
              </div>
              <Bone className="h-8 w-20 rounded-lg" tone="soft" />
            </div>
          ))}
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 space-y-3">
          <Bone className="h-5 w-32" />
          {repeat(6).map((i) => (
            <div key={i} className="flex gap-3">
              <Bone className="h-2.5 w-2.5 rounded-full mt-1" tone="purple" />
              <div className="flex-1 space-y-1.5">
                <Bone className="h-3.5 w-4/5" />
                <Bone className="h-3 w-1/3" tone="soft" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </Busy>
  );
}
