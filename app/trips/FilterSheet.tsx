'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { NO_FILTERS, type Filters, type SortKey } from '@/lib/trips-list-view';
import FilterFields from './FilterFields';
import styles from './FilterSheet.module.css';

const CLOSE_MS = 240;
const focus = 'focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#7c3aed]';

/** A panel from the bottom on phones, a small window elsewhere. Choices apply on "Show trips"; pull down, tap outside or press Escape to leave. */
export default function FilterSheet({ filters, sortBy, has, countFor, onApply, onClose }: {
  filters: Filters;
  sortBy: SortKey;
  has: (f: Partial<Filters>) => boolean;
  countFor: (f: Filters) => number;
  onApply: (f: Filters, sortBy: SortKey) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<Filters>(filters);
  const [draftSort, setDraftSort] = useState<SortKey>(sortBy);
  const sheetRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const pull = useRef<{ y: number; at: number; by: number } | null>(null);
  const leaving = useRef(false);
  const count = countFor(draft);

  // A native dialog keeps keyboard focus inside and hands it back afterwards.
  useEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    const { overflow, paddingRight } = document.body.style;
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (scrollbar > 0) document.body.style.paddingRight = `${scrollbar}px`;
    if (!sheet.open) sheet.showModal();
    titleRef.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = paddingRight;
      sheet.close();
    };
  }, []);

  /** Slide away first, then do `then`. */
  const leave = (then: () => void) => {
    const sheet = sheetRef.current;
    if (leaving.current || !sheet) return;
    leaving.current = true;
    sheet.style.transition = '';
    sheet.style.transform = '';
    sheet.dataset.closing = '';
    window.setTimeout(then, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : CLOSE_MS);
  };

  const onPullStart = (e: PointerEvent<HTMLDivElement>) => {
    if (window.innerWidth >= 640 || (e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pull.current = { y: e.clientY, at: e.timeStamp, by: 0 };
  };
  const onPull = (e: PointerEvent<HTMLDivElement>) => {
    if (!pull.current || !sheetRef.current) return;
    pull.current.by = Math.max(0, e.clientY - pull.current.y);
    sheetRef.current.style.transition = 'none';
    sheetRef.current.style.transform = `translateY(${pull.current.by}px)`;
  };
  const onPullEnd = (e: PointerEvent<HTMLDivElement>) => {
    const p = pull.current;
    pull.current = null;
    if (!p || !sheetRef.current) return;
    const flick = p.by > 24 && p.by / Math.max(1, e.timeStamp - p.at) > 0.5;
    if (e.type === 'pointerup' && (p.by > 110 || flick)) return leave(onClose);
    sheetRef.current.style.transition = '';
    sheetRef.current.style.transform = '';
  };

  return (
    <dialog
      ref={sheetRef}
      aria-labelledby="trip-filters-title"
      className={`bk-app ${styles.sheet}`}
      onCancel={(e) => { e.preventDefault(); leave(onClose); }}
      onClick={(e) => { if (e.target === e.currentTarget) leave(onClose); }}
    >
      <div className={`${styles.grab} shrink-0 px-5 pt-2.5 sm:px-6 sm:pt-4`} onPointerDown={onPullStart} onPointerMove={onPull} onPointerUp={onPullEnd} onPointerCancel={onPullEnd}>
        <div className="mx-auto h-1 w-9 rounded-full bg-[#ddd6ea] sm:hidden" aria-hidden />
        <div className="flex items-center justify-between py-2">
          <h2 ref={titleRef} tabIndex={-1} id="trip-filters-title" className="text-xl font-bold tracking-[-0.02em] outline-none">Filter</h2>
          <button type="button" onClick={() => leave(onClose)} className={`no-min-touch -mr-2 h-11 px-2 text-[15px] font-semibold ${focus}`}>Close</button>
        </div>
      </div>

      <div className="bk-no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-2 sm:px-6">
        <FilterFields filters={draft} onChange={setDraft} sortBy={draftSort} onSort={setDraftSort} has={has} />
      </div>

      <div className="flex shrink-0 items-center gap-3 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 sm:px-6 sm:pb-6">
        <button type="button" onClick={() => { setDraft(NO_FILTERS); setDraftSort('newest'); }} className={`no-min-touch h-11 rounded-[10px] px-5 text-[15px] font-semibold shadow-[inset_0_0_0_1px_#ddd6ea] transition-colors hover:bg-[#f7f5fc] ${focus}`}>Reset</button>
        <button type="button" disabled={count === 0} onClick={() => leave(() => onApply(draft, draftSort))} className={`no-min-touch h-11 flex-1 rounded-[10px] bg-[#6d28d9] text-[15px] font-semibold text-white transition-colors hover:bg-[#5b21b6] disabled:bg-[#efeaf7] disabled:text-[#5a5070] ${focus}`}>
          {count === 0 ? 'No trips match' : 'Show trips'}
        </button>
      </div>
    </dialog>
  );
}
