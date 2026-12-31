'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { MailSummary } from '@/lib/mailbox/types';
import { mailKey, personName, shortDate } from './shared';
import { Avatar } from './ui';

type Phase = 'stack' | 'opening' | 'list' | 'closing';
const EASE = 'cubic-bezier(.2,.85,.25,1)';
const STEP = 26, FLY = 380, FOLD = 260;
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Mails as one stack of cards. A click expands it into the normal mail rows,
 * and closing gathers them again. `fixed` keeps the rows open.
 */
export function MailStack({ rows, open, fixed, onOpen, children }: {
  rows: MailSummary[]; open: boolean; fixed?: boolean; onOpen: () => void; children: (m: MailSummary) => React.ReactNode;
}) {
  const want = open || !!fixed;
  const [phase, setPhase] = useState<Phase>(want ? 'list' : 'stack');
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const stack = useRef<HTMLButtonElement>(null);
  const moving = phase === 'opening' || phase === 'closing';

  useLayoutEffect(() => {
    const quick = fixed || still();
    if (want && (phase === 'stack' || phase === 'closing')) setPhase(quick ? 'list' : 'opening');
    if (!want && (phase === 'list' || phase === 'opening')) setPhase(quick ? 'stack' : 'closing');
  }, [want, fixed, phase]);

  useLayoutEffect(() => {
    if (!moving || !box.current || !list.current || !stack.current) return;
    const el = box.current, opening = phase === 'opening';
    const scroller = el.closest<HTMLElement>('.m-scroll');
    const hadFocus = el.contains(document.activeElement) || document.activeElement === document.body;
    const running: Animation[] = [];
    const run = (node: Element, frames: Keyframe[], options: KeyframeAnimationOptions) => running.push(node.animate(frames, { fill: 'both', easing: EASE, ...options }));

    // Closing far down the list: the page goes to the stack, and the rows on screen start from where they are.
    let shift = 0;
    const top = el.parentElement?.offsetTop ?? 0;
    if (!opening && scroller && scroller.scrollTop > top) {
      const before = scroller.scrollTop;
      scroller.scrollTop = top;
      shift = scroller.scrollTop - before;
    }

    const area = el.getBoundingClientRect(), pile = stack.current.getBoundingClientRect();
    const view = scroller?.clientHeight ?? 800;
    let last = 0;
    Array.from(list.current.children).forEach((node, i) => {
      const r = node.getBoundingClientRect();
      const seen = r.top - area.top + shift;
      if (seen > view || seen + r.height < 0) { if (!opening) run(node, [{ opacity: 0 }, { opacity: 0 }], { duration: 1 }); return; }
      // In the stack a row is as wide as the top card, and the next ones peek out below it.
      const deep = Math.min(i, 2);
      const piled = `translateY(${pile.top + 12 + deep * 8 - r.top}px) scale(${(r.width - 24 - deep * 20) / r.width}, 1)`;
      if (opening) {
        const delay = Math.min(i, 9) * STEP;
        last = Math.max(last, delay);
        run(node, [{ transform: piled, opacity: 0 }, { opacity: 1, offset: 0.3 }, { transform: 'none', opacity: 1 }], { duration: FLY, delay });
      } else run(node, [{ transform: `translateY(${shift}px)`, opacity: 1 }, { opacity: 1, offset: 0.55 }, { transform: piled, opacity: 0 }], { duration: FOLD });
    });

    // Only the part on screen has to grow; the rest is below the edge anyway.
    const small = `${pile.height}px`, tall = `${Math.min(el.scrollHeight, view)}px`;
    el.style.overflow = 'hidden';
    run(el, opening ? [{ height: small }, { height: tall }] : [{ height: tall }, { height: small }], { duration: opening ? FLY : FOLD });
    run(stack.current, opening ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 0, offset: 0.45 }, { opacity: 1 }], { duration: opening ? 170 : FOLD });

    const timer = setTimeout(() => {
      setPhase(opening ? 'list' : 'stack');
      if (hadFocus) requestAnimationFrame(() => (opening ? list.current?.querySelector<HTMLElement>('button') : stack.current)?.focus({ preventScroll: true }));
    }, opening ? FLY + last : FOLD);
    return () => { clearTimeout(timer); running.forEach((a) => a.cancel()); el.style.overflow = ''; };
  }, [phase, moving]);

  const first = rows[0];
  const others = rows.slice(1, 5);
  const unread = rows.filter((m) => !m.seen).length;
  return (
    <div ref={box} className="relative isolate bg-mail-bg">
      {phase !== 'stack' && (
        <ul ref={list} className="m-rows">
          {rows.map((m, i) => <div key={mailKey(m)} id={`mail-${mailKey(m)}`} role="presentation" className="relative scroll-mt-9" style={moving ? { zIndex: rows.length - i, transformOrigin: 'top' } : undefined}>{children(m)}</div>)}
        </ul>
      )}
      {phase !== 'list' && (
        <button ref={stack} type="button" data-bare aria-expanded={want} aria-label={`Open ${rows.length} mails that need you. Newest: ${personName(first.from)}, ${first.subject || 'No subject'}`}
          onClick={onOpen} tabIndex={moving ? -1 : undefined}
          className={`m-stack group/stack block w-full border-b border-mail-line px-3 pb-[30px] pt-3 text-left ${moving ? 'pointer-events-none absolute inset-x-0 top-0 z-[60]' : 'relative'}`}>
          <span className="relative block">
            {rows.length > 2 && <span aria-hidden className="m-layer absolute inset-x-5 bottom-0 h-12 translate-y-[16px] rounded-2xl border border-mail-edge bg-mail-sunk group-hover/stack:translate-y-[21px]" />}
            <span aria-hidden className="m-layer absolute inset-x-2.5 bottom-0 h-12 translate-y-[8px] rounded-2xl border border-mail-edge bg-mail-card group-hover/stack:translate-y-[11px]" />
            <span className="m-top relative block rounded-2xl border border-mail-edge bg-mail-card p-3 shadow-[var(--m-shadow)]">
              <span className="flex gap-3">
                <Avatar name={first.from?.name || first.from?.address || '?'} id={first.from?.address} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    {!first.seen && <span className="h-2 w-2 shrink-0 rounded-full bg-mail-accent" />}
                    <span className={`min-w-0 flex-1 truncate text-[14px] leading-5 text-mail-ink ${first.seen ? 'font-medium' : 'font-bold'}`}>{personName(first.from)}</span>
                    <span className="shrink-0 text-xs tabular-nums text-mail-mute">{shortDate(first.date)}</span>
                  </span>
                  <span className={`mt-px block truncate text-[13.5px] leading-5 ${first.seen ? 'text-mail-soft' : 'font-semibold text-mail-ink'}`}>{first.subject || '(No subject)'}</span>
                  {first.snippet && <span className="mt-px block truncate text-[12.5px] leading-5 text-mail-mute">{first.snippet}</span>}
                </span>
              </span>
              <span className="mt-2.5 flex items-center gap-2.5 border-t border-mail-line pt-2.5 text-[12.5px] font-medium text-mail-soft">
                <span className="flex -space-x-1.5">{others.map((m) => <Avatar key={mailKey(m)} name={m.from?.name || m.from?.address || '?'} id={m.from?.address} className="h-6 w-6 text-[9px] ring-2 ring-mail-card" />)}</span>
                <span className="min-w-0 flex-1 truncate">{rows.length - 1} more{unread > 0 && <span className="text-mail-tint-ink">, {unread} unread</span>}</span>
                <span className="inline-flex shrink-0 items-center gap-1 text-mail-ink">Open <ChevronDown className="h-4 w-4 transition-transform group-hover/stack:translate-y-0.5" /></span>
              </span>
            </span>
          </span>
        </button>
      )}
    </div>
  );
}
