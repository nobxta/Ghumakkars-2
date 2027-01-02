import { Bone } from '@/components/ui/Skeleton';
import { slots } from '../SkeletonParts';
import s from './trip.module.css';

/** The same parts as the page, while it loads. */
export function TripSkeleton() {
  return (
    <div role="status" aria-label="Loading the trip">
      <div className={s.top}>
        <div className={s.back}><Bone className="h-3.5 w-16" tone="soft" /></div>
        <div className={s.trip}>
          <Bone className={s.photo} tone="soft" />
          <div className={s.title}><Bone className="h-5 w-44 max-w-full" /><Bone className="mt-2.5 h-3 w-56 max-w-full" tone="soft" /></div>
        </div>
        <div className={s.acts1}><Bone className="h-10 w-10 rounded-xl" tone="soft" /><Bone className="h-10 w-[76px] rounded-xl" tone="soft" /></div>
      </div>
      <div className={s.strip}><div className={s.pick}><Bone className="h-4 w-24" tone="soft" /></div><div className={s.dates}>{slots(5).map((i) => <div key={i} className={s.date}><Bone className="h-3 w-7" tone="soft" /><Bone className="mt-1.5 h-3.5 w-11" tone="soft" /></div>)}</div></div>
      <div className={`${s.box} ${s.sum}`}>
        <div className={s.lead}><Bone className="h-9 w-9 shrink-0 rounded-[10px]" tone="soft" /><div><Bone className="h-4 w-32" /><Bone className="mt-1.5 h-3 w-40 max-w-full" tone="soft" /></div></div>
        <div className={s.figures}>{slots(3).map((i) => <div key={i}><Bone className="h-3 w-14" tone="soft" /><Bone className="my-2 h-5 w-16" /><Bone className="h-3 w-20 max-w-full" tone="soft" /></div>)}</div>
        <div><Bone className="h-1.5 w-full rounded-full" tone="soft" /><Bone className="mt-3 h-3 w-44" tone="soft" /></div>
      </div>
      <div className={`${s.box} ${s.people}`}>
        <div className={s.peopleHead}><Bone className="h-11 w-full rounded-xl" tone="soft" /></div>
        <ul className={`mt-3 ${s.list}`}>
          {slots(6).map((i) => (
            <li key={i} className={s.booking}><div className="flex items-center gap-3 px-4 py-[11px]"><Bone className="h-9 w-9 shrink-0 rounded-full" tone="soft" /><div className="flex-1"><Bone className="h-4 w-32" /><Bone className="mt-1.5 h-3 w-24" tone="soft" /></div><Bone className="h-4 w-14" /></div></li>
          ))}
        </ul>
      </div>
    </div>
  );
}
