import { Bone } from '@/components/ui/Skeleton';

export const slots = (count: number) => Array.from({ length: count }, (_, i) => i);
export const panel = 'min-w-0 rounded-2xl border border-slate-200/80 bg-white';

export function Lines({ narrow = false }: { narrow?: boolean }) {
  return <div className="min-w-0 flex-1 space-y-2">
    <Bone className={narrow ? 'h-3.5 w-1/2' : 'h-3.5 w-4/5'} />
    <Bone className={narrow ? 'h-3 w-2/3' : 'h-3 w-3/5'} tone="soft" />
  </div>;
}

export function Summary({ count, layout, swipe = false, labels }: { labels?: string[]; count: number; layout: string; swipe?: boolean }) {
  return <div className={layout}>
    {slots(count).map(i => <div key={i} className={`${panel} p-3.5 sm:p-4 ${swipe ? 'w-[46%] min-w-[150px] shrink-0 sm:w-auto sm:min-w-0' : ''}`}>
      <div className="flex items-center justify-between">
        {labels ? <span className="text-xs font-medium text-slate-500">{labels[i]}</span> : <Bone className="h-3 w-1/2" />}<Bone className="h-7 w-7 rounded-lg" tone="purple" />
      </div>
      <div className="mt-1.5 flex h-7 items-center"><Bone className="h-5 w-3/5" /></div>
      <div className="mt-0.5 flex h-[16.5px] items-center"><Bone className="h-2.5 w-4/5" tone="soft" /></div>
    </div>)}
  </div>;
}

export function ValuePlaceholder() {
  return <span aria-label="Loading" role="status" className="sk sk-soft inline-block h-[0.8em] w-[2.5em] rounded align-middle" />;
}

export function TableRows({ columns = 6 }: { columns?: number }) {
  return <>{slots(6).map(row => <tr key={row} aria-hidden>
    {slots(columns).map(i => <td key={i} className="p-3 sm:p-4"><Bone className={i % 2 ? 'h-3 w-2/3' : 'h-4 w-4/5'} /></td>)}
  </tr>)}</>;
}
