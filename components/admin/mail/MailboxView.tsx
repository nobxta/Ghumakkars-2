'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, ArrowLeft, CheckCircle2, CloudOff } from 'lucide-react';
import { LAST_ADMIN_PAGE } from '@/components/admin/AdminPanelLayout';
import { useAdminLive } from '@/components/admin/live/AdminLiveProvider';
import { isTypingTarget } from '@/components/admin/live/events';
import { isMailFolder, type MailAction, type MailDetail, type MailFolder, type MailList, type MailSummary } from '@/lib/mailbox/types';
import { needsReply } from '@/lib/mailbox/triage';
import { FolderPane } from './FolderPane';
import { MailComposer, type ComposeStart } from './MailComposer';
import { PhoneFolders, PhoneTabs } from './PhoneParts';
import { MailListPane, type MailGroup } from './MailListPane';
import { MailReader, type AnswerKind } from './MailReader';
import { rememberNames } from './RecipientField';
import { readUnsent } from './unsent';
import { useMailApp } from './useMailApp';
import { FOLDER_LABEL, loadMail, mailApi, mailKey } from './shared';
import { melt, ThemeButton, TipLayer, useMedia, useSaved } from './ui';

const PAGE = 30;
const DONE: Partial<Record<MailAction, string>> = { trash: 'Moved to Trash', junk: 'Moved to Spam', inbox: 'Moved to Inbox' };
// contact@ receives mail here, but Hostinger does not let this login send as contact@.
const RECEIVE_ONLY = 'contact@ghumakkars.in';

export type Filter = '' | 'unread' | 'starred';
interface Toast { text: string; bad?: boolean; undo?: () => void }

