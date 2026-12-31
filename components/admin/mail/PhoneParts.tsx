'use client';

import { useEffect, useRef } from 'react';
import { AnimatePresence, motion, useDragControls, useReducedMotion } from 'motion/react';
import { FileEdit, Inbox, ListChecks, Mail, MailQuestion, Menu as MenuIcon, PenLine, RefreshCw, Rows2, Rows3, Send, Settings, Star, type LucideIcon } from 'lucide-react';
import { createPortal } from 'react-dom';
import type { MailFolder } from '@/lib/mailbox/types';

/** The bar at the bottom of a phone. Wider screens have all of this in the folder column. */
export function PhoneTabs({ folder, unread, onFolder, onCompose, onMenu }: {
  folder: MailFolder; unread: number; onFolder: (f: MailFolder) => void; onCompose: () => void; onMenu: () => void;
}) {
  const tab = (label: string, Icon: LucideIcon, onClick: () => void, on = false, badge = 0) => (
    <button type="button" onClick={onClick} aria-label={badge ? `${label}, ${badge} unread` : label} aria-current={on ? 'page' : undefined} className={`relative flex h-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-[color,opacity] active:opacity-60 ${on ? 'text-mail-tint-ink' : 'text-mail-soft'}`}>
      <span className="relative"><Icon className="h-[21px] w-[21px]" strokeWidth={on ? 2.2 : 1.8} />{badge > 0 && <span aria-hidden className="absolute -right-3 -top-1.5 min-w-[17px] rounded-full bg-mail-solid px-1 text-center text-[10px] font-bold leading-[17px] text-mail-solid-ink">{badge > 99 ? '99+' : badge}</span>}</span>
      {label}
    </button>
  );
  return (
    <nav aria-label="Mailbox" className="z-40 flex shrink-0 items-center bg-mail-card px-1 pb-[env(safe-area-inset-bottom)]">
      {tab('Mail', Inbox, () => onFolder('inbox'), folder === 'inbox', unread)}
      {tab('Drafts', FileEdit, () => onFolder('drafts'), folder === 'drafts')}
      <button type="button" onClick={onCompose} aria-label="Compose" className="mx-2 flex h-[52px] w-[60px] shrink-0 items-center justify-center rounded-2xl bg-mail-accent text-white transition-transform active:scale-95"><PenLine className="h-6 w-6" /></button>
      {tab('Sent', Send, () => onFolder('sent'), folder === 'sent')}
      {tab('More', MenuIcon, onMenu, folder === 'junk' || folder === 'trash')}
    </nav>
  );
}

/** A sheet from the bottom that is pulled down to close. */
function PhoneSheet({ open, onClose, label, children }: { open: boolean; onClose: () => void; label: string; children: React.ReactNode }) {
  const controls = useDragControls();
  const still = useReducedMotion();
  // A tap on the handle while the sheet still slides in would stop it halfway.
  const settled = useRef(false);
  useEffect(() => {
    settled.current = false;
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open, onClose]);
  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="gk-mail fixed inset-0 z-[65] font-sans">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="absolute inset-0 bg-black/40" />
          <motion.div role="dialog" aria-modal="true" aria-label={label} initial={still ? { opacity: 0 } : { y: '100%' }} animate={{ y: 0, opacity: 1 }} exit={{ ...(still ? { opacity: 0 } : { y: '100%' }), transition: { duration: 0.2, ease: [0.4, 0, 1, 1] } }} transition={{ type: 'spring', stiffness: 400, damping: 38 }}
            onAnimationComplete={() => { settled.current = true; }} drag="y" dragSnapToOrigin dragListener={false} dragControls={controls} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.8 }} onDragEnd={(_, i) => { if (i.offset.y > 90 || i.velocity.y > 600) onClose(); }}
            className="absolute inset-x-0 bottom-0 flex max-h-[86dvh] flex-col rounded-t-3xl bg-mail-card pb-[env(safe-area-inset-bottom)]">
            <div onPointerDown={(e) => { if (settled.current) controls.start(e); }} className="flex shrink-0 cursor-grab touch-none justify-center pb-2 pt-3"><span className="h-1 w-10 rounded-full bg-mail-edge" /></div>
            <div className="m-scroll min-h-0 flex-1 overflow-y-auto px-1.5">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>, document.body);
}

