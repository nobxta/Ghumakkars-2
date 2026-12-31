'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, useDragControls, useReducedMotion } from 'motion/react';
import { AlertOctagon, ArrowLeft, ChevronDown, Copy, ExternalLink, Forward, Inbox, Mail, Maximize2, Minimize2, Moon, MoreHorizontal, Reply, ReplyAll, Search, Sparkles, Star, Sun, Trash2 } from 'lucide-react';
import { Bone } from '@/components/ui/Skeleton';
import { useAdminTheme } from '@/components/admin/AdminTheme';
import { isTypingTarget } from '@/components/admin/live/events';
import { needsReply } from '@/lib/mailbox/triage';
import type { MailAction, MailDetail, MailFolder, MailSummary } from '@/lib/mailbox/types';
import { MailBody } from './MailBody';
import { QUICK_ANSWERS } from './MailRow';
import { FOLDER_LABEL, fullDate, keepMail, loadMail, mailApi, mailKey, personName, shortDate, openedMail } from './shared';
import { Avatar, Chip, Grow, IconButton, Menu } from './ui';

export type AnswerKind = 'reply' | 'replyAll' | 'forward';

const FEW = 3;

function People({ mail }: { mail: Pick<MailDetail, 'to' | 'cc' | 'bcc'> }) {
  const [all, setAll] = useState(false);
  const line = (label: string, list: MailDetail['to']) => list.length > 0 && (
    <p className="[overflow-wrap:anywhere]"><span className="text-mail-mute">{label} </span>{(all || list.length <= FEW + 1 ? list : list.slice(0, FEW)).map((a) => (a.name ? `${a.name} <${a.address}>` : a.address)).join(', ')}
      {list.length > FEW + 1 && <> <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="no-min-touch rounded font-semibold text-mail-tint-ink hover:underline [@media(pointer:coarse)]:py-1.5">{all ? 'Show less' : `and ${list.length - FEW} more`}</button></>}</p>
  );
  return <div className="space-y-0.5 text-[13px] text-mail-soft">{line('To', mail.to)}{line('Cc', mail.cc)}{line('Bcc', mail.bcc)}</div>;
}

const THANKS = { label: 'Say thanks', ask: 'Write a warm thank-you in two or three sentences that fits what they wrote. No offers, no prices, no new facts.' };

