'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, AtSign, CheckCheck, ChevronUp, Inbox, ListChecks, Loader2, Mail, MailOpen, MoreHorizontal, RefreshCw, Rows2, Rows3, Search, SearchX, SlidersHorizontal, Sparkles, Star, Trash2, X } from 'lucide-react';
import type { MailAction, MailFolder, MailList, MailSummary } from '@/lib/mailbox/types';
import type { Filter } from './MailboxView';
import { MailRow } from './MailRow';
import { MailStack } from './MailStack';
import { MailRowsSkeleton } from './MailSkeleton';
import { UrgentCard } from './UrgentCard';
import { FOLDER_ICON } from './FolderPane';
import { PhoneFilters, SHOW_LABEL, type Show } from './PhoneParts';
import { FOLDER_LABEL, mailKey } from './shared';
import { Chip, Grow, IconButton, Menu } from './ui';

export interface MailGroup { title: string; rows: MailSummary[]; waiting?: boolean }

const MIN = 320, MAX = 520;

export function MailListPane(p: {
  folder: MailFolder; groups: MailGroup[]; data: MailList | null; count: number; waitingCount: number;
  loading: boolean; error: string; showRows: boolean;
  /** The mails on screen are from before the last choice; the right ones are on their way. */
  stale: boolean; filtered: boolean;
  typed: string; setTyped: (v: string) => void;
  address: string; addresses: string[]; setAddress: (a: string) => void;
  filter: Filter; setFilter: (f: Filter) => void;
  priority: boolean; setPriority: (v: boolean) => void;
  compact: boolean; setCompact: (v: boolean) => void;
  picked: Set<number>; setPicked: (p: Set<number>) => void;
  openUid: number | null; phone: boolean;
  resizable: boolean; width: number; setWidth: (n: number) => void;
  onReload: () => void; onOlder: () => void; stackOpen: boolean; setStackOpen: (v: boolean) => void; onClear: () => void;
  onOpen: (m: MailSummary) => void; onPick: (m: MailSummary) => void; onAct: (a: MailAction, uids: number[]) => void;
  onQuick: (m: MailSummary, ask: string) => void; onNoReply: (m: MailSummary) => void; onAsk: (ask: string) => void;
}) {
  const { folder, groups, phone, typed } = p;
  const rows = groups.flatMap((g) => g.rows);
  const chosen = rows.filter((m) => p.picked.has(m.uid));
  const ids = chosen.map((m) => m.uid);
  const selecting = chosen.length > 0;
  const ask = typed.trim();
  // Nothing is selected out of sight: selecting all also opens the stack.
  const selectAll = () => { p.setStackOpen(true); p.setPicked(new Set(rows.map((m) => m.uid))); };
  const listed = [folder, p.address, p.filter, p.priority].join('|');
  // The newest mail that was on screen: anything after it has just arrived and slides in.
  const top = useRef({ list: '', uid: 0 });
  useEffect(() => { top.current = p.stale || !rows.length ? { list: '', uid: 0 } : { list: listed, uid: Math.max(top.current.list === listed ? top.current.uid : 0, ...rows.map((m) => m.uid)) }; });
  const row = (m: MailSummary, waiting?: boolean) => (
    <MailRow mail={m} active={m.uid === p.openUid} picked={p.picked.has(m.uid)} selecting={selecting} compact={p.compact} waiting={waiting} arrived={!!top.current.uid && top.current.list === listed && m.uid > top.current.uid}
      onOpen={p.onOpen} onPick={p.onPick} onAction={(a, x) => p.onAct(a, [x.uid])} onQuick={p.onQuick} onNoReply={p.onNoReply} />
  );

  // Pull down to check for new mail.
  const scroller = useRef<HTMLDivElement>(null);
  const pullStart = useRef<number | null>(null);
  const [pull, setPull] = useState(0);

  // Another folder or filter starts at the top. Coming back from a wide mail, the list is still at that mail.
  const before = useRef(listed);
  useEffect(() => {
    if (before.current !== listed) { before.current = listed; if (scroller.current) scroller.current.scrollTop = 0; }
    else if (p.openUid) document.getElementById(`mail-${folder}-${p.openUid}`)?.scrollIntoView({ block: 'center' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listed]);

  // The line between list and mail can be dragged, or moved with the arrow keys.
  const pane = useRef<HTMLElement>(null);
  const drag = (e: React.PointerEvent<HTMLDivElement>) => {
    const root = pane.current?.closest<HTMLElement>('.gk-mail');
    const left = pane.current?.getBoundingClientRect().left || 0;
    if (!root) return;
    e.preventDefault();
    const line = e.currentTarget;
    line.setPointerCapture(e.pointerId);
    let width = p.width;
    const move = (ev: PointerEvent) => { width = Math.round(Math.min(MAX, Math.max(MIN, ev.clientX - left))); root.style.setProperty('--list', `${width}px`); };
    const up = () => { line.removeEventListener('pointermove', move); line.removeEventListener('pointerup', up); line.removeEventListener('pointercancel', up); p.setWidth(width); };
    line.addEventListener('pointermove', move);
    line.addEventListener('pointerup', up);
    line.addEventListener('pointercancel', up);
  };

  const Empty = p.priority ? CheckCheck : p.filtered ? SearchX : FOLDER_ICON[folder];

  // Phone: one row with search and one button. What is filtered stays visible above it.
  const [filters, setFilters] = useState(false);
  const show: Show = p.priority ? 'waiting' : p.filter || 'all';
  const setShow = (s: Show) => { p.setPriority(s === 'waiting'); p.setFilter(s === 'unread' || s === 'starred' ? s : ''); };
  const active = [
    ...(show !== 'all' ? [{ label: SHOW_LABEL[show], clear: () => setShow('all') }] : []),
    ...(p.address ? [{ label: `${p.address.split('@')[0]}@`, clear: () => p.setAddress('') }] : []),
  ];

  // Below the search field on wide screens, above it on phones: the field itself never moves while typing.
  const askAi = (
    <Grow show={ask.length > 2}>
      <button type="button" onClick={() => p.onAsk(ask)} className={`flex min-h-[40px] w-full items-center gap-2.5 rounded-xl bg-mail-tint px-3 py-2 text-left text-[13px] text-mail-tint-ink transition-opacity hover:opacity-85 ${phone ? 'mb-2' : 'mt-2'}`}>
        <Sparkles className="h-4 w-4 shrink-0" /><span className="min-w-0 flex-1 truncate">Ask AI to write: <strong className="font-semibold">{ask}</strong></span>
      </button>
    </Grow>
  );

  const controls = (
    <div className={`shrink-0 bg-mail-card px-3 ${phone ? 'border-t border-mail-line pb-2 pt-2.5' : 'border-b border-mail-line pb-2.5 pt-3'}`}>
      {phone && askAi}
      {phone && (
        <Grow show={!selecting && active.length > 0}>
        <div className="flex flex-wrap items-center gap-2 pb-2">
          {active.map((f) => <button key={f.label} type="button" onClick={f.clear} aria-label={`Remove filter: ${f.label}`} className="m-press inline-flex h-9 items-center gap-1.5 rounded-full bg-mail-tint pl-3.5 pr-2.5 text-[13px] font-medium text-mail-tint-ink">{f.label}<X className="h-4 w-4" /></button>)}
        </div>
        </Grow>
      )}
      {!(phone && selecting) && <div className="flex items-center gap-2">
      <div className="relative min-w-0 flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mail-mute" />
        <input id="mail-search" type="text" enterKeyHint="search" autoComplete="off" aria-label="Search mails or ask AI" placeholder="Search or ask AI…" value={typed} onChange={(e) => p.setTyped(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); if (typed) p.setTyped(''); else e.currentTarget.blur(); } }}
          className="h-10 w-full rounded-xl border border-transparent bg-mail-sunk pl-9 pr-[76px] text-base max-md:h-11 max-md:rounded-full max-md:border-mail-line max-md:pl-10 max-md:pr-11 text-mail-ink outline-none transition-colors placeholder:text-mail-mute focus:border-mail-accent focus:bg-mail-card md:text-sm" />
        <span className="absolute inset-y-0 right-0.5 flex items-center">
          {typed && <IconButton label="Clear search" icon={X} onClick={() => p.setTyped('')} className="!h-9 !w-8" iconClass="!h-4 !w-4" />}
          {!phone && <IconButton label="Check for new mail" icon={RefreshCw} onClick={p.onReload} className="!h-9 !w-9 hover:!bg-transparent" iconClass={`!h-4 !w-4 ${p.loading ? 'animate-spin' : ''}`} />}
        </span>
      </div>
      {phone && (
        <button type="button" onClick={() => setFilters(true)} aria-haspopup="dialog" aria-expanded={filters} aria-label={active.length ? `Filter mails, ${active.length} on` : 'Filter mails'} className={`m-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full border ${active.length ? 'border-transparent bg-mail-tint text-mail-tint-ink' : 'border-mail-line bg-mail-sunk text-mail-soft'}`}>
          <SlidersHorizontal className="h-[18px] w-[18px]" strokeWidth={1.9} />
        </button>
      )}
      </div>}
      {!phone && askAi}
      {selecting ? (
        <div className="m-appear -mx-1 flex h-8 items-center md:mt-2 gap-0.5 [@media(pointer:coarse)]:h-11" role="toolbar" aria-label="Selected mails">
          <span className="mr-auto pl-1.5 text-[13px] font-semibold tabular-nums">{chosen.length} selected</span>
          <IconButton label={chosen.length === rows.length ? 'Select none' : 'Select all'} icon={CheckCheck} onClick={() => (chosen.length === rows.length ? p.setPicked(new Set()) : selectAll())} />
          <IconButton label={chosen.some((m) => !m.seen) ? 'Mark as read' : 'Mark as unread'} icon={chosen.some((m) => !m.seen) ? MailOpen : Mail} onClick={() => p.onAct(chosen.some((m) => !m.seen) ? 'read' : 'unread', ids)} />
          {(folder === 'trash' || folder === 'junk') && <IconButton label="Move to Inbox" icon={Inbox} onClick={() => p.onAct('inbox', ids)} />}
          {folder !== 'trash' && <IconButton label="Move to Trash" icon={Trash2} danger onClick={() => p.onAct('trash', ids)} />}
          <IconButton label="Clear selection" icon={X} onClick={() => p.setPicked(new Set())} />
        </div>
      ) : !phone && (
        <div className="m-appear mt-2 flex items-center gap-1">
        <div className="m-strip m-fade flex h-8 min-w-0 flex-1 items-center gap-1.5 overflow-x-auto [@media(pointer:coarse)]:h-10">
          {/* The wide folder column already lists the addresses. */}
          {!p.resizable && <Menu label="Show mails for" width={250} items={['', ...p.addresses].map((a) => ({ label: a || 'All addresses', icon: a ? AtSign : Mail, on: p.address === a, onClick: () => p.setAddress(a) }))}
            trigger={({ onClick, open }) => <Chip onClick={onClick} on={!!p.address} icon={SlidersHorizontal} aria-haspopup="menu" aria-expanded={open} aria-label={`Address: ${p.address || 'all'}`} className="max-w-[170px]"><span className="truncate">{p.address ? `${p.address.split('@')[0]}@` : 'All addresses'}</span></Chip>} />}
          <Chip on={p.filter === 'unread'} onClick={() => p.setFilter(p.filter === 'unread' ? '' : 'unread')}>Unread</Chip>
          <Chip on={p.filter === 'starred'} onClick={() => p.setFilter(p.filter === 'starred' ? '' : 'starred')}>Starred</Chip>
          </div>
          <Menu label="List options" align="right" width={210} items={[
            { label: 'Comfortable rows', icon: Rows2, on: !p.compact, onClick: () => p.setCompact(false) },
            { label: 'Compact rows', icon: Rows3, on: p.compact, onClick: () => p.setCompact(true) },
            { label: 'Select all mails', icon: ListChecks, line: true, disabled: !rows.length, onClick: selectAll },
          ]} trigger={({ onClick }) => <IconButton label="List options" icon={MoreHorizontal} onClick={onClick} className="!h-8 !w-8 [@media(pointer:coarse)]:!h-10 [@media(pointer:coarse)]:!w-10" />} />
        </div>
      )}
    </div>
  );

  return (
    <section ref={pane} aria-label={FOLDER_LABEL[folder]} className={`relative flex min-h-0 min-w-0 flex-col bg-mail-card ${phone ? '' : 'border-r border-mail-line'}`}>
      {!phone && controls}
      <div ref={scroller} className="m-scroll relative min-h-0 flex-1 overflow-y-auto"
        onTouchStart={(e) => { pullStart.current = scroller.current && scroller.current.scrollTop <= 0 ? e.touches[0].clientY : null; }}
        onTouchMove={(e) => { if (pullStart.current !== null) setPull(Math.max(0, Math.min(84, (e.touches[0].clientY - pullStart.current) * 0.45))); }}
        onTouchEnd={() => { if (pull > 56) p.onReload(); setPull(0); pullStart.current = null; }}>
        {pull > 6 && <div aria-hidden className="flex items-center justify-center gap-2 overflow-hidden text-[13px] text-mail-mute" style={{ height: pull }}><RefreshCw className="h-4 w-4" style={{ transform: `rotate(${pull * 4}deg)` }} />{pull > 56 ? 'Let go to check' : 'Pull to check'}</div>}
        {folder === 'inbox' && !p.filtered && !p.priority && <UrgentCard />}
        {p.error && !p.loading ? (
          <div className="px-6 py-16 text-center">
            <AlertCircle className="mx-auto mb-3 h-7 w-7 text-mail-bad" />
            <p className="text-sm text-mail-soft">{p.error}</p>
            <button type="button" onClick={p.onReload} className="mt-3 h-10 rounded-xl px-4 text-sm font-semibold text-mail-tint-ink hover:bg-mail-hover">Try again</button>
          </div>
        ) : !p.showRows ? <MailRowsSkeleton compact={p.compact} /> : rows.length === 0 ? (
          <div className="m-in px-8 py-16 text-center text-sm leading-relaxed text-mail-soft">
            <Empty aria-hidden className="mx-auto mb-3 h-7 w-7 text-mail-mute" strokeWidth={1.6} />
            {p.priority ? 'No mail is waiting for your answer.' : p.filtered ? 'No mails match this search.' : folder === 'drafts' ? 'No drafts. A mail you close before sending is kept here.' : `Nothing in ${FOLDER_LABEL[folder]}.`}
            {p.filtered && <button type="button" onClick={p.onClear} className="mx-auto mt-3 block h-10 rounded-xl px-4 font-semibold text-mail-tint-ink hover:bg-mail-hover">Show all mails</button>}
          </div>
        ) : (
          <div key={`${folder}|${p.address}|${p.filter}`} className={`m-appear ${p.stale ? 'm-stale' : ''}`}>
            {groups.map((g) => (
              <section key={g.title || 'all'} aria-label={g.title || undefined}>
                {g.title && groups.length + (g.waiting ? 1 : 0) > 1 && <h2 className="sticky top-0 z-20 flex items-center gap-1.5 border-b border-mail-line bg-mail-card px-3.5 pb-1.5 pt-3 text-xs font-semibold text-mail-soft">{g.title}{g.waiting && g.rows.length > 0 && <span className="font-normal tabular-nums text-mail-mute">{g.rows.length}</span>}
                  {g.waiting && g.rows.length > 1 && p.stackOpen && !p.priority && <button type="button" aria-expanded onClick={() => p.setStackOpen(false)} className="m-in no-min-touch -my-1.5 ml-auto inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-mail-ink transition-colors hover:bg-mail-hover [@media(pointer:coarse)]:h-9">Stack <ChevronUp className="h-4 w-4" /></button>}
                </h2>}
                {g.waiting && g.rows.length > 1 ? (
                  <MailStack rows={g.rows} open={p.stackOpen} fixed={p.priority} onOpen={() => p.setStackOpen(true)}>{(m) => row(m, true)}</MailStack>
                ) : <ul>
                  {g.rows.map((m) => (
                    <div key={mailKey(m)} id={`mail-${mailKey(m)}`} role="presentation" className="scroll-mt-9">
                      {row(m, g.waiting)}
                    </div>
                  ))}
                </ul>}
              </section>
            ))}
            {!p.priority && p.data && p.data.total > p.count && (
              <button type="button" disabled={p.loading} onClick={p.onOlder} className="flex h-12 w-full items-center justify-center gap-2 text-[13px] font-semibold text-mail-tint-ink transition-colors hover:bg-mail-hover disabled:opacity-60">{p.loading ? <><Loader2 className="h-4 w-4 animate-spin" /> Loading…</> : `Show older mails (${p.count} of ${p.data.total})`}</button>
            )}
          </div>
        )}
      </div>
      {phone && controls}
      {phone && (
        <PhoneFilters open={filters} onClose={() => setFilters(false)} show={show} choices={folder === 'inbox' ? ['all', 'waiting', 'unread', 'starred'] : ['all', 'unread', 'starred']} waitingCount={p.waitingCount} onShow={setShow}
          address={p.address} addresses={p.addresses} onAddress={p.setAddress} compact={p.compact} onCompact={p.setCompact}
          canSelect={rows.length > 0} onSelectAll={selectAll} onReload={p.onReload} />
      )}
      {p.resizable && (
        <div role="separator" aria-orientation="vertical" aria-label="Width of the list" aria-valuenow={p.width} aria-valuemin={MIN} aria-valuemax={MAX} tabIndex={0}
          onPointerDown={drag} onDoubleClick={() => p.setWidth(380)}
          onKeyDown={(e) => { const d = e.key === 'ArrowLeft' ? -20 : e.key === 'ArrowRight' ? 20 : 0; if (d) { e.preventDefault(); p.setWidth(Math.min(MAX, Math.max(MIN, p.width + d))); } }}
          className="absolute inset-y-0 -right-[5px] z-30 w-[9px] cursor-col-resize after:absolute after:inset-y-0 after:left-1 after:w-px after:bg-transparent after:transition-colors hover:after:bg-mail-accent" />
      )}
    </section>
  );
}