export function PhoneFolders({ onLeave, ...p }: { open: boolean; onClose: () => void; onLeave: (href: string) => void; children: React.ReactNode }) {
  return (
    <PhoneSheet open={p.open} onClose={p.onClose} label="Folders">
      {p.children}
      <button type="button" onClick={() => onLeave('/admin/settings')} className="mx-2.5 mb-3 mt-1 flex h-11 shrink-0 items-center gap-2.5 rounded-[10px] px-2.5 text-[13.5px] text-mail-soft"><Settings className="h-[17px] w-[17px]" /> Settings</button>
    </PhoneSheet>
  );
}

export type Show = 'all' | 'waiting' | 'unread' | 'starred';
export const SHOW_LABEL: Record<Show, string> = { all: 'All mails', waiting: 'Needs you', unread: 'Unread', starred: 'Starred' };
const SHOW_ICON: Record<Show, LucideIcon> = { all: Inbox, waiting: MailQuestion, unread: Mail, starred: Star };

/** Everything that decides which mails a phone lists, behind one button. */
export function PhoneFilters(p: {
  open: boolean; onClose: () => void;
  show: Show; choices: Show[]; waitingCount: number; onShow: (s: Show) => void;
  address: string; addresses: string[]; onAddress: (a: string) => void;
  compact: boolean; onCompact: (v: boolean) => void;
  canSelect: boolean; onSelectAll: () => void; onReload: () => void;
}) {
  const heading = 'px-2.5 pb-2 pt-5 text-[13px] font-medium text-mail-mute';
  const pill = (on: boolean) => `h-11 rounded-full border px-4 text-[14px] font-medium transition-colors ${on ? 'border-transparent bg-mail-solid text-mail-solid-ink' : 'border-mail-line text-mail-soft'}`;
  const line = 'flex h-12 w-full items-center gap-3 rounded-xl px-2.5 text-left text-[15px]';
  const done = (run: () => void) => () => { run(); p.onClose(); };
  return (
    <PhoneSheet open={p.open} onClose={p.onClose} label="Filter mails">
      <div className="px-2.5 pb-4">
        <div role="radiogroup" aria-label="Which mails" className="grid grid-cols-2 gap-2">
          {p.choices.map((s) => {
            const Icon = SHOW_ICON[s], on = p.show === s;
            return (
              <button key={s} type="button" role="radio" aria-checked={on} onClick={done(() => p.onShow(s))} className={`flex h-14 items-center gap-2.5 rounded-2xl border px-3.5 text-left text-[15px] font-medium transition-colors ${on ? 'border-mail-accent bg-mail-tint text-mail-tint-ink' : 'border-mail-line text-mail-ink'}`}>
                <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.9} /><span className="min-w-0 flex-1 truncate">{SHOW_LABEL[s]}</span>
                {s === 'waiting' && p.waitingCount > 0 && <span className="text-[13px] tabular-nums opacity-70">{p.waitingCount}</span>}
              </button>
            );
          })}
        </div>
        <h2 className={heading}>Sent to</h2>
        <div role="group" aria-label="Show mails for one address" className="flex flex-wrap gap-2 px-0.5">
          {['', ...p.addresses].map((a) => <button key={a || 'all'} type="button" aria-pressed={p.address === a} aria-label={a || 'All addresses'} onClick={done(() => p.onAddress(a))} className={pill(p.address === a)}>{a ? `${a.split('@')[0]}@` : 'All'}</button>)}
        </div>
        <h2 className={heading}>List</h2>
        <button type="button" className={line} onClick={done(() => p.onCompact(!p.compact))}>{p.compact ? <Rows2 className="h-[18px] w-[18px] text-mail-mute" /> : <Rows3 className="h-[18px] w-[18px] text-mail-mute" />}{p.compact ? 'Comfortable rows' : 'Compact rows'}</button>
        <button type="button" className={`${line} disabled:opacity-40`} disabled={!p.canSelect} onClick={done(p.onSelectAll)}><ListChecks className="h-[18px] w-[18px] text-mail-mute" />Select all mails</button>
        <button type="button" className={line} onClick={done(p.onReload)}><RefreshCw className="h-[18px] w-[18px] text-mail-mute" />Check for new mail</button>
      </div>
    </PhoneSheet>
  );
}
