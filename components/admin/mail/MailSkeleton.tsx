import { Bone } from '@/components/ui/Skeleton';
import { slots } from '@/components/admin/SkeletonParts';

export function MailRowsSkeleton({ compact }: { compact?: boolean }) {
  return (
    <div role="status" aria-busy="true" className="m-wait">
      <span className="sr-only">Loading mails</span>
      {slots(9).map((i) => (
        <div key={i} className={`flex gap-3 border-b border-mail-line px-3 ${compact ? 'h-[57px] pt-3' : 'h-[83px] pt-3.5'}`}>
          <Bone className={`shrink-0 rounded-full ${compact ? 'h-8 w-8' : 'h-9 w-9'}`} />
          <div className="flex-1 space-y-2.5">
            <div className="flex justify-between"><Bone className="h-3.5 w-2/5" /><Bone className="h-3 w-12" tone="soft" /></div>
            <Bone className="h-3 w-4/5" />{!compact && <Bone className="h-2.5 w-3/5" tone="soft" />}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Same three panes as the page, so nothing jumps when the mails arrive. */
export function MailSkeleton() {
  return (
    <div className="gk-mail flex h-full flex-col bg-mail-bg">
      <div className="h-[53px] shrink-0 border-b border-mail-line bg-mail-card md:hidden" />
      <div className="flex min-h-0 flex-1">
        <div className="hidden w-[60px] shrink-0 space-y-2 border-r border-mail-line p-2 md:block lg:hidden">{slots(7).map((i) => <Bone key={i} className="h-11 w-11 rounded-[10px]" tone="soft" />)}</div>
        <div className="hidden w-[228px] shrink-0 space-y-2 border-r border-mail-line p-3 lg:block">{slots(5).map((i) => <Bone key={i} className="h-8 w-full rounded-[10px]" tone="soft" />)}</div>
        <div className="min-w-0 flex-1 overflow-hidden border-mail-line bg-mail-card md:max-w-[380px] md:border-r"><div className="hidden space-y-2 border-b border-mail-line p-3 md:block"><Bone className="h-10 w-full rounded-xl" tone="soft" /><Bone className="h-8 w-2/3 rounded-full" tone="soft" /></div><MailRowsSkeleton /></div>
        <div className="hidden flex-1 bg-mail-card md:block" />
      </div>
      <div className="h-[117px] shrink-0 border-t border-mail-line bg-mail-card px-3 pt-2.5 md:hidden"><Bone className="h-11 w-full rounded-full" tone="soft" /></div>
    </div>
  );
}
