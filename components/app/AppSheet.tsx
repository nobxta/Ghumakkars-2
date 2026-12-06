'use client';

import { useEffect, useId } from 'react';
import { X } from 'lucide-react';

/**
 * Bottom sheet on phones, centred dialog from sm up. Locks page scroll,
 * closes on Escape / backdrop tap, and pads for the home indicator.
 */
export default function AppSheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const titleId = useId();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div
      className="bk-backdrop fixed inset-0 z-[70] flex items-end justify-center bg-black/45 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className="bk-sheet max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-[28px] bg-white px-5 pt-3 shadow-2xl sm:max-w-md sm:rounded-[28px] sm:px-6"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-200 sm:hidden" aria-hidden />
        <div className="mb-4 flex items-center justify-between gap-3 sm:pt-3">
          <h2 id={titleId} className="text-lg font-extrabold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="no-min-touch flex h-9 w-9 items-center justify-center rounded-full bg-[#F4F2FA] text-[#5B6070] hover:bg-[#ECE9F6]"
          >
            <X className="h-[18px] w-[18px]" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