export function MailReader({ folder, uid, account, summary, wide, sheet, single, paused, noReply, onWide, onBack, onAction, onAnswer, onSeen, onFind, onNoReply, onCopied }: {
  folder: MailFolder; uid: number; account: string;
  /** What the list already knows, so the heading is there at once. */
  summary?: MailSummary;
  wide: boolean;
  /** Phone: a full-screen sheet that is pulled down to close. */
  sheet: boolean;
  /** Only one pane fits, so there must be a way back to the list. */
  single: boolean;
  /** Something else is open and owns the keyboard. */
  paused: boolean;
  noReply: boolean;
  onWide: () => void;
  onBack: () => void;
  onAction: (action: MailAction, mail: MailDetail) => void;
  onAnswer: (kind: AnswerKind, mail: MailDetail, ask?: string) => void;
  onSeen: (mail: MailDetail) => void;
  onFind: (text: string) => void;
  /** Takes the mail out of "Needs you". */
  onNoReply: (mail: MailDetail) => void;
  onCopied: () => void;
}) {
  const [loaded, setMail] = useState<MailDetail | null>(null);
  // The mail that was open before must not show under the new address.
  const mail = loaded && loaded.uid === uid && loaded.folder === folder ? loaded : null;
  const head = mail || summary;
  const page = useRef<HTMLDivElement>(null);
  const [error, setError] = useState('');
  const [others, setOthers] = useState<MailSummary[]>([]);
  /** In dark mode a mail can be put back on its own light paper. */
  const [original, setOriginal] = useState(false);
  const dark = useAdminTheme().theme === 'dark';
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setMail(null); setError(''); setOthers([]); setOriginal(false);
    if (page.current) page.current.scrollTop = 0;
    const again = summary && openedMail(summary);
    (again ? Promise.resolve(again) : loadMail(folder, uid)).then((m) => {
      if (!live) return;
      keepMail(m);
      setMail(m);
      if (!m.seen) onSeen(m);
      mailApi<{ messages: MailSummary[] }>(`/api/admin/mail/message?folder=${folder}&uid=${uid}&conversation=1`)
        .then((d) => { if (live) setOthers(d.messages); }).catch(() => {});
    }).catch((e) => { if (live) setError(e.message); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [folder, uid, attempt]);

  const many = !!mail && [...mail.to, ...mail.cc].filter((a) => a.address !== account && !a.address.endsWith('@ghumakkars.in')).length > 0;
  const act = (action: MailAction) => mail && onAction(action, mail);
  const star = () => { if (!mail) return; act(mail.starred ? 'unstar' : 'star'); setMail({ ...mail, starred: !mail.starred }); };
  // Known from the list already, so the bar has its full height from the start.
  const asked = summary || mail;
  const waiting = !!asked && !noReply && needsReply(asked);

  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  const goKey = useRef(0);
  keys.current = (e) => {
    if (!mail || paused || e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;
    if ((e.target as Element)?.closest?.('[role="dialog"]:not([data-reader]), [role="menu"]')) return;
    const k = e.key.toLowerCase();
    if (Date.now() - goKey.current < 1200) { goKey.current = 0; return; }
    if (k === 'g') { goKey.current = Date.now(); return; }
    const run = ({ r: () => onAnswer('reply', mail), a: () => onAnswer(many ? 'replyAll' : 'reply', mail), f: () => onAnswer('forward', mail), s: star, u: () => act('unread'), '#': () => { if (folder !== 'trash') act('trash'); } } as Record<string, () => void>)[k];
    if (run) { e.preventDefault(); run(); }
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  const still = useReducedMotion();
  const controls = useDragControls();
  // A tap on the handle while the sheet still slides in would stop it halfway.
  const settled = useRef(false);
  const motionProps = sheet ? {
    initial: still ? { opacity: 0 } : { y: '100%' }, animate: { y: 0, opacity: 1 }, exit: { ...(still ? { opacity: 0 } : { y: '100%' }), transition: { duration: 0.2, ease: [0.4, 0, 1, 1] as const } },
    transition: { type: 'spring' as const, stiffness: 420, damping: 40 },
    drag: 'y' as const, dragListener: false, dragControls: controls, dragConstraints: { top: 0, bottom: 0 }, dragElastic: { top: 0, bottom: 0.9 },
    dragSnapToOrigin: true, onAnimationComplete: () => { settled.current = true; },
    onDragEnd: (_: unknown, i: { offset: { y: number }; velocity: { y: number } }) => { if (i.offset.y > 120 || i.velocity.y > 700) onBack(); },
    role: 'dialog', 'aria-modal': true,
  } : { exit: { opacity: 1, transition: { duration: 0 } } };

  const labelled = 'inline-flex h-9 items-center gap-2 rounded-[10px] px-3 text-[13.5px] font-medium text-mail-soft transition-colors hover:bg-mail-select hover:text-mail-ink disabled:opacity-40 m-press';
  const answer = 'm-press inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-[13.5px] font-semibold transition-colors disabled:opacity-40 [@media(pointer:coarse)]:h-11';
  const quiet = `${answer} border border-mail-edge bg-mail-card text-mail-ink hover:bg-mail-hover`;

  const pane = (
    <motion.section {...motionProps} data-reader aria-label="Open mail" className={`m-reader flex flex-col bg-mail-card ${sheet ? 'fixed inset-0 z-[60] pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]' : 'h-full min-h-0 min-w-0'}`}>
      {sheet && <div onPointerDown={(e) => { if (settled.current) controls.start(e); }} className="flex shrink-0 cursor-grab touch-none justify-center pb-1 pt-2.5" aria-hidden><span className="h-1 w-10 rounded-full bg-mail-edge" /></div>}
      <div role="toolbar" aria-label="Mail actions" className="flex h-[52px] shrink-0 items-center gap-0.5 border-b border-mail-line px-2.5">
        {single && <IconButton label="Back to the list" icon={ArrowLeft} onClick={onBack} />}
        {!sheet && <>
          <button type="button" disabled={!mail} data-tip="Reply" data-keys="R" onClick={() => mail && onAnswer('reply', mail)} className={`m-wide ${labelled}`}><Reply className="h-[17px] w-[17px]" /> Reply</button>
          <button type="button" disabled={!mail} data-tip="Forward" data-keys="F" onClick={() => mail && onAnswer('forward', mail)} className={`m-wide ${labelled}`}><Forward className="h-[17px] w-[17px]" /> Forward</button>
        </>}
        <span className="flex-1" />
        <IconButton label={mail?.starred ? 'Remove star' : 'Star'} keys="S" icon={Star} active={!!mail?.starred} disabled={!mail} onClick={star} iconClass={mail?.starred ? 'fill-mail-star text-mail-star' : ''} />
        <IconButton label="Mark as unread" keys="U" icon={Mail} disabled={!mail} onClick={() => act('unread')} />
        {(folder === 'junk' || folder === 'trash') && <IconButton label="Move to Inbox" icon={Inbox} disabled={!mail} onClick={() => act('inbox')} />}
        {folder === 'inbox' && <IconButton label="Move to Spam" icon={AlertOctagon} disabled={!mail} onClick={() => act('junk')} />}
        {folder !== 'trash' && <IconButton label="Move to Trash" keys="#" danger icon={Trash2} disabled={!mail} onClick={() => act('trash')} />}
        {!single && <><span aria-hidden className="mx-1 h-5 w-px bg-mail-line" /><IconButton label={wide ? 'Show the list' : 'Expand'} icon={wide ? Minimize2 : Maximize2} active={wide} onClick={onWide} /></>}
        <Menu label="More actions" align="right" items={[
          { label: 'Reply all', icon: ReplyAll, disabled: !many, onClick: () => mail && onAnswer('replyAll', mail) },
          { label: 'Find mails from this person', icon: Search, disabled: !mail?.from, onClick: () => onFind(mail!.from!.address) },
          { label: 'Copy the address', icon: Copy, disabled: !mail?.from, onClick: () => navigator.clipboard?.writeText(mail!.from!.address).then(onCopied).catch(() => {}) },
          ...(dark ? [{ label: original ? 'Show this mail dark' : 'Show original colours', icon: original ? Moon : Sun, disabled: !mail, onClick: () => setOriginal(!original) }] : []),
          { label: 'Open in a new tab', icon: ExternalLink, onClick: () => window.open(`/admin/mail?folder=${folder}&mail=${uid}`, '_blank', 'noopener') },
        ]} trigger={({ onClick }) => <IconButton label="More" icon={MoreHorizontal} disabled={!mail} onClick={onClick} />} />
      </div>

      <div ref={page} className="m-scroll min-h-0 flex-1 overflow-y-auto">
        <div key={`${folder}-${uid}`} className="m-appear mx-auto w-full max-w-[768px] px-4 pb-8 pt-5 sm:px-6">
          {error ? (
            <div className="py-16 text-center">
              <p className="text-sm text-mail-soft">{error}</p>
              <button type="button" onClick={() => setAttempt((n) => n + 1)} className="mt-3 h-10 rounded-xl px-4 text-sm font-semibold text-mail-tint-ink hover:bg-mail-hover">Try again</button>
            </div>
          ) : !head ? (
            <div role="status" aria-busy="true" className="m-wait space-y-5">
              <span className="sr-only">Opening mail</span>
              <Bone className="h-6 w-3/4" />
              <div className="flex items-center gap-3"><Bone className="h-10 w-10 rounded-full" /><div className="flex-1 space-y-2"><Bone className="h-3.5 w-40" /><Bone className="h-3 w-56" tone="soft" /></div></div>
              <Bone className="h-56 w-full rounded-2xl" tone="soft" />
            </div>
          ) : (
            <>
              <h2 className="break-words text-xl font-semibold leading-snug tracking-[-0.01em] text-mail-ink [text-wrap:balance]">{head.subject || '(No subject)'}</h2>
              <div className="mb-4 mt-4 flex items-start gap-3">
                <Avatar name={personName(head.from)} id={head.from?.address} className="h-10 w-10 text-[13px]" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <p className="min-w-0 text-sm text-mail-soft [overflow-wrap:anywhere]"><strong className="font-semibold text-mail-ink">{personName(head.from)}</strong>{head.from?.name && <> {head.from.address}</>}</p>
                    <time dateTime={head.date || undefined} className="text-xs tabular-nums text-mail-mute">{fullDate(head.date)}</time>
                  </div>
                  <People mail={mail || { to: head.to, cc: [], bcc: [] }} />
                </div>
              </div>
              {mail ? <MailBody key={mailKey(mail)} mail={mail} original={original} /> : (
                <div role="status" aria-busy="true" className="m-wait"><span className="sr-only">Opening mail</span><Bone className="h-56 w-full rounded-2xl" tone="soft" /></div>
              )}
              {mail && others.length > 0 && (
                <div className="m-in mt-8">
                  <h3 className="mb-2 text-[13px] font-semibold text-mail-soft">Other mails in this conversation</h3>
                  <ul className="space-y-2">{others.map((m) => <li key={mailKey(m)}><OtherMail summary={m} /></li>)}</ul>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Always in view, whatever the length of the mail. */}
      <div className="shrink-0 border-t border-mail-line px-3 py-2.5 sm:px-4 [@media(max-height:500px)]:flex [@media(max-height:500px)]:items-center [@media(max-height:500px)]:gap-3 [@media(max-height:500px)]:py-1.5">
        <Grow show={waiting} className="[@media(max-height:500px)]:order-last [@media(max-height:500px)]:min-w-0 [@media(max-height:500px)]:flex-1">
          <div className="m-strip m-fade flex gap-1.5 overflow-x-auto pb-2.5 max-md:-mr-3 [@media(max-height:500px)]:pb-0" aria-label="Let AI write the answer" role="group">
            {[...QUICK_ANSWERS, THANKS].map((q, i) => <Chip key={q.label} icon={i === 0 ? Sparkles : undefined} onClick={() => mail && onAnswer('reply', mail, q.ask)} className="max-md:!px-2.5">{q.label}</Chip>)}
            <Chip tip="Take it out of Needs you" onClick={() => mail && onNoReply(mail)} className="!border-transparent !px-2">No reply</Chip>
          </div>
        </Grow>
        <div className="flex gap-2">
          <button type="button" disabled={!mail} onClick={() => mail && onAnswer('reply', mail)} className={`${answer} bg-mail-solid text-mail-solid-ink hover:opacity-90 max-sm:flex-1`}><Reply className="h-4 w-4" /> Reply</button>
          {many && <button type="button" onClick={() => mail && onAnswer('replyAll', mail)} className={`${quiet} max-sm:px-3 [@media(max-height:500px)]:px-3`}><ReplyAll className="h-4 w-4" /> <span className="max-sm:sr-only [@media(max-height:500px)]:sr-only">Reply all</span></button>}
          <button type="button" disabled={!mail} onClick={() => mail && onAnswer('forward', mail)} className={`${quiet} max-sm:flex-1 [@media(max-height:500px)]:px-3`}><Forward className="h-4 w-4" /> <span className="[@media(max-height:500px)]:sr-only">Forward</span></button>
        </div>
      </div>
    </motion.section>
  );
  // The sheet covers the top bar as well, so it has to leave the page area.
  return sheet ? createPortal(<div className="gk-mail font-sans">{pane}</div>, document.body) : pane;
}

function OtherMail({ summary }: { summary: MailSummary }) {
  const [open, setOpen] = useState(false);
  const [mail, setMail] = useState<MailDetail | null>(null);
  const [error, setError] = useState('');

  const toggle = () => {
    setOpen(!open);
    if (!open && !mail) {
      setError('');
      loadMail(summary.folder, summary.uid).then(setMail).catch((e) => setError(e.message));
    }
  };

  return (
    <div className="overflow-hidden rounded-xl border border-mail-line">
      <button type="button" onClick={toggle} aria-expanded={open} className="block w-full px-3 py-2.5 text-left transition hover:bg-mail-hover">
        <span className="flex items-baseline gap-2">
          <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-mail-ink">{summary.folder === 'sent' ? `You (${FOLDER_LABEL.sent})` : personName(summary.from)}</span>
          <span className="shrink-0 text-xs text-mail-mute">{shortDate(summary.date)}</span>
          <ChevronDown aria-hidden className={`h-3.5 w-3.5 shrink-0 self-center text-mail-mute transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
        </span>
        {!open && <span className="mt-0.5 block truncate text-[13px] text-mail-mute">{summary.snippet || summary.subject}</span>}
      </button>
      {open && (
        <div className="m-in border-t border-mail-line p-3">
          {error ? <p className="text-[13px] text-mail-bad">{error}</p> : mail ? <><div className="mb-3"><People mail={mail} /></div><MailBody mail={mail} /></> : <Bone className="h-24 w-full rounded-xl" tone="soft" />}
        </div>
      )}
    </div>
  );
}
