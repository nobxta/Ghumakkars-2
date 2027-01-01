'use client';

import { useLayoutEffect, useRef } from 'react';
import s from './b2b.module.css';

/** "Are you sure?" in the panel's own look. Put it on the page while the question is open. */
export default function Ask({ title, text, yes, wait, no = 'Keep it', busy, error, onYes, onNo }: {
  title: string; text: string; yes: string; wait: string; no?: string; busy: boolean; error?: string; onYes: () => void; onNo: () => void;
}) {
  const box = useRef<HTMLDialogElement>(null);
  // Before the box leaves the page, so the browser can give the focus back
  useLayoutEffect(() => {
    const dialog = box.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);
  const leave = () => { if (!busy) onNo(); };
  return (
    <dialog ref={box} className={s.ask} aria-labelledby="ask-title"
      onCancel={(e) => { e.preventDefault(); leave(); }} onClick={(e) => { if (e.target === box.current) leave(); }}>
      <div>
        <h2 id="ask-title">{title}</h2>
        <p>{text}</p>
        {error && <p role="alert" className={s.problem}>{error}</p>}
        <div>
          <button type="button" onClick={leave} disabled={busy} autoFocus className="btn btn-secondary">{no}</button>
          <button type="button" onClick={onYes} disabled={busy} className={`btn ${s.danger}`}>{busy ? wait : yes}</button>
        </div>
      </div>
    </dialog>
  );
}
