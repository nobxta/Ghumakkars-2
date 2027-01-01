'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import CopyButton from '@/components/b2b/CopyButton';
import { send, type B2BSeller } from './types';
import s from './desk.module.css';

export type LinkFor = { kind: 'invite' } | { kind: 'reset'; seller: B2BSeller };

/** Makes an invite or new-password link and shows it once, ready to send. */
export default function LinkDialog({ target, onClose }: { target: LinkFor; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const [note, setNote] = useState('');
  const [link, setLink] = useState<{ url: string; days: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const seller = target.kind === 'reset' ? target.seller : null;

  useLayoutEffect(() => {
    const el = box.current;
    if (el && !el.open) el.showModal();
  }, []);

  const make = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      setLink(await send('POST', '/api/admin/b2b/links', seller ? { kind: 'reset', account_id: seller.id } : { kind: 'invite', note }));
    } catch (err: any) {
      setError(err.message);
    }
    setBusy(false);
  };
  const close = () => box.current?.close();
  const message = link && (seller
    ? `Hi ${seller.first_name}, set a new password for your Ghumakkars seller account here: ${link.url}`
    : `Hi, create your Ghumakkars seller account here: ${link.url}`);

  return (
    <dialog ref={box} onClose={onClose} className={s.ask} aria-labelledby="link-title">
      <form onSubmit={make}>
        <h2 id="link-title">{link ? 'Send this link now' : seller ? `New password for ${seller.company}` : 'Invite a seller'}</h2>
        {link ? (
          <>
            <p>It works once, for {link.days === 1 ? '24 hours' : `${link.days} days`}, and can’t be shown again.</p>
            <p className={s.url}>{link.url}</p>
            <div className={s.answers}>
              <CopyButton text={link.url} label="Copy link" className="btn btn-secondary" />
              <a className="btn btn-primary" target="_blank" rel="noopener noreferrer" href={`https://wa.me/${seller ? `91${seller.phone}` : ''}?text=${encodeURIComponent(message!)}`}><MessageCircle aria-hidden />WhatsApp</a>
            </div>
            <button type="button" onClick={close} className={s.plain}>Done</button>
          </>
        ) : (
          <>
            {seller ? <p>You get a link to send to {seller.first_name}. Their old password keeps working until they set a new one.</p> : (
              <>
                <p>You get a link to send them. They fill in their details and can log in.</p>
                <label htmlFor="b2b-note" className="field-label mt-4">Who is it for? (only you see this)</label>
                <input id="b2b-note" className="field" value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} />
              </>
            )}
            {error && <p role="alert" className={s.problem}>{error}</p>}
            <div className={s.answers}>
              <button type="button" onClick={close} disabled={busy} className="btn btn-secondary">Not now</button>
              <button type="submit" disabled={busy} className="btn btn-primary">{busy ? 'Making…' : 'Make link'}</button>
            </div>
          </>
        )}
      </form>
    </dialog>
  );
}
