'use client';

import { memo, useLayoutEffect, useRef } from 'react';
import { Check, Mail, MailOpen, Paperclip, Reply, Sparkles, Star, Trash2 } from 'lucide-react';
import type { MailAction, MailSummary } from '@/lib/mailbox/types';
import { personName, shortDate } from './shared';
import { Avatar, Chip } from './ui';

export const QUICK_ANSWERS = [
  { label: 'Draft reply', ask: 'Write the best reply to this mail: answer everything they ask or worry about.' },
  { label: 'Ask details', ask: 'Answer what we can already answer. Then ask only for the details we still need to help them (which trip, which date, how many people, or what else this mail needs). Skip everything they already told us.' },
];

const SWIPE = 76;

export const MailRow = memo(function MailRow({ mail: m, active, picked, selecting, compact, waiting, arrived, onOpen, onPick, onAction, onQuick, onNoReply }: {
  mail: MailSummary; active: boolean; picked: boolean; selecting: boolean; compact: boolean;
  /** Shows the quick answers: this mail probably needs one. */
  waiting?: boolean;
  /** It came in while the list was open, so it makes its own room. */
  arrived?: boolean;
  onOpen: (m: MailSummary) => void; onPick: (m: MailSummary) => void; onAction: (a: MailAction, m: MailSummary) => void;
  onQuick: (m: MailSummary, ask: string) => void; onNoReply: (m: MailSummary) => void;
}) {
  const outgoing = m.folder === 'sent' || m.folder === 'drafts';
  const first = outgoing ? m.to[0] : m.from;
  const who = outgoing ? (m.to.length ? m.to.map((a) => a.name || a.address).join(', ') : 'No address yet') : personName(m.from);
  const canTrash = m.folder !== 'trash';

  // Touch: swipe right = read / unread, swipe left = trash, long press = select.
  const card = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number; dx: number; side: boolean; timer?: ReturnType<typeof setTimeout>; held: boolean } | null>(null);
  // A mail that goes away closes its gap, so the eye can follow. The action itself runs right after.
  const line = useRef<HTMLLIElement>(null);
  const leaving = useRef(false);
  useLayoutEffect(() => {
    const el = line.current;
    if (!arrived || !el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const move = el.animate([{ height: '0px', opacity: 0 }, { height: `${el.offsetHeight}px`, opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.25,.8,.3,1)' });
    return () => move.cancel();
    // Only when the row is new.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const leave = (then: () => void) => {
    const el = line.current;
    if (leaving.current) return;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { then(); return; }
    leaving.current = true;
    el.style.pointerEvents = 'none';
    const move = el.animate([{ height: `${el.offsetHeight}px`, opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 170, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards' });
    // Afterwards the row is normal again, in case it is still needed.
    setTimeout(() => { then(); requestAnimationFrame(() => { move.cancel(); el.style.pointerEvents = ''; leaving.current = false; }); }, 170);
  };
  const slide = (dx: number, smooth: boolean) => {
    const el = card.current;
    if (!el) return;
    el.style.transition = smooth ? 'transform 220ms cubic-bezier(.2,.8,.3,1)' : 'none';
    el.style.transform = dx ? `translateX(${dx}px)` : '';
    const row = el.parentElement!;
    row.dataset.side = dx > 0 ? 'right' : dx < 0 ? 'left' : '';
    // Far enough: letting go now does it.
    const far = !smooth && Math.abs(dx) > SWIPE;
    if (far && row.dataset.far !== '1') navigator.vibrate?.(8);
    row.dataset.far = far ? '1' : '';
  };
  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touch.current = { x: t.clientX, y: t.clientY, dx: 0, side: false, held: false };
    touch.current.timer = setTimeout(() => { if (touch.current) { touch.current.held = true; navigator.vibrate?.(12); onPick(m); } }, 450);
  };
  const onTouchMove = (e: React.TouchEvent) => {
    const s = touch.current;
    if (!s) return;
    const dx = e.touches[0].clientX - s.x, dy = e.touches[0].clientY - s.y;
    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) clearTimeout(s.timer);
    if (s.held || selecting) return;
    if (!s.side && Math.abs(dy) > Math.abs(dx)) return;
    if (!s.side && Math.abs(dx) > 12) s.side = true;
    if (!s.side) return;
    s.dx = Math.max(canTrash ? -130 : 0, Math.min(130, dx));
    slide(s.dx, false);
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const s = touch.current;
    clearTimeout(s?.timer);
    if (!s) return;
    if (s.held || s.side) e.preventDefault(); // no click after a swipe or long press
    if (s.side) {
      if (s.dx < -SWIPE) { slide(-(card.current?.offsetWidth || 400), true); leave(() => onAction('trash', m)); }
      else slide(0, true);
      if (s.dx > SWIPE) onAction(m.seen ? 'unread' : 'read', m);
    }
    touch.current = null;
  };

  const small = 'flex h-8 w-8 items-center justify-center rounded-lg text-mail-soft transition-colors hover:bg-mail-card hover:text-mail-ink';
  const strong = m.seen ? 'text-mail-soft' : 'font-semibold text-mail-ink';
  const dot = <span className="h-2 w-2 shrink-0 rounded-full bg-mail-accent"><span className="sr-only">Unread</span></span>;
  const facts = (
    <span className="m-off-hover flex shrink-0 items-center gap-1.5 text-mail-mute">
      {m.answered && <Reply className="h-3.5 w-3.5" aria-label="Answered" />}
      {m.hasAttachments && <Paperclip className="h-3.5 w-3.5" aria-label="Has files" />}
      <time dateTime={m.date || undefined} className={`text-xs tabular-nums ${m.seen ? '' : 'font-semibold text-mail-ink'}`}>{shortDate(m.date)}</time>
    </span>
  );
  return (
    <li ref={line} className="group/swipe relative overflow-hidden">
      <span aria-hidden className="m-touch-only absolute inset-0 hidden items-center justify-between px-5 text-[13px] font-semibold group-data-[side=left]/swipe:flex group-data-[side=left]/swipe:justify-end group-data-[side=left]/swipe:bg-mail-bad-bg group-data-[side=left]/swipe:text-mail-bad group-data-[side=right]/swipe:flex group-data-[side=right]/swipe:bg-mail-tint group-data-[side=right]/swipe:text-mail-tint-ink">
        <span className="hidden items-center gap-2 group-data-[side=right]/swipe:flex">{m.seen ? <Mail className="m-swipe h-4 w-4" /> : <MailOpen className="m-swipe h-4 w-4" />}{m.seen ? 'Unread' : 'Read'}</span>
        <span className="hidden items-center gap-2 group-data-[side=left]/swipe:flex">Trash<Trash2 className="m-swipe h-4 w-4" /></span>
      </span>
      <div ref={card} onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} onTouchCancel={() => { clearTimeout(touch.current?.timer); touch.current = null; slide(0, true); }}
        className={`m-row relative border-b border-mail-line transition-[background-color] duration-100 [-webkit-touch-callout:none] [touch-action:pan-y] ${picked ? 'bg-mail-tint' : active ? 'bg-mail-select' : 'bg-mail-card hover:bg-mail-hover'}`}>
        {active && <span aria-hidden className="m-appear absolute inset-y-0 left-0 z-10 w-[3px] bg-mail-accent" />}
        <div className="relative">
          {/* The picture of the sender is also the checkbox. */}
          <label className={`absolute left-3 z-10 flex cursor-pointer items-center justify-center ${compact ? 'top-3 h-8 w-8' : 'top-3.5 h-9 w-9'}`}>
            <input type="checkbox" checked={picked} onChange={() => onPick(m)} aria-label={`Select mail: ${m.subject || 'No subject'}`} className="peer absolute inset-0 z-10 cursor-pointer opacity-0" />
            <span aria-hidden className={`absolute inset-0 flex items-center justify-center rounded-full border-2 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-mail-accent ${picked ? 'border-mail-accent bg-mail-accent text-white' : `border-mail-edge bg-mail-card text-transparent ${selecting ? '' : 'm-on-hover'}`}`}><Check className="h-4 w-4" strokeWidth={3} /></span>
            <Avatar name={first?.name || first?.address || '?'} id={first?.address} className={`${compact ? 'h-8 w-8 text-[11px]' : 'h-9 w-9 text-xs'} ${picked || selecting ? 'invisible' : 'm-off-hover'}`} />
          </label>
          <button type="button" data-bare onClick={() => (selecting && window.matchMedia('(pointer: coarse)').matches ? onPick(m) : onOpen(m))} aria-current={active ? 'true' : undefined}
            className={`no-min-touch block w-full select-none pr-3.5 text-left focus-visible:bg-mail-hover ${compact ? 'h-[56px] pl-[54px] pt-2' : `${m.snippet ? 'h-[82px]' : 'h-[62px]'} pl-[60px] pt-2.5`}`}>
            <span className="flex items-center gap-1.5">
              {!m.seen && dot}
              <span className={`min-w-0 flex-1 truncate text-[14px] leading-5 ${m.seen ? 'font-medium text-mail-ink' : 'font-bold text-mail-ink'}`}>{outgoing && <span className="font-normal text-mail-mute">To </span>}{who}</span>
              {facts}
            </span>
            <span className={`mt-px flex items-center gap-1.5 text-[13.5px] leading-5 ${strong}`}><span className="min-w-0 flex-1 truncate">{m.subject || '(No subject)'}</span>{m.starred && <Star className="m-off-hover h-3.5 w-3.5 shrink-0 fill-mail-star text-mail-star" aria-label="Starred" />}</span>
            {!compact && m.snippet && <span className="mt-px block truncate text-[12.5px] leading-5 text-mail-mute">{m.snippet}</span>}
          </button>
          <span className={`m-on-hover absolute right-2 z-10 flex rounded-[10px] bg-inherit ${compact ? 'top-1' : 'top-1.5'} [@media(hover:none)]:hidden`}>
            <span className={`flex rounded-[10px] ${picked ? 'bg-mail-tint' : active ? 'bg-mail-select' : 'bg-mail-hover'}`}>
              <button type="button" className={small} aria-label={m.starred ? 'Remove star' : 'Add star'} data-tip={m.starred ? 'Remove star' : 'Star'} aria-pressed={m.starred} onClick={() => onAction(m.starred ? 'unstar' : 'star', m)}><Star className={`h-4 w-4 ${m.starred ? 'fill-mail-star text-mail-star' : ''}`} /></button>
              <button type="button" className={small} aria-label={m.seen ? 'Mark as unread' : 'Mark as read'} data-tip={m.seen ? 'Mark as unread' : 'Mark as read'} onClick={() => onAction(m.seen ? 'unread' : 'read', m)}>{m.seen ? <Mail className="h-4 w-4" /> : <MailOpen className="h-4 w-4" />}</button>
              {canTrash && <button type="button" className={`${small} hover:!text-mail-bad`} aria-label="Move to Trash" data-tip="Move to Trash" onClick={() => leave(() => onAction('trash', m))}><Trash2 className="h-4 w-4" /></button>}
            </span>
          </span>
        </div>
        {waiting && !selecting && !compact && (
          <div className={`m-strip flex gap-1.5 overflow-x-auto pb-2.5 pl-[60px] pr-1.5`}>
            {QUICK_ANSWERS.map((q, i) => <Chip key={q.label} icon={i === 0 ? Sparkles : undefined} onClick={() => onQuick(m, q.ask)} className="!h-7 !px-2.5 !text-xs [@media(pointer:coarse)]:!h-9">{q.label}</Chip>)}
            <Chip tip="Take it out of Needs you" onClick={() => leave(() => onNoReply(m))} className="!h-7 !border-transparent !px-2 !text-xs [@media(pointer:coarse)]:!h-9">No reply</Chip>
          </div>
        )}
      </div>
    </li>
  );
});