export default function MailboxView({ senders, senderNames }: { senders: string[]; senderNames: string[] }) {
  const params = useSearchParams();
  const folderParam = params.get('folder');
  const folder: MailFolder = isMailFolder(folderParam) ? folderParam : 'inbox';
  const openUid = Number(params.get('mail')) || null;

  const [typed, setTyped] = useState('');
  const [query, setQuery] = useState('');
  const [address, setAddress] = useState('');
  const [filter, setFilter] = useState<Filter>('');
  const [limit, setLimit] = useState(PAGE);
  const [data, setData] = useState<MailList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [wide, setWide] = useState(false);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [composer, setComposer] = useState<ComposeStart | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [priority, setPriority] = useState(false);
  const [stackOpen, setStackOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [composerFull, setComposerFull] = useState(false);
  const [compact, setCompact] = useSaved('gk_mail_compact', false);
  const [answered, setAnswered] = useSaved<string[]>('gk_mail_no_reply', []);
  const [listWidth, setListWidth] = useSaved('gk_mail_list_width', 380);
  const { openShortcuts, overlayOpen } = useAdminLive();
  const phone = useMedia('(max-width: 767px)');
  const { offline } = useMailApp();
  const turn = useRef(0);
  const loaded = useRef(false);
  // Which list is on screen: checking the same one again keeps its mails in view.
  const listed = useRef('');
  const listKey = [folder, query, address, filter].join('|');

  // The open folder and mail live in the address bar, so the phone's back button closes a mail.
  const go = useCallback((next: MailFolder, uid?: number | null, replace = false) => {
    const url = `/admin/mail?folder=${next}${uid ? `&mail=${uid}` : ''}`;
    window.history[replace ? 'replaceState' : 'pushState'](null, '', url);
  }, []);

  const load = useCallback(async (quiet = false) => {
    const mine = ++turn.current;
    if (!quiet) setLoading(true);
    try {
      const search = new URLSearchParams({ folder, limit: String(limit), q: query, address, filter });
      const result = await mailApi<MailList>(`/api/admin/mail?${search}`);
      if (mine !== turn.current) return;
      listed.current = [folder, query, address, filter].join('|');
      setData(result);
      loaded.current = true;
      setError('');
    } catch (e: any) {
      // A failed background check keeps the mails that are already on screen.
      if (mine === turn.current && (!quiet || !loaded.current)) setError(e.message);
    } finally {
      if (mine === turn.current) setLoading(false);
    }
  }, [folder, limit, query, address, filter]);

  // A list that was open before is back at once, and is checked quietly behind it.
  const kept = useRef(new Map<string, MailList>());
  useEffect(() => {
    if (!data || listed.current.split('|')[1]) return; // not for searches
    kept.current.set(listed.current, data);
  }, [data]);
  useEffect(() => {
    const hit = limit === PAGE ? kept.current.get(listKey) : undefined;
    if (!hit) { load(); return; }
    listed.current = listKey;
    setData((d) => ({ ...hit, messages: hit.messages.slice(0, PAGE), folders: d?.folders || hit.folders }));
    setError('');
    setLoading(false);
    load(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);
  useEffect(() => { const t = setTimeout(() => { setQuery(typed.trim()); setLimit(PAGE); }, 400); return () => clearTimeout(t); }, [typed]);
  useEffect(() => { setPicked(new Set()); }, [folder, query, address, filter]);

  // New mail shows up by itself while the page is open.
  useEffect(() => {
    const check = () => { if (document.visibilityState === 'visible') load(true); };
    const t = setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('gk-mail-new', check);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', check); window.removeEventListener('gk-mail-new', check); };
  }, [load]);

  const unread = data?.folders.find((f) => f.folder === 'inbox')?.unseen;
  useEffect(() => { if (unread !== undefined) window.dispatchEvent(new CustomEvent('gk-mail-unread', { detail: unread })); }, [unread]);

  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), toast.undo ? 8000 : 5000); return () => clearTimeout(t); }, [toast]);

  // While another folder loads, its mails must not appear under the wrong name.
  // After a new filter the old mails stay, already sorted out by it, until the full answer is there.
  const stale = listed.current !== listKey;
  const messages = useMemo(() => (data?.messages || []).filter((m) => m.folder === folder
    && (!stale || ((filter !== 'unread' || !m.seen) && (filter !== 'starred' || m.starred) && (!address || m.from?.address === address || m.to.some((a) => a.address === address))))), [data, folder, stale, filter, address]);
  const showRows = !stale || messages.length > 0;

  const patch = (change: (m: MailSummary) => MailSummary | null, unseen = 0) => setData((d) => d && {
    ...d,
    messages: d.messages.flatMap((m) => { const n = change(m); return n ? [n] : []; }),
    folders: d.folders.map((f) => (f.folder === folder ? { ...f, unseen: Math.max(0, f.unseen + unseen) } : f)),
  });

  const act = async (action: MailAction, uids: number[]) => {
    const set = new Set(uids);
    const rows = messages.filter((m) => set.has(m.uid));
    const moves = action === 'trash' || action === 'junk' || action === 'inbox';
    if (action === 'read') patch((m) => (set.has(m.uid) ? { ...m, seen: true } : m), -rows.filter((m) => !m.seen).length);
    if (action === 'unread') patch((m) => (set.has(m.uid) ? { ...m, seen: false } : m), rows.filter((m) => m.seen).length);
    if (action === 'star' || action === 'unstar') patch((m) => (set.has(m.uid) ? { ...m, starred: action === 'star' } : m));
    if (moves) {
      patch((m) => (set.has(m.uid) ? null : m), -rows.filter((m) => !m.seen).length);
      if (openUid && set.has(openUid)) go(folder, null, true);
    }
    setPicked(new Set());
    try {
      const from = folder;
      const result = await mailApi<{ moved: { folder: MailFolder; uids: number[] } | null }>('/api/admin/mail', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ folder, uids, action }),
      });
      // Also replaces a list that was read just before this change.
      if (!moves) { load(true); return; }
      const moved = result.moved;
      const canUndo = moved && from !== 'sent' && from !== 'drafts';
      setToast({
        text: `${DONE[action]}${uids.length > 1 ? ` (${uids.length})` : ''}`,
        undo: canUndo ? async () => {
          setToast(null);
          try {
            await mailApi('/api/admin/mail', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ folder: moved.folder, uids: moved.uids, action: from }) });
          } catch (e: any) { setToast({ text: e.message, bad: true }); }
          load(true);
        } : undefined,
      });
      load(true);
    } catch (e: any) {
      setToast({ text: e.message, bad: true });
      load(true);
    }
  };

  // ───── Writing ─────

  const blank = (): ComposeStart => ({
    title: 'New mail', fromEmail: senders.includes(address) ? address : 'support@ghumakkars.in',
    to: '', cc: '', bcc: '', subject: '', html: '', source: null, kept: [], draftUid: null, design: null,
  });

  // Each written mail is its own window, also while the last one is still closing.
  const composerNo = useRef(0);
  const write = (next: ComposeStart) => {
    if (composer) { setToast({ text: 'Finish or close the mail you are writing first.', bad: true }); return; }
    composerNo.current++;
    setComposer(next);
  };

  // The page was reloaded while a mail was open: it comes back as it was.
  useEffect(() => {
    const mail = readUnsent();
    if (!mail) return;
    composerNo.current++;
    setComposer(mail);
  }, []);

  /** `ask` lets the AI write the first version; the mail is still only sent by hand. */
  const answer = (kind: AnswerKind, mail: MailDetail, ask?: string) => {
    const ours = (a: string) => senders.includes(a) || a === RECEIVE_ONLY || a === data?.account;
    // Answer from the address the customer wrote to, when it can send.
    const wroteTo = [...mail.to, ...mail.cc].map((a) => a.address).find((a) => senders.includes(a) && !a.startsWith('no-reply@'));
    const mine = mail.from && senders.includes(mail.from.address) && !mail.from.address.startsWith('no-reply@') ? mail.from.address : null;
    const fromEmail = (ours(mail.from?.address || '') ? mine : wroteTo) || 'support@ghumakkars.in';
    const list = (people: MailDetail['to']) => people.map((a) => a.address).join(', ');
    const sentByUs = ours(mail.from?.address || '');
    const target = sentByUs ? mail.to : mail.replyTo.length ? mail.replyTo : mail.from ? [mail.from] : [];
    const others = [...(sentByUs ? [] : mail.to), ...mail.cc].filter((a) => !ours(a.address) && !target.some((t) => t.address === a.address));
    rememberNames([...target, ...others]);
    const prefix = kind === 'forward' ? 'Fwd: ' : 'Re: ';
    const has = kind === 'forward' ? /^(fwd?|fw):/i : /^re:/i;
    write({
      ...blank(),
      title: kind === 'forward' ? 'Forward' : 'Reply',
      fromEmail,
      to: kind === 'forward' ? '' : list(target),
      cc: kind === 'replyAll' ? list(others) : '',
      subject: has.test(mail.subject) ? mail.subject : prefix + mail.subject,
      source: { mode: kind === 'forward' ? 'forward' : 'reply', folder: mail.folder, uid: mail.uid },
      kept: kind === 'forward' ? mail.attachments.map((a) => ({ folder: mail.folder, uid: mail.uid, index: a.index, name: a.name, size: a.size })) : [],
      ask,
    });
  };

  const openRow = async (m: MailSummary) => {
    if (m.folder !== 'drafts') { go(m.folder, m.uid, !!openUid); return; }
    try {
      const d = await loadMail('drafts', m.uid);
      const line = (list: MailDetail['to']) => list.map((a) => a.address).join(', ');
      write({
        title: 'Draft', fromEmail: d.from && senders.includes(d.from.address) ? d.from.address : blank().fromEmail,
        to: line(d.to), cc: line(d.cc), bcc: line(d.bcc), subject: d.subject,
        html: d.html || d.text.split('\n').map((l) => `<div>${l.replace(/&/g, '&amp;').replace(/</g, '&lt;') || '<br>'}</div>`).join(''),
        source: d.draftOf, draftUid: d.uid, design: d.draftDesign,
        kept: d.attachments.map((a) => ({ folder: 'drafts', uid: d.uid, index: a.index, name: a.name, size: a.size })),
      });
    } catch (e: any) { setToast({ text: e.message, bad: true }); }
  };

  const quick = async (m: MailSummary, ask: string) => {
    if (composer) { write(composer); return; }
    try { answer('reply', await loadMail(m.folder, m.uid), ask); } catch (e: any) { setToast({ text: e.message, bad: true }); }
  };

  const noReply = (m: Pick<MailSummary, 'folder' | 'uid'>) => setAnswered([...answered.slice(-300), mailKey(m)]);

  // ───── Back to admin ─────

  const router = useRouter();
  const [back, setBack] = useState('/admin');
  useEffect(() => { try { const last = sessionStorage.getItem(LAST_ADMIN_PAGE); if (last?.startsWith('/admin')) setBack(last); } catch { /* storage blocked */ } }, []);
  // Leaving would lose the mail that is being written.
  const stay = () => { if (composer) setToast({ text: 'Finish or close the mail you are writing first.', bad: true }); return !!composer; };
  const leave = (href: string) => { if (!stay()) router.push(href); };

  // ───── View ─────

  const filtered = !!(query || address || filter);
  const reading = !!openUid && folder !== 'drafts';
  const addresses = [...senders, ...(folder === 'sent' || folder === 'drafts' ? [] : [RECEIVE_ONLY])];

  // Mails that wait for an answer come first; a search or filter shows plain results.
  const waiting = useMemo(() => (folder === 'inbox' ? messages.filter((m) => needsReply(m) && !answered.includes(mailKey(m))) : []), [messages, folder, answered]);
  const groups = useMemo<MailGroup[]>(() => {
    if (priority && folder === 'inbox') return [{ title: 'Needs you', rows: waiting, waiting: true }];
    if (query || filter) return [{ title: '', rows: messages }];
    const first = new Set(waiting.map((m) => m.uid));
    const rest = messages.filter((m) => !first.has(m.uid));
    const today = new Date().toDateString();
    const isToday = (m: MailSummary) => !!m.date && new Date(m.date).toDateString() === today;
    return [
      { title: 'Needs you', rows: waiting, waiting: true },
      { title: 'Today', rows: rest.filter(isToday) },
      { title: 'Earlier', rows: rest.filter((m) => !isToday(m)) },
    ].filter((g) => g.rows.length);
  }, [messages, waiting, priority, folder, query, filter]);

  // Mails that wait are one stack until it is opened. Closing it also lets go of what was selected in it.
  const stacked = groups.some((g) => g.waiting && g.rows.length > 1) && !stackOpen && !priority;
  const openStack = (open: boolean) => {
    setStackOpen(open);
    if (!open) setPicked((p) => { const n = new Set(p); waiting.forEach((m) => n.delete(m.uid)); return n; });
  };
  // Older mails that also wait would land unseen in the closed stack.
  const olderFrom = useRef<{ all: number; plain: number } | null>(null);
  useEffect(() => {
    if (olderFrom.current === null || loading) return;
    if (messages.length > olderFrom.current.all && messages.length - waiting.length <= olderFrom.current.plain) setStackOpen(true);
    olderFrom.current = null;
  }, [messages, waiting, loading]);

  // Narrow windows and tablets show the folders as icons.
  const shell = useRef<HTMLDivElement>(null);
  const [fits, setFits] = useState<2 | 3>(3);
  const panes = phone ? 1 : fits;
  useLayoutEffect(() => {
    const el = shell.current;
    if (!el) return;
    const measure = () => setFits(el.clientWidth < 1000 ? 2 : 3);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const focusSearch = () => {
    if (reading && (panes === 1 || wide)) { setWide(false); if (panes === 1) go(folder, null, true); }
    setTimeout(() => document.getElementById('mail-search')?.focus(), 30);
  };
  const openFolder = (f: MailFolder) => { setLimit(PAGE); setPriority(false); setStackOpen(false); setMenuOpen(false); go(f); };
  const chooseAddress = (a: string) => { setAddress(a); setLimit(PAGE); };
  const pick = (m: MailSummary) => setPicked((p) => { const n = new Set(p); if (!n.delete(m.uid)) n.add(m.uid); return n; });

  // Keys: J / K move, C writes, / searches. The open mail has its own (R, A, F, S, U, #).
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  const goKey = useRef(0);
  keys.current = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target) || overlayOpen || composerFull) return;
    if ((e.target as Element)?.closest?.('[role="dialog"], [role="menu"]')) return;
    const k = e.key.toLowerCase();
    // "G" and then a letter goes to another admin page.
    if (Date.now() - goKey.current < 1200) { goKey.current = 0; return; }
    if (k === 'g') { goKey.current = Date.now(); return; }
    if (k === 'c') { e.preventDefault(); write(blank()); }
    else if (e.key === '/') { e.preventDefault(); focusSearch(); }
    else if (e.key === 'Escape' && picked.size) setPicked(new Set());
    else if (e.key === 'Escape' && reading) go(folder, null, true);
    else if (e.key === 'Escape' && stackOpen) openStack(false);
    else if (k === 'j' || k === 'k') {
      const rows = groups.flatMap((g) => g.rows);
      if (!rows.length) return;
      const at = rows.findIndex((m) => m.uid === openUid);
      const next = rows[at < 0 ? 0 : Math.min(rows.length - 1, Math.max(0, at + (k === 'j' ? 1 : -1)))];
      if (stacked && waiting.some((m) => m.uid === next.uid)) setStackOpen(true);
      if (next.uid !== openUid) { openRow(next); requestAnimationFrame(() => document.getElementById(`mail-${mailKey(next)}`)?.scrollIntoView({ block: 'nearest' })); }
    }
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  // The page behind the mailbox must not scroll.
  useEffect(() => {
    const before = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    return () => { document.documentElement.style.overflow = before; };
  }, []);

  const folderPane = (rail: boolean) => (
    <FolderPane folder={folder} folders={data?.folders} account={data?.account} addresses={addresses} address={address} rail={rail} phone={phone} back={back}
      onFolder={openFolder} onAddress={chooseAddress} onCompose={() => write(blank())} onLeave={leave} onShortcuts={openShortcuts} />
  );
  const showList = panes === 1 ? !reading || phone : !(reading && wide);
  const columns = [
    panes === 3 ? '228px' : panes === 2 ? '60px' : '',
    showList ? (panes === 3 ? 'var(--list)' : panes === 2 ? 'clamp(318px, 44%, 360px)' : 'minmax(0,1fr)') : '',
    panes > 1 || !showList ? 'minmax(0,1fr)' : '',
  ].filter(Boolean).join(' ');

  return (
    <div ref={shell} onClickCapture={(e) => { if ((e.target as Element).closest?.('a[href^="/admin"]') && !e.ctrlKey && !e.metaKey && stay()) { e.preventDefault(); e.stopPropagation(); } }} className="gk-mail flex h-full flex-col bg-mail-bg font-sans" style={{ '--list': `${listWidth}px` } as React.CSSProperties}>
      <h1 className="sr-only">Mailbox</h1>
      <TipLayer />
      {offline && <p role="status" className="flex shrink-0 items-center justify-center gap-2 bg-mail-warn-bg px-4 py-2 text-[13px] font-medium text-mail-warn"><CloudOff className="h-4 w-4" /> You are offline. New mail shows up when the internet is back.</p>}

      {phone && (
        <header className="shrink-0 border-b border-mail-line bg-mail-card pt-[env(safe-area-inset-top)]">
          <div className="relative flex h-[52px] items-center justify-between px-1.5">
            <Link href={back} aria-label="Back to admin" className="m-press flex h-11 items-center gap-1.5 rounded-[10px] pl-2 pr-3 text-[14.5px] font-medium text-mail-soft"><ArrowLeft className="h-5 w-5" /> Admin</Link>
            <span className="pointer-events-none absolute inset-x-24 truncate text-center text-[15px] font-semibold text-mail-ink">{FOLDER_LABEL[folder]}</span>
            <ThemeButton />
          </div>
        </header>
      )}

      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)]" style={{ gridTemplateColumns: columns }}>
        {panes > 1 && <div className="min-h-0 border-r border-mail-line">{folderPane(panes === 2)}</div>}

        {showList && (
          <MailListPane
            folder={folder} groups={groups} data={data} count={messages.length} waitingCount={waiting.length}
            loading={loading} error={error} showRows={showRows} stale={stale} filtered={filtered}
            typed={typed} setTyped={setTyped} address={address} addresses={addresses} setAddress={chooseAddress}
            filter={filter} setFilter={(f) => { setFilter(f); setLimit(PAGE); }}
            priority={priority} setPriority={setPriority} compact={compact} setCompact={setCompact}
            picked={picked} setPicked={setPicked} openUid={reading ? openUid : null} phone={phone}
            resizable={panes === 3} width={listWidth} setWidth={setListWidth}
            onReload={() => load()} onOlder={() => { olderFrom.current = { all: messages.length, plain: messages.length - waiting.length }; setLoading(true); setLimit(limit + PAGE); }} stackOpen={stackOpen} setStackOpen={openStack}
            onClear={() => { setTyped(''); setQuery(''); setAddress(''); setFilter(''); }}
            onOpen={openRow} onPick={pick} onAct={act} onQuick={quick}
            onNoReply={noReply}
            onAsk={(ask) => { setTyped(''); write({ ...blank(), ask }); }}
          />
        )}

        <AnimatePresence>
          {reading ? (
            <MailReader
              key="reader" folder={folder} uid={openUid!} summary={messages.find((m) => m.uid === openUid)} account={data?.account || ''} wide={wide} onWide={() => melt(() => setWide(!wide))}
              sheet={phone} single={panes === 1} paused={!!composer || overlayOpen}
              onBack={() => go(folder, null, true)}
              onSeen={(m) => act('read', [m.uid])}
              onAnswer={answer}
              onFind={(text) => { setTyped(text); if (panes === 1) go(folder, null, true); }}
              noReply={answered.includes(`${folder}-${openUid}`)} onNoReply={noReply} onCopied={() => setToast({ text: 'Address copied' })}
              onAction={(action, m) => { act(action, [m.uid]); if (action === 'unread') go(folder, null, true); }}
            />
          ) : panes > 1 && (
            <div key="empty" className="flex min-h-0 flex-col items-center justify-center bg-mail-card px-6 text-center">
              <EmptyArt />
              <p className="mt-5 text-[15px] font-medium text-mail-ink">{folder === 'drafts' ? 'Pick a draft to go on writing' : 'Pick a mail to read it here'}</p>
            </div>
          )}
        </AnimatePresence>
      </div>

      {phone && <PhoneTabs folder={folder} unread={unread || 0} onFolder={openFolder} onCompose={() => write(blank())} onMenu={() => setMenuOpen(true)} />}
      {phone && <PhoneFolders open={menuOpen} onClose={() => setMenuOpen(false)} onLeave={leave}>{folderPane(false)}</PhoneFolders>}

      <AnimatePresence>
      {composer && (
        <MailComposer
          key={composerNo.current}
          start={composer} senders={senders} senderNames={senderNames} phone={phone} onFull={setComposerFull}
          onDiscardDraft={(uid) => mailApi('/api/admin/mail', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ folder: 'drafts', uids: [uid], action: 'trash' }) }).then(() => {}).catch((e) => setToast({ text: e.message, bad: true }))}
          onClose={({ kind, warning }) => {
            setComposer(null);
            setComposerFull(false);
            if (warning) setToast({ text: warning, bad: true });
            else if (kind === 'sent') setToast({ text: 'Mail sent' });
            else if (kind === 'draft') setToast({ text: 'Saved in Drafts' });
            load(true);
          }}
        />
      )}
      </AnimatePresence>

      <ToastBar toast={toast} />
    </div>
  );
}

