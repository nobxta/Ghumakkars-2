'use client';

import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import s from './trip.module.css';

interface Props {
  title: string;
  sub?: ReactNode;
  wide?: boolean;
  onClose: () => void;
  /** Gets a function that closes the panel with its animation. */
  children: (close: () => void) => ReactNode;
}

/**
 * A window over the page: in the middle on a computer, sliding up from the bottom on
 * a phone, where it can be pulled back down. Asks first when something was typed.
 */
export function Panel({ title, sub, wide, onClose, children }: Props) {
  const box = useRef<HTMLDialogElement>(null);
  const typed = useRef(false);
  const pull = useRef<{ y: number; at: number; by: number }>();
  const [closing, setClosing] = useState(false);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    const dialog = box.current!;
    const { overflow, paddingRight } = document.body.style;
    const bar = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (bar > 0) document.body.style.paddingRight = `${bar}px`;
    if (!dialog.open) dialog.showModal();
    return () => { Object.assign(document.body.style, { overflow, paddingRight }); };
  }, []);

  const close = useCallback(() => setClosing(true), []);
  useEffect(() => {
    if (!closing) return;
    const timer = setTimeout(onClose, 200);
    return () => clearTimeout(timer);
  }, [closing, onClose]);
  const leave = () => { if (typed.current) setAsking(true); else close(); };

  const pullStart = (e: PointerEvent<HTMLElement>) => {
    if (window.innerWidth >= 640 || (e.target as Element).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pull.current = { y: e.clientY, at: e.timeStamp, by: 0 };
  };
  const pullMove = (e: PointerEvent<HTMLElement>) => {
    if (!pull.current) return;
    pull.current.by = Math.max(0, e.clientY - pull.current.y);
    box.current!.style.transition = 'none';
    box.current!.style.transform = `translateY(${pull.current.by}px)`;
  };
  const pullEnd = (e: PointerEvent<HTMLElement>) => {
    const p = pull.current;
    pull.current = undefined;
    if (!p) return;
    const style = box.current!.style;
    style.transition = '';
    const far = p.by > 110 || (p.by > 24 && p.by / Math.max(1, e.timeStamp - p.at) > 0.5);
    if (e.type !== 'pointerup' || !far || typed.current) style.transform = '';
    if (e.type === 'pointerup' && far) leave();
  };

  return createPortal(
    <dialog
      ref={box}
      className={`font-sans ${s.panel}`}
      data-wide={!!wide}
      data-closing={closing}
      aria-labelledby="trip-panel"
      onScroll={(e) => { e.currentTarget.dataset.scrolled = String(e.currentTarget.scrollTop > 4); }}
      onInput={() => { typed.current = true; }}
      onCancel={(e) => { if (e.target !== box.current) return; e.preventDefault(); leave(); }}
      onClick={(e) => { if (e.target === box.current) leave(); }}
    >
      <header className={s.panelHead} onPointerDown={pullStart} onPointerMove={pullMove} onPointerUp={pullEnd} onPointerCancel={pullEnd}>
        <div>
          <h2 id="trip-panel" tabIndex={-1}>{title}</h2>
          {sub && <p>{sub}</p>}
        </div>
        <button type="button" className={`no-min-touch ${s.icon}`} onClick={leave} aria-label="Close"><X /></button>
      </header>
      {asking && (
        <div className={s.discard} role="alert">
          <p>Close without saving?</p>
          <button type="button" className={s.button} onClick={() => setAsking(false)}>Keep editing</button>
          <button type="button" className={`${s.button} ${s.danger}`} onClick={close}>Close</button>
        </div>
      )}
      <div className={s.panelBody}>{children(close)}</div>
    </dialog>,
    document.body,
  );
}
