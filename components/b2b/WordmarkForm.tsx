'use client';

import { useRef, useState } from 'react';
import { FileText, QrCode, Upload, X } from 'lucide-react';
import BrandWordmark from '@/components/BrandWordmark';
import { useSave } from './useSave';
import s from './b2b.module.css';

/** The seller's wordmark, shown the way it lands on the ticket. */
export default function WordmarkForm({ initial, initialColour, company }: { initial: string | null; initialColour: number[]; company: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [mark, setMark] = useState(initial);
  const [colour, setColour] = useState(initialColour);
  const [saved, setSaved] = useState(false);
  const [over, setOver] = useState(false);
  const { busy, error, save } = useSave();

  const send = async (file?: File) => {
    if (!file || busy) return;
    setSaved(false);
    const body = new FormData();
    body.append('file', file);
    const data = await save('wordmark', 'POST', '/api/b2b/wordmark', body);
    if (input.current) input.current.value = ''; // so the same file can be tried again
    if (!data) return;
    setMark(data.wordmark);
    setColour(data.colour);
    setSaved(true);
  };

  return (
    <div className={s.card}>
      <div className={s.desk} data-over={over || undefined}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); send(e.dataTransfer.files[0]); }}>
        <div className={s.paper} role="img" aria-label={`The top of a ticket, with Ghumakkars and ${company} side by side`}>
          <div className={s.pair}>
            <BrandWordmark className={s.ours} />
            <X aria-hidden />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {mark ? <img src={mark} alt="" /> : <b>{company}</b>}
          </div>
          <div className={s.band}>
            <div><i style={{ width: '24%' }} /><i style={{ width: '72%', height: 13 }} /><i style={{ width: '44%' }} /></div>
            <div style={{ background: `rgb(${colour.join(' ')})` }}><QrCode aria-hidden strokeWidth={1.75} /></div>
          </div>
        </div>
      </div>
      <div className={s.upload}>
        <p>A wide logo in dark or bright colours, on a clear or white background. PNG, JPG, WebP or SVG, up to 4 MB.{!mark && ' Until then, your company name is used.'}</p>
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => send(e.target.files?.[0])} />
        <div>
          <button type="button" onClick={() => input.current?.click()} disabled={!!busy} className={`btn ${mark ? 'btn-secondary' : 'btn-primary'}`}>
            <Upload aria-hidden />{busy ? 'Uploading…' : mark ? 'Change wordmark' : 'Upload wordmark'}
          </button>
          <a href="/api/b2b/wordmark/ticket" target="_blank" rel="noopener" className="btn btn-secondary"><FileText aria-hidden />Test ticket</a>
        </div>
      </div>
      <div aria-live="polite">{error ? <p className={s.problem}>{error}</p> : saved && <p className={s.fine}>Saved. It is on all your tickets now.</p>}</div>
    </div>
  );
}
