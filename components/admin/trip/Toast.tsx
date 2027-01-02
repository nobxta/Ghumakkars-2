'use client';

import { useEffect, useState } from 'react';
import { Check, AlertTriangle, X } from 'lucide-react';
import s from './trip.module.css';

export interface Message { text: string; bad?: boolean }

/** Above everything, an open window included. Good news leaves by itself, a problem stays longer. Both wait while the mouse is on them. */
export function Toast({ message, onClose }: { message?: Message; onClose: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const [held, setHeld] = useState(false);

  useEffect(() => { setLeaving(false); setHeld(false); }, [message]);
  useEffect(() => {
    if (!message || held) return;
    const timer = setTimeout(() => setLeaving(true), message.bad ? 9000 : 4000);
    return () => clearTimeout(timer);
  }, [message, held]);
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => { setLeaving(false); onClose(); }, 170);
    return () => clearTimeout(timer);
  }, [leaving, onClose]);

  const onTop = (el: HTMLElement | null) => {
    if (!el?.showPopover) return;
    el.setAttribute('popover', 'manual');
    if (!el.matches(':popover-open')) el.showPopover();
  };

  return (
    <div role={message?.bad ? 'alert' : 'status'}>
      {message && (
        <div key={message.text} ref={onTop} className={`font-sans ${s.toast}`} data-bad={!!message.bad} data-leaving={leaving}
          onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHeld(true); }} onPointerLeave={() => setHeld(false)}>
          {message.bad ? <AlertTriangle aria-hidden /> : <Check aria-hidden />}
          <p>{message.text}</p>
          <button type="button" className="no-min-touch" onClick={() => setLeaving(true)} aria-label="Dismiss"><X aria-hidden /></button>
        </div>
      )}
    </div>
  );
}