/** One short message, clear of the reply and send buttons. */
function ToastBar({ toast }: { toast: Toast | null }) {
  const no = useRef({ toast, n: 0 });
  if (no.current.toast !== toast) no.current = { toast, n: no.current.n + 1 };
  // Not in the first drawing: the server has no such bar, and a difference makes React draw the whole page again.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (!ready) return null;
  return createPortal(
    <div role="status" className="gk-mail pointer-events-none fixed inset-x-4 bottom-[calc(204px+env(safe-area-inset-bottom))] md:bottom-[132px] [@media(max-height:500px)]:bottom-[112px] z-[90] flex justify-center font-sans">
      <AnimatePresence mode="wait">
        {toast && (
          <motion.div key={no.current.n} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0, transition: { duration: 0.2, ease: [0.2, 0.8, 0.3, 1] } }} exit={{ opacity: 0, y: 6, transition: { duration: 0.12 } }} style={{ boxShadow: 'var(--m-pop)' }}
            className={`pointer-events-auto flex items-center gap-2.5 rounded-xl py-3 pl-3.5 pr-4 text-sm font-medium ${toast.bad ? 'bg-[#a3241f] text-white' : 'bg-mail-solid text-mail-solid-ink'}`}>
            {toast.bad ? <AlertCircle className="h-[18px] w-[18px] shrink-0" /> : <CheckCircle2 className="h-[18px] w-[18px] shrink-0 opacity-70" />}
            {toast.text}
            {toast.undo && <button type="button" onClick={toast.undo} className="m-press -my-1.5 ml-2 h-8 rounded-lg px-2 font-semibold underline underline-offset-4">Undo</button>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>, document.body);
}

/** An open envelope with a mountain in it. */
function EmptyArt() {
  return (
    <svg width="132" height="108" viewBox="0 0 132 108" fill="none" aria-hidden>
      <path d="M22 46 66 14l44 32v46a6 6 0 0 1-6 6H28a6 6 0 0 1-6-6V46Z" fill="var(--m-sunk)" stroke="var(--m-edge)" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M34 28h64v44L66 88 34 72V28Z" fill="var(--m-card)" stroke="var(--m-edge)" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="m40 66 17-22 9 11 6-7 20 18-26 14-26-14Z" fill="var(--m-tint)" stroke="var(--m-accent)" strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx="82" cy="40" r="4.5" stroke="var(--m-accent)" strokeWidth="1.5" />
      <path d="M22 48 66 78l44-30v44a6 6 0 0 1-6 6H28a6 6 0 0 1-6-6V48Z" fill="var(--m-sunk)" stroke="var(--m-edge)" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}
