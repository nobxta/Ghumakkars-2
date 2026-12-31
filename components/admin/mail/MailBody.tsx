'use client';

import { useState } from 'react';
import { Check, Download, Eye, File, FileText, ImageOff } from 'lucide-react';
import { useAdminTheme } from '@/components/admin/AdminTheme';
import type { MailDetail } from '@/lib/mailbox/types';
import { MailFrame } from './MailFrame';
import { fileSize } from './shared';

/**
 * A mail as the sender designed it, with its files. Pictures from the internet
 * load right away; only in Spam they wait for a click, because loading them
 * tells the sender that this address is read.
 */
export function MailBody({ mail, original }: { mail: MailDetail; /** Show it on its own light paper, also in dark mode. */ original?: boolean }) {
  const [pictures, setPictures] = useState(mail.folder !== 'junk');
  // The mail and its files show up together, when their size is known.
  const [shown, setShown] = useState(false);
  const [chosen, setChosen] = useState<Set<number>>(new Set());
  const dark = useAdminTheme().theme === 'dark' && !original;
  const url = (index: number) => `/api/admin/mail/attachment?folder=${mail.folder}&uid=${mail.uid}&index=${index}`;

  /** One after another, or the browser keeps only the last one. */
  const downloadChosen = () => Array.from(chosen).forEach((index, i) => setTimeout(() => {
    const a = document.createElement('a');
    a.href = url(index);
    a.download = '';
    a.click();
  }, i * 400));

  return (
    <div className={`transition-opacity duration-200 ${shown ? '' : 'opacity-0'}`}>
      {!pictures && mail.html && (
        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-mail-sunk px-3 py-2 text-[13px] text-mail-soft">
          <ImageOff className="h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1">Pictures are hidden in Spam.</span>
          <button type="button" onClick={() => setPictures(true)} data-tip="The sender may then see that you opened this mail" className="min-h-[32px] font-semibold text-mail-tint-ink hover:underline">Show pictures</button>
        </div>
      )}
      <div className={`overflow-hidden rounded-2xl border border-mail-line ${mail.html ? '' : 'p-4'}`} style={{ background: dark ? 'var(--m-card)' : '#ffffff' }}>
        <MailFrame key={dark ? 'dark' : 'light'} html={mail.html} text={mail.text} remote={pictures} dark={dark} onReady={() => setShown(true)} />
      </div>
      {mail.attachments.length > 0 && (
        <section aria-label="Attached files" className="mt-5">
          <div className="mb-2 flex min-h-[32px] items-center justify-between gap-3">
            <h3 className="text-[13px] font-semibold text-mail-soft">{mail.attachments.length} file{mail.attachments.length > 1 ? 's' : ''}, {fileSize(mail.attachments.reduce((n, a) => n + a.size, 0))}</h3>
            {chosen.size > 0 && <button type="button" onClick={downloadChosen} className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-semibold text-mail-tint-ink hover:bg-mail-hover"><Download className="h-4 w-4" /> Download {chosen.size}</button>}
          </div>
          <ul className="grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(min(100%,240px),1fr))]">
            {mail.attachments.map((a) => {
              const picture = /^image\/(png|jpeg|gif|webp)$/i.test(a.type);
              const viewable = picture || /^application\/pdf$/i.test(a.type);
              const Icon = /pdf|text|word/.test(a.type) ? FileText : File;
              const on = chosen.has(a.index);
              return (
                <li key={a.index} data-on={on || undefined} className={`m-file flex min-w-0 items-center gap-3 rounded-xl border p-2 transition-colors ${on ? 'border-mail-accent bg-mail-tint' : 'border-mail-line bg-mail-card'}`}>
                  <label className="relative flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg bg-mail-sunk text-mail-soft">
                    <input type="checkbox" checked={on} onChange={() => setChosen((c) => { const n = new Set(c); if (!n.delete(a.index)) n.add(a.index); return n; })} aria-label={`Choose ${a.name}`} className="peer absolute inset-0 z-10 cursor-pointer opacity-0" />
                    {picture && pictures
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={`${url(a.index)}&view=1`} alt="" loading="lazy" className="h-full w-full object-cover" />
                      : <Icon className="h-5 w-5" />}
                    <span aria-hidden className={`m-tick absolute bottom-1 right-1 flex h-[18px] w-[18px] items-center justify-center rounded-[5px] border peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-mail-accent ${on ? 'border-mail-accent bg-mail-accent text-white' : 'border-mail-edge bg-mail-card text-transparent'}`}><Check className="h-3 w-3" strokeWidth={3.5} /></span>
                  </label>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-mail-ink" title={a.name}>{a.name}</span>
                    <span className="block text-xs text-mail-mute">{fileSize(a.size)}</span>
                  </span>
                  {viewable && <a href={`${url(a.index)}&view=1`} target="_blank" rel="noopener noreferrer" aria-label={`View ${a.name}`} data-tip="View" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-mail-soft hover:bg-mail-select hover:text-mail-ink"><Eye className="h-4 w-4" /></a>}
                  <a href={url(a.index)} aria-label={`Download ${a.name}`} data-tip="Download" className="-ml-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-mail-soft hover:bg-mail-select hover:text-mail-ink"><Download className="h-4 w-4" /></a>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
