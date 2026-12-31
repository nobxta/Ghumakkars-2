'use client';

import { memo, useLayoutEffect, useMemo, useRef } from 'react';
import { Check } from 'lucide-react';
import { fillVariables, MAIL_DESIGNS, renderDesign } from '@/lib/mailbox/designs';
import type { MailDesign } from '@/lib/mailbox/types';

const SAMPLE: Record<string, string> = { name: 'Amit', booking_id: '3F9A21C7', trip_name: 'Manali group trip', trip_date: '16 January 2027', travellers: '2', amount_total: '₹17,998', amount_paid: '₹5,000', amount_due: '₹12,998' };
const TITLE: Record<MailDesign, string> = {
  brand: 'About your trip', logo: 'About your trip', postcard: 'Greetings from the hills', night: 'Your winter trip', plain: 'About your trip', booking: 'Your booking is confirmed', itinerary: 'Manali, 5 days', offer: 'Save on your winter trip', support: 'Re: Your question', payment: 'Payment for your trip', newsletter: 'New trips this winter',
};
const TEXT = '<p>Hi Amit,</p><p>Thank you for your message. Your seat is reserved, and we will send the pickup details one day before.</p><p>See you soon,<br>Team Ghumakkars</p>';
const PAGE = 640;

/** A small live picture of the design, drawn by the same code that builds the real mail. */
const Thumbnail = memo(function Thumbnail({ id }: { id: MailDesign }) {
  const doc = useMemo(() => {
    const starter = MAIL_DESIGNS.find((d) => d.id === id)?.starter;
    const html = renderDesign(id, { html: starter ? fillVariables(starter, SAMPLE, true) : TEXT, text: '', subject: TITLE[id] });
    const page = html.replace(/<\/head>/i, '<style>html{overflow:hidden}</style></head>');
    return id === 'plain' ? `<!doctype html><body style="margin:0;padding:36px;background:#fff;zoom:1.5">${page}` : page;
  }, [id]);
  return (
    <span aria-hidden className="block overflow-hidden rounded-lg border border-mail-line bg-white" style={{ aspectRatio: '168 / 148' }}>
      <iframe title="" tabIndex={-1} loading="lazy" sandbox="" srcDoc={doc} className="pointer-events-none block origin-top-left border-0" style={{ width: PAGE, height: 580, transform: `scale(calc(var(--card) / ${PAGE}))`, colorScheme: 'light' }} />
    </span>
  );
});

export function DesignPicker({ design, onChoose }: { design: MailDesign; onChoose: (d: MailDesign) => void }) {
  // On phones the designs are one long row: it opens at the chosen one.
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current, on = el?.querySelector<HTMLElement>('[aria-checked="true"]');
    if (el && on) el.scrollLeft = on.offsetLeft - el.offsetLeft - (el.clientWidth - on.offsetWidth) / 2;
  }, []);
  return (
    <div ref={box} role="radiogroup" aria-label="Design of the mail" className="m-strip flex gap-3 [--card:142] md:[--card:168] overflow-x-auto border-b border-mail-line bg-mail-sunk p-4 md:grid md:grid-cols-[repeat(auto-fill,168px)] md:justify-between">
      {MAIL_DESIGNS.map((d) => {
        const on = d.id === design;
        return (
          <button key={d.id} type="button" role="radio" aria-checked={on} onClick={() => onChoose(d.id)} className="no-min-touch relative shrink-0 self-start rounded-xl text-left" style={{ width: 'calc(var(--card) * 1px)' }}>
            <span className={`relative block rounded-[10px] ring-2 transition-shadow ${on ? 'ring-mail-accent' : 'ring-transparent hover:ring-mail-edge'}`}>
              <Thumbnail id={d.id} />
              {on && <span aria-hidden className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-mail-accent text-white"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>}
            </span>
            <span className="mt-1.5 block text-[13px] font-semibold leading-tight text-mail-ink">{d.name}</span>
            <span className="mt-0.5 block text-xs leading-snug text-mail-mute">{d.use}</span>
          </button>
        );
      })}
    </div>
  );
}
