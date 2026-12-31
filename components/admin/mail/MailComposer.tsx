'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import DOMPurify from 'dompurify';
import { animate, motion, useDragControls, useIsPresent, useMotionValue, useReducedMotion } from 'motion/react';
import { Bold, Braces, ChevronDown, Eye, File as FileIcon, Italic, LayoutTemplate, Link2, List, ListOrdered, Loader2, Maximize2, Minimize2, Minus, Paperclip, PenLine, Send, Sparkles, Trash2, Underline, Undo2, X } from 'lucide-react';
import { designOf, fillVariables, MAIL_VARIABLES, variablesIn } from '@/lib/mailbox/designs';
import { isMailDesign, MAX_MAIL_BYTES, type ComposeMode, type MailDesign, type MailFileRef, type MailFolder } from '@/lib/mailbox/types';
import { AiWriter } from './AiWriter';
import { DesignPicker } from './DesignPicker';
import { MailFrame } from './MailFrame';
import { entriesOf, RecipientField, type RecipientHandle } from './RecipientField';
import { fileSize, mailApi } from './shared';
import { Chip, Grow, IconButton, Menu } from './ui';
import { takeBlocks, useAiWriter } from './useAiWriter';
import { clearUnsent, saveUnsent, type Unsent } from './unsent';
import { useVariables } from './useVariables';

export interface ComposeStart {
  title: string;
  fromEmail: string;
  to: string;
  cc: string;
  bcc: string;
  subject: string;
  html: string;
  source: { mode: ComposeMode; folder: MailFolder; uid: number } | null;
  /** Files that are already on the server (forward, reopened draft). */
  kept: (MailFileRef & { name: string; size: number })[];
  draftUid: number | null;
  /** The look of a reopened draft; null = the look used last time. */
  design: MailDesign | null;
  /** The AI writes a first version with this as soon as the window opens. */
  ask?: string;
  /** Set when the mail comes back after a reload. */
  again?: Unsent;
}

const DESIGN_KEY = 'gk_mail_design';
const CHANGES = [
  ['Shorter', 'Make it shorter.'], ['Formal', 'Make it more formal.'],
  ['Friendly', 'Make it warmer and more friendly.'], ['Fix grammar', 'Only correct grammar and spelling. Keep the wording.'],
];

const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);
const listed = (addresses: string) => (addresses.trim() ? `${addresses.trim().replace(/[,;]+$/, '')}, ` : '');
/** Notes the AI or an example text leaves for you: "[pickup time]". */
const notesIn = (text: string) => Array.from(new Set(text.match(/\[[^[\]\n]{3,70}\]/g) || []));

function FileCard({ name, size, file, href, onRemove }: { name: string; size: number; file?: File; href?: string; onRemove: () => void }) {
  const [url, setUrl] = useState('');
  const picture = /\.(png|jpe?g|gif|webp)$/i.test(name);
  const viewable = picture || /\.pdf$/i.test(name);
  useEffect(() => {
    if (!file || !viewable) return;
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file, viewable]);
  const link = viewable ? href || url : '';
  const inside = <>
    <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-mail-sunk text-mail-soft">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {picture && link ? <img src={link} alt="" className="h-full w-full object-cover" /> : <FileIcon className="h-[18px] w-[18px]" />}
    </span>
    <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-medium text-mail-ink">{name}</span><span className="block text-xs text-mail-mute">{fileSize(size)}</span></span>
  </>;
  return (
    <li className="flex w-full min-w-0 items-center gap-1 rounded-xl border border-mail-line bg-mail-card p-1.5 sm:w-[238px]">
      {link ? <a href={link} target="_blank" rel="noopener noreferrer" data-tip="Open to check" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg">{inside}</a> : <span className="flex min-w-0 flex-1 items-center gap-2.5">{inside}</span>}
      <button type="button" onClick={onRemove} aria-label={`Remove ${name}`} data-tip="Remove" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-mail-mute hover:bg-mail-bad-bg hover:text-mail-bad"><X className="h-4 w-4" /></button>
    </li>
  );
}

export function MailComposer({ start, senders, senderNames, phone, onFull, onClose: closed, onDiscardDraft }: {
  start: ComposeStart; senders: string[]; senderNames: string[]; phone: boolean;
  /** Tells the page that the window covers everything, so its shortcut keys can rest. */
  onFull: (full: boolean) => void;
  onClose: (result: { kind: 'sent' | 'draft' | 'none'; warning?: string | null }) => void;
  onDiscardDraft: (uid: number) => Promise<void>;
}) {
  const { again } = start;
  // What was typed comes back exactly, also half an address.
  const people = again ? (a: string) => a : listed;
  const [form, setForm] = useState({
    fromEmail: start.fromEmail, fromName: again?.fromName || senderNames[0], to: people(start.to), cc: people(start.cc), bcc: people(start.bcc), subject: start.subject,
  });
  const [size, setSize] = useState<Unsent['size']>(again?.size || 'window');
  const [showCopies, setShowCopies] = useState(!!(start.cc || start.bcc));
  const [files, setFiles] = useState<File[]>([]);
  const [kept, setKept] = useState(start.kept);
  const [busy, setBusy] = useState<'send' | 'save' | null>(null);
  const [error, setError] = useState(again?.files.length ? `The page was reloaded. Attach again: ${again.files.join(', ')}` : '');
  const [design, setDesign] = useState<MailDesign>(start.design || 'brand');
  const [designs, setDesigns] = useState(false);
  const [offerText, setOfferText] = useState<MailDesign | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [split, setSplit] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  /** The written text, for everything on screen that depends on it. The editor itself is the truth. */
  const [text, setText] = useState('');
  const [version, setVersion] = useState(0);
  const changed = useRef(!!again?.changed);
  const editor = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const toField = useRef<RecipientHandle>(null);
  const selection = useRef<Range | null>(null);
  const example = useRef<string | null>(null);
  const asked = useRef(false);
  const key = useRef(again?.key || newKey());

  const full = size === 'full', small = size === 'small';
  const set = (patch: Partial<typeof form>) => { changed.current = true; setForm((f) => ({ ...f, ...patch })); };

  /** The text with its line breaks. A hidden editor (preview) would give it without them. */
  const writtenText = useCallback(() => {
    const el = editor.current;
    if (!el) return '';
    const { hidden } = el;
    el.hidden = false;
    const value = el.innerText;
    el.hidden = hidden;
    return value;
  }, []);
  const edited = useCallback(() => { changed.current = true; setText(writtenText()); setVersion((v) => v + 1); }, [writtenText]);
  const putHtml = (html: string) => { if (editor.current) editor.current.innerHTML = html; edited(); };

  const ai = useAiWriter(
    () => {
      const taken = editor.current ? takeBlocks(editor.current) : { text: '', blocks: [] };
      return { to: form.to, fromName: form.fromName, subject: form.subject, body: taken.text, blocks: taken.blocks, html: editor.current?.innerHTML || '', source: start.source };
    },
    ({ html, subject }) => {
      putHtml(html);
      // A reply keeps its subject, or the mail would leave the conversation.
      if (subject !== undefined && !start.source) setForm((f) => ({ ...f, subject }));
    },
  );
  // Nobody is listened to by a panel that is out of sight, also while it is still closing.
  const { hush } = ai;
  useEffect(() => { if (!aiOpen || small) hush.current?.(); }, [aiOpen, small, hush]);

  useEffect(() => {
    // A saved draft comes back from the mail server, so its HTML is cleaned before it enters the page.
    if (editor.current) editor.current.innerHTML = DOMPurify.sanitize(start.html, { FORBID_TAGS: ['style', 'form', 'input', 'button'] });
    setText(writtenText());
    if (!start.design) { try { const last = localStorage.getItem(DESIGN_KEY); if (isMailDesign(last) && !designOf(last).starter) setDesign(last); } catch { /* storage blocked */ } }
    if (start.to || start.ask || again) editor.current?.focus(); else toField.current?.focus();
    if (start.ask && !asked.current) { asked.current = true; ai.run(start.ask, 'first'); }
    const warn = (e: BeforeUnloadEvent) => { if (changed.current) e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { onFull(phone || full); }, [phone, full, onFull]);

  // ───── Kept in this tab, so a reload never clears it ─────

  const over = useRef(false);
  const onClose: typeof closed = (result) => { over.current = true; clearUnsent(); closed(result); };
  const keep = useRef(() => {});
  keep.current = () => {
    if (over.current || !editor.current) return;
    const { fromName, ...head } = form;
    saveUnsent({
      ...start, ...head, ask: undefined, kept, design, html: editor.current.innerHTML,
      again: { fromName, key: key.current, changed: changed.current, size, files: Array.from(new Set([...(again?.files || []), ...files.map((f) => f.name)])) },
    });
  };
  useEffect(() => { const t = setTimeout(() => keep.current(), 250); return () => clearTimeout(t); }, [form, version, kept, files, design, size]);
  useEffect(() => {
    const now = () => keep.current();
    window.addEventListener('pagehide', now);
    return () => window.removeEventListener('pagehide', now);
  }, []);

  // ───── Variables like {{name}} ─────

  const receivers = entriesOf(form.to);
  const oneReceiver = receivers.length === 1 && receivers[0].address && !form.cc.trim() && !form.bcc.trim() ? receivers[0].address : null;
  const tokens = variablesIn(`${form.subject}\n${text}`);
  const variables = useVariables(oneReceiver, tokens);

  // ───── Writing ─────

  const format = (command: string, value?: string) => {
    editor.current?.focus();
    document.execCommand(command, false, value);
    edited();
  };
  const keepSelection = () => {
    const s = window.getSelection();
    selection.current = s?.rangeCount && editor.current?.contains(s.anchorNode) ? s.getRangeAt(0).cloneRange() : null;
  };
  const restoreSelection = () => {
    editor.current?.focus();
    const s = window.getSelection();
    if (!s || !editor.current) return s;
    const range = selection.current || document.createRange();
    if (!selection.current) { range.selectNodeContents(editor.current); range.collapse(false); }
    s.removeAllRanges();
    s.addRange(range);
    return s;
  };
  const addLink = () => {
    const typed = (link || '').trim();
    setLink(null);
    if (!typed) return;
    const url = /^(https?:|mailto:)/i.test(typed) ? typed : `https://${typed}`;
    const s = restoreSelection();
    if (s?.isCollapsed) format('insertHTML', DOMPurify.sanitize(Object.assign(document.createElement('a'), { href: url, textContent: typed }).outerHTML));
    else format('createLink', url);
  };

  const addFiles = (list: FileList | null) => {
    const next = [...files, ...Array.from(list || [])];
    const total = next.reduce((n, f) => n + f.size, 0) + kept.reduce((n, f) => n + f.size, 0);
    if (total > MAX_MAIL_BYTES) { setError('The attached files can be at most 20 MB together.'); return; }
    setError('');
    changed.current = true;
    setFiles(next);
  };

  // Files can be dropped on the window. Beside it, the browser would leave the page and open the file.
  const [dropping, setDropping] = useState(false);
  const carriesFiles = (e: { dataTransfer: DataTransfer | null }) => !!e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files');
  useEffect(() => {
    const stop = (e: DragEvent) => {
      if (!carriesFiles(e) || e.defaultPrevented) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'none';
    };
    window.addEventListener('dragover', stop);
    window.addEventListener('drop', stop);
    return () => { window.removeEventListener('dragover', stop); window.removeEventListener('drop', stop); };
  }, []);

  // ───── Design ─────

  const chooseDesign = (next: MailDesign) => {
    setDesign(next);
    setDesigns(false);
    setVersion((v) => v + 1);
    changed.current = true;
    // Only the everyday looks are remembered; the next mail should not start as an invoice.
    if (!designOf(next).starter) { try { localStorage.setItem(DESIGN_KEY, next); } catch { /* storage blocked */ } }
    const starter = designOf(next).starter;
    const el = editor.current;
    // An example text goes in only where nothing of yours is lost.
    const untouched = !!el && (!writtenText().trim() || el.innerHTML === example.current);
    if (untouched) { putHtml(starter || ''); example.current = starter ? el.innerHTML : null; }
    setOfferText(!untouched && starter ? next : null);
  };
  const addExample = () => {
    const starter = offerText && designOf(offerText).starter;
    setOfferText(null);
    if (starter && editor.current) putHtml(editor.current.innerHTML + starter);
  };

  // ───── Server ─────

  const request = <T = { warning?: string | null },>(as: 'send' | 'draft' | 'preview') => {
    const body = new FormData();
    // A draft keeps {{name}}; the mail and the preview get the real words.
    const fill = (v: string, html = false) => (as === 'draft' ? v : fillVariables(v, variables.values, html));
    Object.entries(form).forEach(([k, v]) => body.append(k, k === 'subject' ? fill(v) : v));
    body.append('html', fill(editor.current?.innerHTML || '', true));
    body.append('text', fill(writtenText()));
    body.append('key', key.current);
    body.append('design', design);
    if (as !== 'send') body.append(as, '1');
    body.append('meta', JSON.stringify({ source: start.source, draftUid: start.draftUid, keep: kept.map(({ folder, uid, index }) => ({ folder, uid, index })) }));
    if (as !== 'preview') files.forEach((f) => body.append('files', f));
    return mailApi<T>('/api/admin/mail/send', { method: 'POST', body });
  };

  const send = async () => {
    if (busy || ai.busy) return;
    if (!form.to.trim() && !form.cc.trim() && !form.bcc.trim()) { setError('Add an email address in To.'); toField.current?.focus(); return; }
    if (tokens.length && variables.loading) { setError('The booking details are still loading. Try again in a second.'); return; }
    const filled = document.createElement('div');
    filled.innerHTML = DOMPurify.sanitize(fillVariables(editor.current?.innerHTML || '', variables.values, true));
    const open = variablesIn(`${fillVariables(form.subject, variables.values)}\n${filled.textContent || ''}`);
    if (open.length) { setError(`Fill in ${open.map((t) => variables.label(t)).join(', ')}, or take ${open.length > 1 ? 'them' : 'it'} out of the mail.`); return; }
    const notes = notesIn(writtenText());
    if (notes.length && !window.confirm(`The mail still has ${notes.slice(0, 3).join(', ')} in it. Send it like this?`)) return;
    if (!form.subject.trim() && !window.confirm('Send this mail without a subject?')) return;
    setBusy('send'); setError('');
    try {
      const result = await request('send');
      changed.current = false;
      onClose({ kind: 'sent', warning: result.warning });
    } catch (e: any) { setError(e.message); setBusy(null); }
  };

  /** Closing keeps the mail as a draft, like Gmail does. */
  const close = async () => {
    if (busy) return;
    if (!changed.current) { onClose({ kind: 'none' }); return; }
    setBusy('save'); setError('');
    try {
      await request('draft');
      changed.current = false;
      onClose({ kind: 'draft' });
    } catch (e: any) { setSize((s) => (s === 'small' ? 'window' : s)); setError(`${e.message} The draft is not saved yet.`); setBusy(null); }
  };

  const discard = async () => {
    if (busy) return;
    if ((changed.current || start.draftUid) && !window.confirm('Throw this mail away?')) return;
    changed.current = false;
    if (start.draftUid) await onDiscardDraft(start.draftUid);
    onClose({ kind: 'none' });
  };

  // ───── Preview: one view, or beside the text in full screen ─────

  const latest = useRef(request);
  latest.current = request;
  const turn = useRef(0);
  const refresh = useCallback(async () => {
    const mine = ++turn.current;
    setPreviewing(true);
    try { const { html } = await latest.current<{ html: string }>('preview'); if (mine === turn.current) { setPreview(html); setError(''); } }
    catch (e: any) { if (mine === turn.current) setError(e.message); }
    if (mine === turn.current) setPreviewing(false);
  }, []);
  const showPreview = () => { setAiOpen(false); setDesigns(false); setSplit(full && window.innerWidth >= 1100); refresh(); };
  const hidePreview = () => { turn.current++; setPreviewing(false); setPreview(null); setSplit(false); };
  const valuesKey = JSON.stringify(variables.values);
  useEffect(() => {
    if (preview === null) return;
    const t = setTimeout(refresh, split ? 900 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, design, form.subject, valuesKey, split]);
  const onlyPreview = preview !== null && !split;

  // ───── Window ─────

  const still = useReducedMotion();
  const present = useIsPresent();
  const controls = useDragControls();
  // A tap on the title bar while the window still slides in would stop it halfway.
  const settled = useRef(false);
  const area = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0), y = useMotionValue(0);
  // A screen with another width (turned tablet, resized browser) has its corner elsewhere: the window goes back there, never out of view.
  useEffect(() => {
    let width = window.innerWidth, t: ReturnType<typeof setTimeout>;
    const home = () => {
      if (window.innerWidth === width) return; // only the keyboard of a phone
      width = window.innerWidth;
      clearTimeout(t);
      t = setTimeout(() => { x.set(0); y.set(0); }, 80);
    };
    window.addEventListener('resize', home);
    return () => { clearTimeout(t); window.removeEventListener('resize', home); };
  }, [x, y]);
  const resize = (next: typeof size) => {
    // Back to its own corner, in step with the new size.
    [x, y].forEach((v) => (still ? v.set(0) : animate(v, 0, { duration: 0.24, ease: [0.25, 0.8, 0.3, 1] })));
    if (next !== 'full' && split) hidePreview();
    if (next === 'full' && preview !== null && window.innerWidth >= 1100) setSplit(true);
    setSize(next);
  };

  // On phones the keyboard covers the page: the window follows the part that is still visible.
  const [view, setView] = useState<{ height: number; top: number } | null>(null);
  useEffect(() => {
    const v = window.visualViewport;
    if (!phone || !v) { setView(null); return; }
    const update = () => setView({ height: v.height, top: v.offsetTop });
    update();
    v.addEventListener('resize', update);
    v.addEventListener('scroll', update);
    return () => { v.removeEventListener('resize', update); v.removeEventListener('scroll', update); };
  }, [phone]);

  const place = phone ? 'inset-x-0 top-0 h-[100dvh] pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]'
    : full ? 'bottom-3 right-3 h-[calc(100dvh-24px)] w-[calc(100vw-24px)] rounded-2xl border border-mail-line'
      : small ? 'bottom-[124px] right-4 h-[50px] w-[340px] [@media(max-height:500px)]:bottom-[70px] rounded-2xl border border-mail-line'
        : 'bottom-4 right-4 h-[min(760px,calc(100dvh-32px))] [@media(max-height:500px)]:bottom-2 [@media(max-height:500px)]:h-[calc(100dvh-16px)] w-[min(800px,calc(100vw-32px))] rounded-2xl border border-mail-line';
  // Its size changes in one glide between small, window and full screen.
  const glide = phone ? '' : 'transition-[width,height,right,bottom] duration-[240ms] ease-[cubic-bezier(.25,.8,.3,1)]';
  // One open part at a time, or they squeeze each other.
  const onlyList = () => { setAiOpen(false); setDesigns(false); setLink(null); };
  const row = 'flex items-center gap-2 border-b border-mail-line px-4';
  const label = 'w-[52px] shrink-0 text-[13px] text-mail-mute';
  const select = 'h-11 min-w-0 cursor-pointer bg-transparent text-base text-mail-ink outline-none md:text-sm [&>option]:bg-mail-card';
  const textButton = 'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-mail-soft transition-colors hover:bg-mail-hover hover:text-mail-ink disabled:opacity-60 [@media(pointer:coarse)]:h-10';
  const tools = [
    ['Bold', Bold, () => format('bold'), 'Ctrl B'], ['Italic', Italic, () => format('italic'), 'Ctrl I'], ['Underline', Underline, () => format('underline'), 'Ctrl U'],
    ['Bulleted list', List, () => format('insertUnorderedList')], ['Numbered list', ListOrdered, () => format('insertOrderedList')],
    ['Add a link', Link2, () => { keepSelection(); setAiOpen(false); setLink(''); }],
  ] as const;

  return createPortal(
    <div className="gk-mail font-sans">
      <div ref={area} aria-hidden className="pointer-events-none fixed inset-2 z-0" />
      <motion.div
        role="dialog" aria-label={start.title} aria-modal={phone || full || undefined}
        initial={still ? { opacity: 0 } : phone ? { y: '100%' } : { opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}
        exit={{ ...(still ? { opacity: 0 } : phone ? { y: '100%' } : { opacity: 0, scale: 0.97 }), transition: { duration: still ? 0 : phone ? 0.2 : 0.14, ease: [0.4, 0, 1, 1] } }}
        transition={{ type: 'spring', stiffness: 420, damping: 38 }}
        drag={phone ? 'y' : full ? false : true} onAnimationComplete={() => { settled.current = true; }} dragSnapToOrigin={phone} dragListener={false} dragControls={controls} dragMomentum={false}
        dragConstraints={phone ? { top: 0, bottom: 0 } : area} dragElastic={phone ? { top: 0, bottom: 0.8 } : 0.05}
        onDragEnd={(_, i) => { if (phone && (i.offset.y > 130 || i.velocity.y > 800)) close(); }}
        onDragOver={(e) => { if (carriesFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; setDropping(true); } }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false); }}
        onDrop={(e) => { if (carriesFiles(e)) { e.preventDefault(); setDropping(false); if (!busy) addFiles(e.dataTransfer.files); } }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            if (link !== null) setLink(null); else if (designs) setDesigns(false); else if (aiOpen) setAiOpen(false); else if (preview !== null) hidePreview(); else if (full) resize('window'); else close();
          }
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); }
        }}
        className={`fixed z-[70] flex flex-col overflow-hidden bg-mail-card text-mail-ink ${present ? '' : 'pointer-events-none'} ${place} ${glide}`}
        style={{ x: phone ? 0 : x, y, boxShadow: phone ? undefined : 'var(--m-float)', ...(view ? { height: view.height, top: view.top } : {}) }}
      >
        {dropping && <div className="m-appear absolute inset-2 z-40 flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-mail-accent bg-mail-tint text-sm font-semibold text-mail-tint-ink"><Paperclip className="h-6 w-6" /> Let go to attach</div>}
        {/* Title bar: the handle of the window */}
        <div onPointerDown={(e) => { if (settled.current && !full && !(e.target as Element).closest('button')) controls.start(e); }} onDoubleClick={(e) => { if (!phone && !(e.target as Element).closest('button')) resize(size === 'window' ? 'full' : 'window'); }}
          className={`relative flex h-12 shrink-0 touch-none select-none items-center gap-1 pl-4 pr-2 ${full ? '' : 'cursor-grab active:cursor-grabbing'} ${small ? '' : 'border-b border-mail-line'}`}>
          {phone && <span aria-hidden className="absolute left-1/2 top-1.5 h-1 w-10 -translate-x-1/2 rounded-full bg-mail-edge" />}
          <h2 className="min-w-0 flex-1 truncate text-[14.5px] font-semibold">{small && form.subject ? form.subject : start.title}</h2>
          {!phone && <>
            <IconButton label={small ? 'Open again' : 'Minimize'} icon={small ? PenLine : Minus} onClick={() => resize(small ? 'window' : 'small')} />
            <IconButton label={full ? 'Smaller window' : 'Full screen'} icon={full ? Minimize2 : Maximize2} onClick={() => resize(full ? 'window' : 'full')} iconClass="!h-4 !w-4" />
          </>}
          <IconButton label="Close and keep as draft" icon={busy === 'save' ? Loader2 : X} iconClass={busy === 'save' ? 'animate-spin' : ''} onClick={close} />
        </div>

        <div className={`min-h-0 flex-1 flex-col ${small ? 'hidden' : 'flex'}`}>
          <div className={`flex min-h-0 flex-1 ${split ? 'divide-x divide-mail-line' : ''}`}>
            <div className="m-scroll flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto [&>*]:shrink-0">
              <div className={row}>
                <label htmlFor="mail-from" className={label}>From</label>
                <select id="mail-from" value={form.fromEmail} onChange={(e) => set({ fromEmail: e.target.value })} className={`${select} flex-1 text-ellipsis`}>
                  {senders.map((s) => <option key={s} value={s}>{phone ? `${s.split('@')[0]}@` : s}</option>)}
                </select>
                <select aria-label="Sender name" data-tip="Name the receiver sees" value={form.fromName} onChange={(e) => set({ fromName: e.target.value })} className={`${select} max-w-[45%] flex-1 text-ellipsis text-mail-soft max-md:max-w-none`}>
                  {senderNames.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <RecipientField ref={toField} id="mail-to" label="To" value={form.to} onChange={(to) => set({ to })} onList={onlyList}>
                {!showCopies && <button type="button" onClick={() => setShowCopies(true)} aria-label="Add Cc or Bcc" className={textButton}>{phone ? 'Cc' : 'Cc, Bcc'}</button>}
              </RecipientField>
              <Grow show={showCopies} className="relative z-[5]">
                <RecipientField id="mail-cc" label="Cc" value={form.cc} onChange={(cc) => set({ cc })} onList={onlyList} />
                <RecipientField id="mail-bcc" label="Bcc" value={form.bcc} onChange={(bcc) => set({ bcc })} onList={onlyList} />
              </Grow>
              <div className={row}>
                <label htmlFor="mail-subject" className={label}>Subject</label>
                <input id="mail-subject" type="text" data-bare value={form.subject} onChange={(e) => set({ subject: e.target.value })} className="h-11 min-w-0 flex-1 text-ellipsis bg-transparent text-base font-medium text-mail-ink outline-none md:text-sm" />
              </div>
              <div className={`${row} min-h-[44px]`}>
                <span className={label}>Design</span>
                <button type="button" onClick={() => { setAiOpen(false); setDesigns(!designs); if (!split) hidePreview(); }} aria-expanded={designs} aria-label={`Design: ${designOf(design).name}. Change`} className={`-ml-2.5 ${textButton} !text-mail-ink`}><LayoutTemplate className="h-4 w-4 text-mail-mute" />{designOf(design).name}<ChevronDown className={`h-3.5 w-3.5 text-mail-mute transition-transform ${designs ? 'rotate-180' : ''}`} /></button>
                <span className="flex-1" />
                <button type="button" onClick={preview === null ? showPreview : hidePreview} aria-pressed={preview !== null} className={textButton}>{previewing && preview === null ? <Loader2 className="h-4 w-4 animate-spin" /> : preview !== null && !split ? <PenLine className="h-4 w-4" /> : <Eye className="h-4 w-4" />}<span className="max-[359px]:sr-only">{preview === null ? 'Preview' : split ? 'Hide preview' : phone ? 'Write' : 'Back to writing'}</span></button>
              </div>
              <Grow show={designs}><DesignPicker design={design} onChoose={chooseDesign} /></Grow>
              {offerText && !designs && (
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-mail-line bg-mail-sunk px-4 py-2 text-[13px] text-mail-soft">
                  <span className="min-w-0 flex-1">Your text stays as it is.</span>
                  <button type="button" onClick={addExample} className="min-h-[28px] font-semibold text-mail-tint-ink hover:underline">Add the example text below it</button>
                  <button type="button" onClick={() => setOfferText(null)} aria-label="Hide" className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-mail-select"><X className="h-3.5 w-3.5" /></button>
                </p>
              )}
              {tokens.length > 0 && !onlyPreview && (
                <section aria-label="Details that are filled in" className="border-b border-mail-line bg-mail-sunk px-4 py-2.5 text-[13px] text-mail-soft">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span className="min-w-0 flex-1">{variables.loading ? 'Looking for the booking…'
                      : !receivers.length ? 'Choose who gets this mail, then the details are filled in.'
                        : !oneReceiver ? 'This mail goes to several people, so type the details yourself.'
                          : !variables.found ? 'This address has no account, so type the details yourself.'
                            : variables.booking ? 'Details are filled in from this booking:' : 'This person has no booking.'}</span>
                    {variables.options.length > 0 && <Menu label="Which booking" align="right" width={300} items={variables.options.map((o) => ({ label: o.label, hint: o.hint, on: o.id === variables.booking?.id, onClick: () => variables.choose(o.id) }))}
                      trigger={({ onClick, open }) => <button type="button" onClick={onClick} aria-haspopup="menu" aria-expanded={open} className="inline-flex h-8 max-w-full items-center gap-1.5 rounded-lg border border-mail-edge bg-mail-card px-2.5 font-medium text-mail-ink"><span className="truncate">{variables.options.find((o) => o.id === variables.booking?.id)?.label}</span><ChevronDown className="h-3.5 w-3.5 shrink-0" /></button>} />}
                  </div>
                  {!variables.loading && receivers.length > 0 && variables.byHand.length > 0 && (
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {variables.byHand.map((t) => <label key={t} className="flex items-center gap-2"><span className="w-[122px] shrink-0 truncate">{variables.label(t)}</span><input type="text" value={variables.typed[t] || ''} onChange={(e) => variables.type(t, e.target.value)} className="h-9 min-w-0 flex-1 rounded-lg border border-mail-edge bg-mail-card px-2.5 text-base text-mail-ink outline-none focus:border-mail-accent md:text-[13px]" /></label>)}
                    </div>
                  )}
                </section>
              )}
              {onlyPreview && <div className="flex-[1_0_auto] bg-white"><MailFrame html={preview} text="" remote dark={false} /></div>}
              <div
                hidden={onlyPreview}
                ref={editor} contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label="Your mail" tabIndex={0} data-bare
                data-placeholder="Write your mail…"
                onInput={edited}
                onPaste={(e) => {
                  // Text copied from a website would bring its fonts and colours along.
                  const pasted = e.clipboardData.getData('text/plain');
                  if (!pasted) return;
                  e.preventDefault();
                  document.execCommand('insertText', false, pasted);
                }}
                className={`m-editor min-h-[160px] flex-[1_0_auto] px-4 py-4 text-base leading-relaxed outline-none md:text-[14.5px] ${full ? 'mx-auto w-full max-w-[760px]' : ''} ${ai.busy ? 'opacity-50' : ''}`}
              />
              {start.source && !onlyPreview && <p className="px-4 pb-3 text-[13px] text-mail-mute">{start.source.mode === 'reply' ? 'The original mail is added below your reply.' : 'The original mail is added below your text.'}</p>}
              {(kept.length > 0 || files.length > 0) && !onlyPreview && (
                <ul className="flex flex-wrap gap-2 px-4 pb-4" aria-label="Attached files">
                  {kept.map((f, i) => <FileCard key={`k${f.index}`} name={f.name} size={f.size} href={`/api/admin/mail/attachment?folder=${f.folder}&uid=${f.uid}&index=${f.index}&view=1`} onRemove={() => { changed.current = true; setKept(kept.filter((_, n) => n !== i)); }} />)}
                  {files.map((f, i) => <FileCard key={`f${f.name}${f.lastModified}${i}`} name={f.name} size={f.size} file={f} onRemove={() => { changed.current = true; setFiles(files.filter((_, n) => n !== i)); }} />)}
                </ul>
              )}
            </div>
            {split && preview !== null && <div aria-label="Preview" className="m-scroll min-h-0 min-w-0 flex-1 overflow-y-auto bg-white"><MailFrame html={preview} text="" remote dark={false} /></div>}
          </div>

          {(error || ai.error) && (
            <p role="alert" className="flex shrink-0 items-center gap-3 bg-mail-bad-bg px-4 py-2 text-[13px] text-mail-bad"><span className="min-w-0 flex-1">{error || ai.error}</span><button type="button" onClick={() => { setError(''); ai.setError(''); }} aria-label="Hide" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md"><X className="h-3.5 w-3.5" /></button></p>
          )}
          <Grow show={aiOpen} className="shrink-0"><AiWriter ai={ai} reply={start.source?.mode === 'reply'} written={!!text.trim()} onClose={() => setAiOpen(false)} /></Grow>
          <Grow show={link !== null} className="shrink-0">
            <form onSubmit={(e) => { e.preventDefault(); addLink(); }} className="flex items-center gap-2 border-t border-mail-line bg-mail-sunk px-3 py-2.5">
              <input autoFocus aria-label="Link address" value={link ?? ''} onChange={(e) => setLink(e.target.value)} placeholder="ghumakkars.in/trips" className="h-10 min-w-0 flex-1 rounded-xl border border-mail-line bg-mail-card px-3 text-base text-mail-ink outline-none placeholder:text-mail-mute focus:border-mail-accent md:text-sm" />
              <button type="submit" className="h-10 rounded-xl bg-mail-solid px-4 text-[13px] font-semibold text-mail-solid-ink">Add link</button>
            </form>
          </Grow>

          <div className="shrink-0 border-t border-mail-line" onMouseDown={(e) => { if ((e.target as HTMLElement).closest('[data-format]')) e.preventDefault(); }}>
            {(!!text.trim() || ai.busy || ai.before) && !onlyPreview && (
              <div role="group" aria-label="Quick changes with AI" className="m-strip m-fade flex items-center gap-1.5 overflow-x-auto px-3 pt-2.5">
                {ai.busy === 'first' ? <span role="status" className="flex h-8 items-center gap-2 text-[13px] text-mail-soft"><Loader2 className="h-4 w-4 animate-spin" /> AI is writing a first version…</span> : <>
                  {CHANGES.map(([name, what]) => <Chip key={name} icon={ai.busy === name ? Loader2 : undefined} disabled={!!ai.busy || !text.trim()} onClick={() => ai.run(what, name)} className={ai.busy === name ? '[&>svg]:animate-spin' : ''}>{name}</Chip>)}
                  {ai.before && !ai.busy && <Chip icon={Undo2} onClick={ai.undo} className="!border-transparent max-md:order-first max-md:!px-2">Undo AI</Chip>}
                </>}
              </div>
            )}
            <div role="toolbar" aria-label="Write and send" className="flex items-center gap-1 px-3 py-2.5">
              <button type="button" onClick={send} disabled={!!busy || !!ai.busy} data-tip="Send" data-keys="Ctrl Enter" className="m-press inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-mail-accent px-4 text-sm font-semibold text-white hover:bg-mail-accent-hover active:bg-mail-accent-press disabled:opacity-60 [@media(pointer:coarse)]:h-11">
                {busy === 'send' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}{busy === 'send' ? 'Sending…' : 'Send'}
              </button>
              <button type="button" onClick={() => { if (!split) hidePreview(); setLink(null); setDesigns(false); setAiOpen(!aiOpen); }} aria-expanded={aiOpen} aria-label="Write with AI" className={`ml-1 mr-1 inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border px-3 text-sm font-semibold transition-colors [@media(pointer:coarse)]:h-11 ${aiOpen ? 'border-mail-tint-ink bg-mail-tint text-mail-tint-ink' : 'border-mail-edge bg-mail-card text-mail-ink hover:bg-mail-hover'}`}><Sparkles className="h-4 w-4" /><span><span className="max-sm:hidden">Write with </span>AI</span></button>
              <div className="m-strip m-fade flex min-w-0 flex-1 items-center overflow-x-auto">
                {tools.map(([name, Icon, run, shortcut]) => <span key={name} data-format className="flex"><IconButton label={name} keys={shortcut} icon={Icon} disabled={onlyPreview} onClick={run} iconClass="!h-4 !w-4" /></span>)}
                <IconButton label="Attach files" icon={Paperclip} onClick={() => picker.current?.click()} className="max-md:order-first" iconClass="!h-4 !w-4" />
                <Menu label="Insert a detail" width={230} items={MAIL_VARIABLES.map((v) => ({ label: v.label, hint: `{{${v.key}}}`, onClick: () => { restoreSelection(); format('insertText', `{{${v.key}}}`); } }))}
                  trigger={({ onClick }) => <span data-format className="flex"><IconButton label="Insert a detail, like the name" icon={Braces} disabled={onlyPreview} onClick={(e) => { keepSelection(); onClick(e); }} iconClass="!h-4 !w-4" /></span>} />
              </div>
              <input ref={picker} type="file" multiple className="hidden" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
              <IconButton label="Throw away" icon={Trash2} danger onClick={discard} />
            </div>
          </div>
        </div>
      </motion.div>
    </div>,
    document.body,
  );
}
