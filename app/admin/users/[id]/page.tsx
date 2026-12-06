'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient, getSessionUser } from '@/lib/supabase/client';
import type { GoogleIdentity } from '@/lib/google-identity';
import {
  Activity,
  AlertCircle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  Bold,
  Calendar,
  CheckCircle,
  ChevronDown,
  Copy,
  Edit,
  Eye,
  Gift,
  Hash,
  Image as ImageIcon,
  IndianRupee,
  Info,
  Italic,
  Link2,
  LogIn,
  Mail,
  MessageCircle,
  MoreHorizontal,
  Package,
  Paperclip,
  Phone,
  Send,
  ShieldCheck,
  Trash2,
  Underline,
  User,
  Users,
  Wallet,
  X,
  XCircle,
  UserRound,
} from 'lucide-react';

type EmailAttachment = { id: string; name: string; type: string; size: number; content: string };

type TabKey = 'overview' | 'bookings' | 'activity';

const pageShell = 'min-h-screen bg-[#F7F8FC] text-[#17171C]';
const cardCls = 'rounded-2xl border border-[#E7E8EE] bg-white shadow-[0_8px_24px_rgba(23,23,28,0.04)]';
const inputCls = 'h-11 w-full rounded-xl border border-[#DADCE5] bg-white px-3 text-sm text-[#17171C] outline-none transition placeholder:text-[#9A9DA8] focus:border-[#8758F6] focus:ring-4 focus:ring-[#8758F6]/10 disabled:bg-[#F7F8FC]';
const textareaCls = 'min-h-[96px] w-full rounded-xl border border-[#DADCE5] bg-white px-3 py-2.5 text-sm text-[#17171C] outline-none transition placeholder:text-[#9A9DA8] focus:border-[#8758F6] focus:ring-4 focus:ring-[#8758F6]/10';

/* Motion for this page only (kept here so shared CSS stays untouched). */
const EASE = 'cubic-bezier(.2,.8,.2,1)';
const PAGE_STYLES = `
@keyframes ud-rise { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
@keyframes ud-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes ud-fade-out { from { opacity: 1; } to { opacity: 0; } }
@keyframes ud-sheet-in { from { transform: translateY(100%); } to { transform: none; } }
@keyframes ud-sheet-out { from { transform: none; } to { transform: translateY(100%); } }
@keyframes ud-pop-in { from { opacity: 0; transform: translateY(8px) scale(.97); } to { opacity: 1; transform: none; } }
@keyframes ud-pop-out { from { opacity: 1; transform: none; } to { opacity: 0; transform: translateY(8px) scale(.97); } }
@keyframes ud-menu { from { opacity: 0; transform: translateY(-4px) scale(.97); } to { opacity: 1; transform: none; } }
@keyframes ud-shimmer { from { background-position: -200% 0; } to { background-position: 200% 0; } }
.ud-rise { animation: ud-rise .45s ${EASE} both; }
.ud-fade { animation: ud-fade .3s ease both; }
.ud-backdrop { animation: ud-fade .22s ease both; }
.ud-backdrop[data-closing] { animation: ud-fade-out .2s ease both; }
.ud-sheet { animation: ud-sheet-in .34s ${EASE} both; }
.ud-sheet[data-closing] { animation: ud-sheet-out .22s ease-in both; }
@media (min-width: 640px) {
  .ud-sheet { animation-name: ud-pop-in; animation-duration: .26s; }
  .ud-sheet[data-closing] { animation-name: ud-pop-out; animation-duration: .18s; }
}
.ud-menu { transform-origin: top right; animation: ud-menu .16s ${EASE} both; }
.ud-toast { animation: ud-pop-in .3s ${EASE} both; }
.ud-skel { background: linear-gradient(90deg,#ECEDF2 0%,#F6F7FA 40%,#ECEDF2 80%); background-size: 200% 100%; animation: ud-shimmer 1.4s linear infinite; }
html[data-admin-theme="dark"] .ud-skel { background-image: linear-gradient(90deg,rgb(255 255 255/.05) 0%,rgb(255 255 255/.1) 40%,rgb(255 255 255/.05) 80%); }
html[data-admin-theme="dark"] .ud-toast-surface { box-shadow: 0 0 0 1px rgb(255 255 255/.08), 0 16px 48px rgb(0 0 0/.5); background-color: #1f2734; }
@media (prefers-reduced-motion: reduce) {
  .ud-rise, .ud-fade, .ud-backdrop, .ud-sheet, .ud-menu, .ud-toast, .ud-skel { animation: none !important; }
}
`;

function PageStyles() {
  return <style dangerouslySetInnerHTML={{ __html: PAGE_STYLES }} />;
}

// Counted, so a sheet opening another sheet doesn't unlock the page early.
let scrollLocks = 0;
let scrollPrev = '';
function lockScroll() {
  if (scrollLocks++ === 0) {
    scrollPrev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  return () => {
    if (--scrollLocks === 0) document.body.style.overflow = scrollPrev;
  };
}

/** Locks page scroll while a sheet is open and returns a close() that animates out first. */
function useAnimatedClose(onClose: () => void, duration = 200) {
  const [closing, setClosing] = useState(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => lockScroll(), []);
  const close = useCallback(() => {
    setClosing((was) => {
      if (!was) window.setTimeout(() => closeRef.current(), duration);
      return true;
    });
  }, [duration]);
  return { closing, close };
}

const EMPTY_VALUES = new Set(['Not provided', '—', '']);
function isEmptyValue(value: React.ReactNode) {
  return typeof value === 'string' && EMPTY_VALUES.has(value);
}

function formatCurrency(value: unknown) {
  return `₹${Number(value || 0).toLocaleString('en-IN')}`;
}

function formatDate(value: string | null | undefined, options?: Intl.DateTimeFormatOptions, fallback = 'Not provided') {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return date.toLocaleDateString('en-IN', options || { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return 'Not provided';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not provided';
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** "3 days ago" style, or '' when unknown. */
function timeAgo(value: string | null | undefined) {
  if (!value) return '';
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return '';
  const diff = Math.max(0, Date.now() - then);
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'Just now';
  if (min < 60) return `${min} min ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} hr ago`;
  const day = Math.floor(hr / 24);
  if (day < 30) return day === 1 ? 'Yesterday' : `${day} days ago`;
  const month = Math.floor(day / 30.44);
  if (month < 12) return month === 1 ? '1 month ago' : `${month} months ago`;
  const year = Math.floor(day / 365.25);
  return year === 1 ? '1 year ago' : `${year} years ago`;
}

function ageFrom(value: string | null | undefined) {
  if (!value) return null;
  const dob = new Date(value);
  if (Number.isNaN(dob.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  if (now.getMonth() < dob.getMonth() || (now.getMonth() === dob.getMonth() && now.getDate() < dob.getDate())) age -= 1;
  return age >= 0 && age < 130 ? age : null;
}

function displayValue(value: unknown) {
  if (value === null || value === undefined || value === '') return 'Not provided';
  return String(value);
}

function getFullName(user: any) {
  return String(user?.full_name || [user?.first_name, user?.last_name].filter(Boolean).join(' ') || user?.email || 'Unnamed user');
}

function maskAadhaar(value: string | null | undefined) {
  if (!value) return 'Not provided';
  const digits = String(value).replace(/\D/g, '');
  if (digits.length < 4) return '••••';
  return `•••• •••• ${digits.slice(-4)}`;
}

function statusLabel(status: string | null | undefined) {
  const raw = status || 'pending';
  if (raw === 'seat_locked') return 'Seat Locked';
  return raw.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function statusClasses(status: string | null | undefined) {
  switch (status) {
    case 'confirmed':
    case 'completed':
    case 'verified':
      return 'border-green-200 bg-green-50 text-green-700';
    case 'seat_locked':
    case 'pending':
      return 'border-orange-200 bg-orange-50 text-orange-700';
    case 'cancelled':
    case 'rejected':
    case 'failed':
      return 'border-red-200 bg-red-50 text-red-700';
    default:
      return 'border-[#E7E8EE] bg-[#FAFAFD] text-[#666873]';
  }
}

function Button({
  children,
  variant = 'secondary',
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' | 'ghost' }) {
  const variants = {
    primary: 'border-[#8758F6] bg-[#8758F6] text-white hover:bg-[#7647E8]',
    secondary: 'border-[#DADCE5] bg-white text-[#17171C] hover:border-[#C9CBD6] hover:bg-[#FAFAFD]',
    danger: 'border-red-200 bg-white text-red-600 hover:bg-red-50',
    ghost: 'border-transparent bg-transparent text-[#666873] hover:bg-[#F7F8FC] hover:text-[#17171C]',
  };

  return (
    <button
      {...props}
      className={`inline-flex h-10 select-none items-center justify-center gap-2 whitespace-nowrap rounded-xl border px-3.5 text-sm font-semibold outline-none transition duration-150 focus-visible:ring-4 focus-visible:ring-[#8758F6]/15 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-55 disabled:active:scale-100 ${variants[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

function Badge({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold ${className}`}>
      {children}
    </span>
  );
}

function SectionCard({ title, icon, badge, children, className = '', bodyClassName = 'p-5' }: { title: string; icon?: React.ReactNode; badge?: React.ReactNode; children: React.ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <section className={`${cardCls} overflow-hidden ${className}`}>
      <div className="flex min-h-[60px] items-center justify-between gap-3 border-b border-[#EEF0F4] px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          {icon && <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[#F5F1FF] [&>svg]:h-[18px] [&>svg]:w-[18px]">{icon}</span>}
          <h2 className="truncate whitespace-nowrap text-[15px] font-semibold tracking-[-0.01em] text-[#17171C]">{title}</h2>
        </div>
        {badge}
      </div>
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

/** Muted text for missing data, so real values stand out. */
function Value({ value, capitalize = false, mono = false }: { value: React.ReactNode; capitalize?: boolean; mono?: boolean }) {
  if (isEmptyValue(value)) return <span className="font-normal text-[#B0B3BD]">Not added</span>;
  return <span className={`${capitalize ? 'capitalize' : ''} ${mono ? 'font-mono text-[13px]' : ''}`}>{value}</span>;
}

function DetailItem({ label, value, capitalize, mono, onCopy, wide = false }: { label: string; value: React.ReactNode; capitalize?: boolean; mono?: boolean; onCopy?: () => void; wide?: boolean }) {
  const canCopy = Boolean(onCopy) && !isEmptyValue(value);
  return (
    <div className={`group/item flex min-h-[48px] min-w-0 items-center justify-between gap-4 py-2.5 sm:block sm:min-h-0 sm:py-0 ${wide ? 'sm:col-span-full' : ''}`}>
      <dt className="shrink-0 text-[13px] text-[#6B6E7A] sm:text-[12px] sm:font-medium sm:text-[#8A8D99]">{label}</dt>
      <dd className="flex min-w-0 items-center justify-end gap-1.5 text-sm font-medium text-[#17171C] sm:mt-1 sm:justify-start">
        <span className={`min-w-0 text-right sm:text-left ${wide ? 'sm:whitespace-normal sm:break-words' : 'truncate'}`}><Value value={value} capitalize={capitalize} mono={mono} /></span>
        {canCopy && (
          <button
            type="button"
            onClick={onCopy}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#9A9DA8] transition hover:bg-[#F5F1FF] hover:text-[#8758F6] active:scale-90 sm:h-6 sm:w-6 sm:opacity-0 sm:group-hover/item:opacity-100 sm:focus-visible:opacity-100"
            aria-label={`Copy ${label.toLowerCase()}`}
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
        )}
      </dd>
    </div>
  );
}

/** A titled block of details: list rows on phones, a grid on larger screens, title beside the grid on wide screens. */
function DetailGroup({ title, children, last = false, cols = 2 }: { title: string; children: React.ReactNode; last?: boolean; cols?: 2 | 3 }) {
  return (
    <div className={`xl:grid xl:grid-cols-[132px_minmax(0,1fr)] xl:gap-6 ${last ? '' : 'mb-5 border-b border-[#F0F1F5] pb-5 sm:mb-6 sm:pb-6'}`}>
      <p className="mb-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A8D99] sm:mb-3.5 xl:mb-0 xl:pt-0.5">{title}</p>
      <dl className={`divide-y divide-[#F3F4F7] sm:grid sm:gap-x-8 sm:gap-y-5 sm:divide-y-0 ${cols === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>{children}</dl>
    </div>
  );
}

/** Round icon tile used for quick actions on phones. */
function QuickAction({ label, icon, href, onClick, external = false }: { label: string; icon: React.ReactNode; href?: string; onClick?: () => void; external?: boolean }) {
  const disabled = !href && !onClick;
  const inner = (
    <>
      <span className={`flex h-[52px] w-[52px] items-center justify-center rounded-[18px] transition duration-150 ${disabled ? 'bg-[#F4F4F7] text-[#B0B3BD]' : 'bg-gradient-to-b from-[#F5F0FF] to-[#EDE5FF] text-[#7A48F0] shadow-[inset_0_0_0_1px_rgba(135,88,246,0.10)] group-hover:to-[#E6DBFF] group-active:scale-90'}`}>{icon}</span>
      <span className={`text-[11.5px] font-semibold ${disabled ? 'text-[#B0B3BD]' : 'text-[#3F4250]'}`}>{label}</span>
    </>
  );
  const cls = 'group flex flex-col items-center gap-1.5 rounded-2xl py-1 outline-none focus-visible:ring-4 focus-visible:ring-[#8758F6]/15';
  if (href) {
    return <a href={href} className={cls} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{inner}</a>;
  }
  return <button type="button" onClick={onClick} disabled={disabled} className={`${cls} disabled:cursor-not-allowed`}>{inner}</button>;
}

function Field({ label, children, className = '' }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-xs font-medium text-[#4F5260]">{label}</span>
      {children}
    </label>
  );
}

function RichEmailEditor({ html, onChange, onAddFiles }: { html: string; onChange: (html: string, text: string) => void; onAddFiles: (files: FileList | null, inline?: boolean) => void }) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== html) editorRef.current.innerHTML = html;
  }, [html]);

  const emitChange = () => onChange(editorRef.current?.innerHTML || '', editorRef.current?.innerText || '');
  const format = (command: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    emitChange();
  };
  const addLink = () => {
    const url = window.prompt('Paste the link URL');
    if (!url) return;
    format('createLink', /^https?:\/\//i.test(url) ? url : `https://${url}`);
  };
  const tool = 'flex h-8 w-8 items-center justify-center rounded-lg text-[#565966] transition hover:bg-white hover:text-[#8758F6] hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-[#8758F6]/20';

  return (
    <div className="overflow-hidden rounded-2xl border border-[#DADCE5] bg-white transition focus-within:border-[#8758F6] focus-within:ring-4 focus-within:ring-[#8758F6]/10">
      <div className="flex flex-wrap items-center gap-1 border-b border-[#E7E8EE] bg-[#F7F8FC] px-2.5 py-2" role="toolbar" aria-label="Email formatting">
        <button type="button" className={tool} onClick={() => format('bold')} title="Bold"><Bold className="h-4 w-4" /></button>
        <button type="button" className={tool} onClick={() => format('italic')} title="Italic"><Italic className="h-4 w-4" /></button>
        <button type="button" className={tool} onClick={() => format('underline')} title="Underline"><Underline className="h-4 w-4" /></button>
        <span className="mx-1 h-5 w-px bg-[#DADCE5]" />
        <select aria-label="Text style" defaultValue="p" onChange={(event) => format('formatBlock', event.target.value)} className="h-8 rounded-lg border-0 bg-transparent px-2 text-xs font-semibold text-[#565966] outline-none hover:bg-white">
          <option value="p">Normal text</option><option value="h2">Heading</option><option value="h3">Subheading</option>
        </select>
        <span className="mx-1 h-5 w-px bg-[#DADCE5]" />
        <button type="button" className={tool} onClick={() => format('insertUnorderedList')} title="Bulleted list"><span className="text-base font-bold">•≡</span></button>
        <button type="button" className={tool} onClick={() => format('insertOrderedList')} title="Numbered list"><span className="text-xs font-bold">1.≡</span></button>
        <button type="button" className={tool} onClick={() => format('justifyLeft')} title="Align left"><AlignLeft className="h-4 w-4" /></button>
        <button type="button" className={tool} onClick={() => format('justifyCenter')} title="Align center"><AlignCenter className="h-4 w-4" /></button>
        <button type="button" className={tool} onClick={() => format('justifyRight')} title="Align right"><AlignRight className="h-4 w-4" /></button>
        <span className="mx-1 h-5 w-px bg-[#DADCE5]" />
        <button type="button" className={tool} onClick={addLink} title="Insert link"><Link2 className="h-4 w-4" /></button>
        <button type="button" className={tool} onClick={() => imageInputRef.current?.click()} title="Insert image"><ImageIcon className="h-4 w-4" /></button>
        <button type="button" className={tool} onClick={() => fileInputRef.current?.click()} title="Attach files"><Paperclip className="h-4 w-4" /></button>
        <button type="button" className={`${tool} ml-auto`} onClick={() => format('removeFormat')} title="Clear formatting"><span className="text-xs font-bold">Tx</span></button>
        <input ref={imageInputRef} className="hidden" type="file" accept="image/png,image/jpeg,image/gif,image/webp" multiple onChange={(e) => { onAddFiles(e.target.files, true); e.target.value = ''; }} />
        <input ref={fileInputRef} className="hidden" type="file" multiple onChange={(e) => { onAddFiles(e.target.files); e.target.value = ''; }} />
      </div>
      <div ref={editorRef} contentEditable suppressContentEditableWarning onInput={emitChange} data-placeholder="Write your email here…" className="min-h-[280px] max-h-[460px] overflow-y-auto px-5 py-4 text-[15px] leading-7 text-[#25262C] outline-none empty:before:pointer-events-none empty:before:text-[#9A9DA8] empty:before:content-[attr(data-placeholder)] [&_a]:text-[#7040DD] [&_a]:underline [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-bold [&_h3]:mb-2 [&_h3]:text-lg [&_h3]:font-semibold [&_img]:my-3 [&_img]:max-h-80 [&_img]:max-w-full [&_img]:rounded-xl [&_li]:ml-5 [&_ol]:list-decimal [&_p]:mb-3 [&_ul]:list-disc" />
      <div className="border-t border-[#EEF0F4] px-4 py-2 text-xs text-[#8A8D99]">Formatting is preserved in the delivered email. Images can be inserted inline; other files appear as attachments.</div>
    </div>
  );
}

function ModalShell({
  title,
  subtitle,
  icon,
  children,
  footer,
  onClose,
  width = 'max-w-2xl',
}: {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  footer: React.ReactNode;
  onClose: () => void;
  width?: string;
}) {
  const { closing, close } = useAnimatedClose(onClose);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [close]);

  return (
    <div
      className="ud-backdrop fixed inset-0 z-50 flex items-end justify-center bg-[#0F1020]/45 p-0 backdrop-blur-[3px] sm:items-center sm:p-4"
      data-closing={closing ? '' : undefined}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={close}
    >
      <div
        className={`ud-sheet flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[28px] bg-white shadow-[0_-12px_48px_rgba(15,16,32,0.18)] sm:max-h-[86vh] sm:rounded-[22px] sm:shadow-[0_24px_80px_rgba(15,16,32,0.22)] ${width}`}
        data-closing={closing ? '' : undefined}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
          <span className="h-1.5 w-10 rounded-full bg-[#DADCE5]" />
        </div>
        <div className="flex min-h-[64px] items-center justify-between gap-4 border-b border-[#EEF0F4] px-5 py-3 sm:min-h-[72px] sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            {icon && <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F1EBFF] text-[#8758F6]">{icon}</div>}
            <div className="min-w-0">
              <h2 className="truncate text-[17px] font-semibold tracking-[-0.01em] text-[#17171C]">{title}</h2>
              {subtitle && <p className="mt-0.5 text-[13px] leading-5 text-[#666873]">{subtitle}</p>}
            </div>
          </div>
          <button type="button" onClick={close} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F4F5F8] text-[#4F5260] outline-none transition hover:bg-[#ECEDF2] focus-visible:ring-4 focus-visible:ring-[#8758F6]/15 active:scale-90" aria-label="Close">
            <X className="h-[18px] w-[18px]" />
          </button>
        </div>
        <div className="flex-1 overscroll-contain overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        <div className="flex gap-2 border-t border-[#EEF0F4] bg-white px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3.5 sm:justify-end sm:px-6 sm:pb-4 [&>*]:h-11 [&>*]:flex-1 sm:[&>*]:h-10 sm:[&>*]:flex-none">{footer}</div>
      </div>
    </div>
  );
}

/** Phone action sheet (bottom) for the "more" actions. */
function ActionSheet({ title, onClose, children }: { title: string; onClose: () => void; children: (close: () => void) => React.ReactNode }) {
  const { closing, close } = useAnimatedClose(onClose);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [close]);
  return (
    <div className="ud-backdrop fixed inset-0 z-50 flex items-end bg-[#0F1020]/45 backdrop-blur-[3px]" data-closing={closing ? '' : undefined} onMouseDown={close} role="dialog" aria-modal="true" aria-label={title}>
      <div className="ud-sheet w-full px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]" data-closing={closing ? '' : undefined} onMouseDown={(event) => event.stopPropagation()}>
        <div className="overflow-hidden rounded-[22px] bg-white shadow-xl">
          <p className="border-b border-[#F0F1F5] px-4 py-3 text-center text-xs font-semibold text-[#8A8D99]">{title}</p>
          <div role="menu">{children(close)}</div>
        </div>
        <button type="button" onClick={close} className="mt-2 h-12 w-full rounded-[18px] bg-white text-[15px] font-semibold text-[#17171C] shadow-xl transition active:scale-[0.98]">Cancel</button>
      </div>
    </div>
  );
}

export default function AdminUserDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const supabase = createClient();

  const [user, setUser] = useState<any>(null);
  const [authUser, setAuthUser] = useState<any>(null);
  const [google, setGoogle] = useState<GoogleIdentity | null>(null);
  const [bookings, setBookings] = useState<any[]>([]);
  const [activities, setActivities] = useState<any[]>([]);
  const [referrer, setReferrer] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<TabKey>('overview');

  const [showEditModal, setShowEditModal] = useState(false);
  const [showWalletModal, setShowWalletModal] = useState(false);
  const [showCouponModal, setShowCouponModal] = useState(false);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [showReminderModal, setShowReminderModal] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showMoreSheet, setShowMoreSheet] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [impersonating, setImpersonating] = useState(false);
  const [impersonateLink, setImpersonateLink] = useState<string | null>(null);

  const [editForm, setEditForm] = useState<any>(null);
  const [walletAmount, setWalletAmount] = useState('');
  const [walletAction, setWalletAction] = useState<'add' | 'set'>('add');
  const [couponAmount, setCouponAmount] = useState('');
  const [couponExpiry, setCouponExpiry] = useState('');
  const [couponDescription, setCouponDescription] = useState('Get ₹500 Discount on next booking');
  const [selectedBooking, setSelectedBooking] = useState<any>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [emailSenders, setEmailSenders] = useState<Array<{ email: string; label: string }>>([]);
  const [emailSenderNames, setEmailSenderNames] = useState<string[]>([]);
  const [emailSender, setEmailSender] = useState('support@ghumakkars.in');
  const [emailSenderName, setEmailSenderName] = useState('Ghumakkars Support');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailMessage, setEmailMessage] = useState('');
  const [emailHtml, setEmailHtml] = useState('');
  const [emailAttachments, setEmailAttachments] = useState<EmailAttachment[]>([]);
  const [emailInstruction, setEmailInstruction] = useState('');
  const [emailLength, setEmailLength] = useState<'short' | 'standard' | 'detailed'>('standard');
  const [showAiPanel, setShowAiPanel] = useState(false);
  const [showEmailPreview, setShowEmailPreview] = useState(false);
  const [emailGenerating, setEmailGenerating] = useState(false);
  const [emailSending, setEmailSending] = useState(false);
  const [emailDraftGenerated, setEmailDraftGenerated] = useState(false);
  const [emailDraftUpdated, setEmailDraftUpdated] = useState(false);

  useEffect(() => {
    checkUser();
    fetchUserDetails();
  }, [params.id]);

  useEffect(() => {
    if (!showMoreMenu) return;
    const handleClick = (event: MouseEvent) => {
      // The menu is rendered in two places (desktop header, phone tiles).
      const target = event.target as HTMLElement | null;
      if (!target?.closest?.('[data-more-menu]')) setShowMoreMenu(false);
    };
    const handleKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setShowMoreMenu(false); };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [showMoreMenu]);

  // Toasts dismiss themselves; errors stay a little longer.
  useEffect(() => {
    if (!actionMessage) return;
    const timer = window.setTimeout(() => setActionMessage(null), actionMessage.type === 'error' ? 6000 : 3500);
    return () => window.clearTimeout(timer);
  }, [actionMessage]);

  const checkUser = async () => {
    const { data: { user: currentUser } } = await getSessionUser(supabase);
    if (!currentUser) {
      router.push('/auth/signin?redirect=/admin/users');
      return;
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', currentUser.id)
      .single();

    if (!profile || profile.role !== 'admin') {
      router.push('/');
    }
  };

  const fetchUserDetails = async () => {
    try {
      const response = await fetch(`/api/admin/users/${params.id}`);
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to fetch user details');
      }

      const data = await response.json();
      setUser(data.user);
      setAuthUser(data.authUser);
      setGoogle(data.google || null);
      setBookings(data.bookings || []);
      setActivities(data.activities || []);
      setReferrer(data.referrer || null);
      setEditForm(data.user);
      setLoading(false);
    } catch (error: any) {
      console.error('Error fetching user details:', error);
      setError(error.message || 'Failed to load user details');
      setLoading(false);
    }
  };

  const handleUpdateUser = async () => {
    setActionLoading(true);
    setActionMessage(null);
    try {
      const response = await fetch(`/api/admin/users/${params.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editForm),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to update user');
      }

      const data = await response.json();
      setUser(data.user);
      setEditForm(data.user);
      setShowEditModal(false);
      setActionMessage({ type: 'success', text: 'User updated successfully.' });
      setTimeout(() => setActionMessage(null), 3000);
      await fetchUserDetails();
      setActiveTab('activity');
    } catch (error: any) {
      setActionMessage({ type: 'error', text: error.message });
    } finally {
      setActionLoading(false);
    }
  };

  const handleUpdateWallet = async () => {
    if (!walletAmount || isNaN(parseFloat(walletAmount))) {
      setActionMessage({ type: 'error', text: 'Please enter a valid amount' });
      return;
    }

    setActionLoading(true);
    setActionMessage(null);
    try {
      const response = await fetch(`/api/admin/users/${params.id}/wallet`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: walletAmount, action: walletAction }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to update wallet');
      }

      const data = await response.json();
      setUser({ ...user, wallet_balance: data.wallet_balance });
      setShowWalletModal(false);
      setWalletAmount('');
      setActionMessage({ type: 'success', text: `Wallet ${walletAction === 'add' ? 'credited' : 'updated'} successfully.` });
      setTimeout(() => setActionMessage(null), 3000);
      await fetchUserDetails();
      setActiveTab('activity');
    } catch (error: any) {
      setActionMessage({ type: 'error', text: error.message });
    } finally {
      setActionLoading(false);
    }
  };

  const handleGenerateCoupon = async () => {
    if (!couponAmount || isNaN(parseFloat(couponAmount))) {
      setActionMessage({ type: 'error', text: 'Please enter a valid discount amount' });
      return;
    }

    setActionLoading(true);
    setActionMessage(null);
    try {
      const response = await fetch(`/api/admin/users/${params.id}/generate-coupon`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          discountAmount: couponAmount,
          expiryDate: couponExpiry || null,
          description: couponDescription,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to generate coupon');
      }

      const data = await response.json();
      setShowCouponModal(false);
      setCouponAmount('');
      setCouponExpiry('');
      setActionMessage({ type: 'success', text: data.warning || 'Coupon generated and email sent successfully.' });
      setTimeout(() => setActionMessage(null), 5000);
      await fetchUserDetails();
      setActiveTab('activity');
    } catch (error: any) {
      setActionMessage({ type: 'error', text: error.message });
    } finally {
      setActionLoading(false);
    }
  };

  const handleSendReminder = async () => {
    if (!selectedBooking) {
      setActionMessage({ type: 'error', text: 'Please select a booking' });
      return;
    }

    setActionLoading(true);
    setActionMessage(null);
    try {
      const response = await fetch(`/api/admin/users/${params.id}/send-payment-reminder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookingId: selectedBooking.id }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to send reminder');
      }

      setShowReminderModal(false);
      setSelectedBooking(null);
      setActionMessage({ type: 'success', text: 'Payment reminder sent successfully.' });
      setTimeout(() => setActionMessage(null), 3000);
      await fetchUserDetails();
      setActiveTab('activity');
    } catch (error: any) {
      setActionMessage({ type: 'error', text: error.message });
    } finally {
      setActionLoading(false);
    }
  };

  const loadEmailSenders = async () => {
    if (emailSenders.length > 0) return;
    const response = await fetch('/api/admin/email-senders');
    if (!response.ok) {
      throw new Error('Could not load sender addresses');
    }
    const data = await response.json();
    setEmailSenders(data.senders || []);
    setEmailSenderNames(data.senderNames || []);
    if (data.senders?.some((sender: any) => sender.email === 'support@ghumakkars.in')) {
      setEmailSender('support@ghumakkars.in');
    } else if (data.senders?.[0]?.email) {
      setEmailSender(data.senders[0].email);
    }
    if (data.senderNames?.includes('Ghumakkars Support')) {
      setEmailSenderName('Ghumakkars Support');
    }
  };

  const openEmailComposer = async () => {
    setShowMoreMenu(false);
    setShowEmailModal(true);
    setShowEmailPreview(false);
    setEmailDraftGenerated(false);
    setEmailDraftUpdated(false);
    setEmailSubject('');
    setEmailMessage('');
    setEmailHtml('');
    setEmailAttachments([]);
    setEmailInstruction('');
    setShowAiPanel(false);
    try {
      await loadEmailSenders();
    } catch (error: any) {
      setActionMessage({ type: 'error', text: error.message || 'Could not load sender addresses' });
    }
  };

  const handleGenerateEmailDraft = async (transform?: string) => {
    if (!emailInstruction.trim() && !transform) {
      setActionMessage({ type: 'error', text: 'Tell AI what the email should say.' });
      return;
    }

    setEmailGenerating(true);
    setActionMessage(null);
    try {
      const response = await fetch(`/api/admin/users/${params.id}/email/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instruction: emailInstruction,
          length: emailLength,
          senderEmail: emailSender,
          senderName: emailSenderName,
          existingSubject: emailSubject,
          existingBody: emailMessage,
          transform,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Draft could not be generated');
      setEmailSubject(data.subject || '');
      setEmailMessage(data.body || '');
      setEmailHtml(String(data.body || '').split(/\n{2,}/).map((p: string) => `<p>${p.replace(/\n/g, '<br>')}</p>`).join(''));
      setEmailDraftGenerated(true);
      setEmailDraftUpdated(true);
      setTimeout(() => setEmailDraftUpdated(false), 1600);
    } catch (error: any) {
      setActionMessage({ type: 'error', text: error.message || 'Generation failed. Your draft was preserved.' });
    } finally {
      setEmailGenerating(false);
    }
  };

  const handleSendComposedEmail = async () => {
    setEmailSending(true);
    setActionMessage(null);
    try {
      const response = await fetch(`/api/admin/users/${params.id}/email/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderEmail: emailSender,
          senderName: emailSenderName,
          subject: emailSubject,
          message: emailMessage,
          html: emailHtml,
          attachments: emailAttachments,
          idempotencyKey: `${params.id}:${Date.now()}:${Math.random().toString(36).slice(2)}`,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Email could not be sent. Your draft has been preserved.');
      setActionMessage({ type: 'success', text: `Email sent to ${data.recipient || user.email}` });
      setShowEmailModal(false);
      setShowEmailPreview(false);
      setTimeout(() => setActionMessage(null), 4000);
      await fetchUserDetails();
      setActiveTab('activity');
    } catch (error: any) {
      setActionMessage({ type: 'error', text: error.message || 'Email could not be sent. Your draft has been preserved.' });
    } finally {
      setEmailSending(false);
    }
  };

  const handleEmailFiles = async (files: FileList | null, inline = false) => {
    if (!files?.length) return;
    const selected = Array.from(files);
    const currentSize = emailAttachments.reduce((total, file) => total + file.size, 0);
    if (emailAttachments.length + selected.length > 8) {
      setActionMessage({ type: 'error', text: 'You can add up to 8 files per email.' });
      return;
    }
    if (selected.some((file) => file.size > 5 * 1024 * 1024) || currentSize + selected.reduce((sum, file) => sum + file.size, 0) > 12 * 1024 * 1024) {
      setActionMessage({ type: 'error', text: 'Each file must be under 5 MB and the total must stay under 12 MB.' });
      return;
    }
    const encoded = await Promise.all(selected.map((file) => new Promise<EmailAttachment>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve({ id: crypto.randomUUID(), name: file.name, type: file.type || 'application/octet-stream', size: file.size, content: String(reader.result).split(',')[1] || '' });
      reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
      reader.readAsDataURL(file);
    })));
    setEmailAttachments((current) => [...current, ...encoded]);
    if (inline) {
      const imageHtml = encoded.map((file) => `<p><img src="data:${file.type};base64,${file.content}" alt="${file.name.replace(/[<>\"]/g, '')}" style="max-width:100%;height:auto;border-radius:12px;" /></p>`).join('');
      setEmailHtml((current) => `${current}${imageHtml}`);
    }
  };

  const handleImpersonate = async () => {
    setImpersonating(true);
    setActionMessage(null);
    setShowMoreMenu(false);
    try {
      const res = await fetch(`/api/admin/users/${params.id}/impersonate`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create a login link');
      setImpersonateLink(`${window.location.origin}/auth/impersonate?token_hash=${encodeURIComponent(data.token_hash)}`);
    } catch (e: any) {
      setActionMessage({ type: 'error', text: e.message });
    } finally {
      setImpersonating(false);
    }
  };

  const handleDeleteUser = async () => {
    setDeleting(true);
    setActionMessage(null);
    try {
      const res = await fetch(`/api/admin/users/${params.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to delete user');
      router.push('/admin/users');
    } catch (e: any) {
      setActionMessage({ type: 'error', text: e.message });
      setDeleting(false);
    }
  };

  const getBookingsWithRemainingPayment = () => {
    return bookings.filter((booking) => {
      if (booking.booking_status === 'confirmed' || booking.booking_status === 'cancelled' || booking.booking_status === 'rejected') return false;
      const totalPaid = booking.payment_transactions
        ?.filter((pt: any) => pt.payment_status === 'verified')
        .reduce((sum: number, pt: any) => sum + parseFloat(String(pt.amount || 0)), 0) || 0;
      const remaining = parseFloat(String(booking.final_amount || booking.total_price || 0)) - totalPaid;
      return remaining > 0;
    });
  };

  const metrics = useMemo(() => {
    const confirmed = bookings.filter((booking) => booking.booking_status === 'confirmed').length;
    const cancelled = bookings.filter((booking) => booking.booking_status === 'cancelled' || booking.booking_status === 'rejected').length;
    const paid = bookings.reduce((sum, booking) => {
      const bookingPaid = booking.payment_transactions
        ?.filter((pt: any) => pt.payment_status === 'verified')
        .reduce((s: number, pt: any) => s + parseFloat(String(pt.amount || 0)), 0) || 0;
      return sum + bookingPaid;
    }, 0);
    const pendingDue = bookings.reduce((sum, booking) => {
      const total = parseFloat(String(booking.final_amount || booking.total_price || 0));
      const paidForBooking = booking.payment_transactions
        ?.filter((pt: any) => pt.payment_status === 'verified')
        .reduce((s: number, pt: any) => s + parseFloat(String(pt.amount || 0)), 0) || 0;
      return sum + Math.max(0, total - paidForBooking);
    }, 0);

    return { confirmed, cancelled, paid, pendingDue, remainingPaymentCount: getBookingsWithRemainingPayment().length };
  }, [bookings]);

  if (loading) {
    // Same shape as the real page, so nothing jumps when data arrives.
    return (
      <div className={pageShell}>
        <PageStyles />
        <div className="mx-auto max-w-[1280px] px-3 pb-8 pt-3 sm:px-6 sm:pt-5 lg:px-8" aria-busy="true" aria-label="Loading user">
          <div className="ud-skel mb-3 h-9 w-24 rounded-xl sm:mb-4" />
          <div className={`${cardCls} mb-4 overflow-hidden`}>
            <div className="ud-skel h-24 sm:h-28" />
            <div className="flex flex-col items-center gap-3 px-5 pb-6 sm:flex-row sm:items-start sm:gap-5 sm:px-6">
              <div className="-mt-12 h-24 w-24 shrink-0 rounded-full border-4 border-white bg-[#ECEDF2] sm:rounded-[28px]" />
              <div className="w-full space-y-2.5 sm:pt-4">
                <div className="ud-skel mx-auto h-6 w-44 rounded-lg sm:mx-0" />
                <div className="ud-skel mx-auto h-4 w-64 max-w-full rounded-lg sm:mx-0" />
              </div>
            </div>
          </div>
          <div className={`${cardCls} mb-4 grid grid-cols-2 gap-px overflow-hidden bg-[#EEF0F4] lg:grid-cols-4`}>
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="space-y-2.5 bg-white p-4 sm:p-5">
                <div className="ud-skel h-8 w-8 rounded-[10px]" />
                <div className="ud-skel h-5 w-20 rounded-md" />
                <div className="ud-skel h-3 w-16 rounded-md" />
              </div>
            ))}
          </div>
          <div className="ud-skel mb-4 h-12 rounded-2xl" />
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-5">
            <div className={`${cardCls} h-80`} />
            <div className={`${cardCls} hidden h-80 lg:block`} />
          </div>
        </div>
      </div>
    );
  }

  if (error && !user) {
    return (
      <div className={`${pageShell} flex items-center justify-center p-4`}>
        <div className={`${cardCls} max-w-md p-8 text-center`}>
          <AlertCircle className="mx-auto h-10 w-10 text-red-500" />
          <h2 className="mt-4 text-xl font-semibold">Could not load user</h2>
          <p className="mt-2 text-sm text-[#666873]">{error}</p>
          <Link href="/admin/users" className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl bg-[#8758F6] px-4 text-sm font-semibold text-white">
            <ArrowLeft className="h-4 w-4" />
            Back to users
          </Link>
        </div>
      </div>
    );
  }

  if (!user) return null;

  const fullName = getFullName(user);
  const userIdShort = user.id ? String(user.id).slice(0, 8).toUpperCase() : 'UNKNOWN';
  const remainingPaymentBookings = getBookingsWithRemainingPayment();
  const userPhone = String(user.phone || user.phone_number || '').replace(/\D/g, '').slice(-10);
  const age = ageFrom(user.date_of_birth);
  const profileFields = [
    user.first_name || user.full_name, user.email, user.phone || user.phone_number, user.alternative_number,
    user.gender, user.date_of_birth, user.aadhaar_id, user.bio,
    user.emergency_contact_name, user.emergency_contact, user.emergency_contact_relation,
  ];
  const profileCompleteness = Math.round((profileFields.filter((v) => v !== null && v !== undefined && String(v).trim() !== '').length / profileFields.length) * 100);

  const openEdit = () => {
    setEditForm({ ...user });
    setShowEditModal(true);
  };

  const copyText = (text: string, label: string) => {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    setActionMessage({ type: 'success', text: `${label} copied.` });
  };
  const copyUserId = () => copyText(user.id, 'User ID');

  const moreItems: Array<{ key: string; label: string; icon: React.ReactNode; onSelect?: () => void; href?: string; danger?: boolean; busy?: boolean }> = [
    ...(user.email ? [{ key: 'email', label: 'Email user', icon: <Mail className="h-[18px] w-[18px]" />, onSelect: openEmailComposer }] : []),
    ...(userPhone ? [{ key: 'wa', label: 'WhatsApp', icon: <MessageCircle className="h-[18px] w-[18px]" />, href: `https://wa.me/91${userPhone}` }] : []),
    { key: 'view', label: 'View as user', icon: <LogIn className="h-[18px] w-[18px]" />, onSelect: handleImpersonate, busy: impersonating },
    { key: 'copy', label: 'Copy user ID', icon: <Copy className="h-[18px] w-[18px]" />, onSelect: copyUserId },
    { key: 'delete', label: 'Delete user', icon: <Trash2 className="h-[18px] w-[18px]" />, danger: true, onSelect: () => { setDeleteConfirm(''); setShowDeleteModal(true); } },
  ];

  const renderMoreItem = (item: (typeof moreItems)[number], after: () => void, size: 'menu' | 'sheet') => {
    const cls = size === 'sheet'
      ? `flex h-14 w-full items-center gap-3 px-5 text-left text-[15px] font-medium transition active:bg-[#F4F5F8] ${item.danger ? 'text-red-600' : 'text-[#17171C]'}`
      : `flex h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm font-medium transition ${item.danger ? 'text-red-600 hover:bg-red-50' : 'text-[#17171C] hover:bg-[#F5F1FF] hover:text-[#6F3FE6]'}`;
    const iconCls = item.danger ? 'text-red-500' : size === 'sheet' ? 'text-[#8758F6]' : 'text-[#8A8D99]';
    const content = (
      <>
        <span className={`shrink-0 ${iconCls}`}>
          {item.busy ? <span className="block h-[18px] w-[18px] animate-spin rounded-full border-2 border-[#8758F6] border-t-transparent" /> : item.icon}
        </span>
        {item.label}
      </>
    );
    const divider = item.danger ? (size === 'sheet' ? 'border-t border-[#F0F1F5]' : 'mt-1 border-t border-[#F0F1F5] pt-1') : size === 'sheet' ? 'border-t border-[#F7F8FA] first:border-0' : '';
    return (
      <div key={item.key} className={divider}>
        {item.href ? (
          <a href={item.href} target="_blank" rel="noopener noreferrer" onClick={after} className={cls} role="menuitem">{content}</a>
        ) : (
          <button type="button" onClick={() => { after(); item.onSelect?.(); }} disabled={item.busy} className={`${cls} disabled:opacity-60`} role="menuitem">{content}</button>
        )}
      </div>
    );
  };

  const tabIndex = activeTab === 'overview' ? 0 : activeTab === 'bookings' ? 1 : 2;
  const contactLine = [user.email, user.phone || user.phone_number ? `+91 ${String(user.phone || user.phone_number).replace(/\D/g, '').slice(-10).replace(/(\d{5})(\d{5})/, '$1 $2')}` : null].filter(Boolean) as string[];

  return (
    <div className={pageShell}>
      <PageStyles />
      <div className="mx-auto max-w-[1280px] px-3 pb-10 pt-3 sm:px-6 sm:pt-5 lg:px-8">
        <Link href="/admin/users" className="group mb-3 inline-flex h-9 items-center gap-1.5 rounded-xl pl-1.5 pr-3 text-sm font-medium text-[#4F5260] transition hover:bg-white hover:text-[#8758F6] hover:shadow-sm sm:mb-4">
          <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" />
          All users
        </Link>

        {/* ── Profile hero ───────────────────────────────── */}
        <header className={`${cardCls} ud-rise relative z-10 mb-4`}>
          <div className="relative h-24 overflow-hidden rounded-t-2xl bg-[linear-gradient(120deg,#6E3FF3_0%,#8F63FA_45%,#C59BFF_100%)] sm:h-28" aria-hidden="true">
            <div className="absolute -right-10 -top-16 h-52 w-52 rounded-full bg-white/10" />
            <div className="absolute -left-8 top-10 h-40 w-40 rounded-full bg-white/[0.07]" />
            <div className="absolute right-1/3 top-6 h-20 w-20 rounded-full bg-white/[0.06]" />
          </div>

          <div className="px-5 pb-5 sm:px-6 sm:pb-6">
            <div className="flex flex-col items-center text-center sm:flex-row sm:items-start sm:gap-5 sm:text-left">
              <div className="relative -mt-12 shrink-0">
                <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-[#EEF0F5] shadow-[0_8px_24px_rgba(23,23,28,0.12)] sm:rounded-[28px]">
                  {user.avatar_url ? <img src={user.avatar_url} alt={fullName} referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : <UserRound className="h-10 w-10 text-[#8A90A2]" aria-hidden="true" />}
                </div>
                {google && (
                  <span title="Uses Google sign-in" className="absolute bottom-1 right-1 flex h-7 w-7 items-center justify-center rounded-full bg-white shadow-md ring-1 ring-[#E7E8EE] sm:-bottom-1 sm:-right-1">
                    <GoogleG className="h-4 w-4" />
                  </span>
                )}
              </div>

              <div className="mt-3 min-w-0 flex-1 sm:mt-0 sm:pt-3.5">
                <h1 className="truncate text-[22px] font-bold tracking-[-0.02em] text-[#17171C] sm:text-[26px]">{fullName}</h1>
                <div className="mt-1 flex min-w-0 flex-col items-center gap-0.5 text-[13.5px] text-[#5A5D6A] sm:flex-row sm:flex-wrap sm:gap-x-2">
                  {contactLine.length ? contactLine.map((part, i) => (
                    <span key={part} className="flex min-w-0 max-w-full items-center gap-2">
                      {i > 0 && <span className="hidden h-1 w-1 rounded-full bg-[#C4C6CF] sm:block" />}
                      <span className="truncate tabular-nums">{part}</span>
                    </span>
                  )) : <span className="text-[#9A9DA8]">No contact details</span>}
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5 sm:justify-start">
                  <Badge className={`gap-1 ${user.email_verified ? 'border-green-200 bg-green-50 text-green-700' : 'border-amber-200 bg-amber-50 text-amber-700'}`}>
                    {user.email_verified ? <CheckCircle className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
                    {user.email_verified ? 'Verified' : 'Unverified'}
                  </Badge>
                  {google && (
                    <Badge className="gap-1 border-[#DADCE0] bg-white text-[#3C4043]">
                      <GoogleG className="h-3 w-3" />
                      {google.signedUpWithGoogle ? 'Google sign-up' : 'Google linked'}
                    </Badge>
                  )}
                  {user.role === 'admin' && <Badge className="border-[#D8CCFF] bg-[#F1EBFF] text-[#8758F6]">Admin</Badge>}
                  <button
                    type="button"
                    onClick={copyUserId}
                    className="inline-flex items-center gap-1 rounded-full border border-[#E7E8EE] bg-[#FAFAFD] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#666873] transition hover:border-[#D8CCFF] hover:text-[#8758F6] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#8758F6]/15 active:scale-95"
                    title="Copy user ID"
                  >
                    #{userIdShort}
                    <Copy className="h-3 w-3" />
                  </button>
                </div>
              </div>

              {/* Desktop actions */}
              <div className="hidden shrink-0 items-center gap-2 pt-4 lg:flex">
                <Button onClick={() => setShowWalletModal(true)}>
                  <Wallet className="h-4 w-4" />
                  Wallet
                </Button>
                <Button onClick={() => setShowCouponModal(true)}>
                  <Gift className="h-4 w-4" />
                  Coupon
                </Button>
                <Button variant="primary" onClick={openEdit} className="shadow-[0_6px_16px_rgba(135,88,246,0.28)]">
                  <Edit className="h-4 w-4" />
                  Edit user
                </Button>
                <div className="relative" data-more-menu>
                  <Button
                    onClick={() => setShowMoreMenu((value) => !value)}
                    aria-expanded={showMoreMenu}
                    aria-haspopup="menu"
                    aria-label="More actions"
                    className={`w-10 px-0 ${showMoreMenu ? 'border-[#C9B5FF] bg-[#F5F1FF] text-[#8758F6]' : ''}`}
                  >
                    <MoreHorizontal className="h-5 w-5" />
                  </Button>
                  {showMoreMenu && (
                    <div className="ud-menu absolute right-0 z-30 mt-2 w-56 rounded-2xl border border-[#E7E8EE] bg-white p-1.5 shadow-[0_16px_48px_rgba(23,23,28,0.14)]" role="menu">
                      {moreItems.map((item) => renderMoreItem(item, () => setShowMoreMenu(false), 'menu'))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Phone / tablet: quick contact + action tiles */}
            <div className="lg:hidden">
              <div className="mt-5 grid grid-cols-4 gap-1 border-t border-[#F0F1F5] pt-5">
                <QuickAction label="Call" href={userPhone ? `tel:+91${userPhone}` : undefined} icon={<Phone className="h-5 w-5" />} />
                <QuickAction label="WhatsApp" href={userPhone ? `https://wa.me/91${userPhone}` : undefined} external icon={<MessageCircle className="h-5 w-5" />} />
                <QuickAction label="Email" onClick={user.email ? openEmailComposer : undefined} icon={<Mail className="h-5 w-5" />} />
                <QuickAction label="Wallet" onClick={() => setShowWalletModal(true)} icon={<Wallet className="h-5 w-5" />} />
              </div>
              <div className="mt-4 grid grid-cols-[1fr_1fr_auto] gap-2">
                <Button variant="primary" onClick={openEdit} className="h-11 shadow-[0_6px_16px_rgba(135,88,246,0.28)]">
                  <Edit className="h-4 w-4" />
                  Edit
                </Button>
                <Button onClick={() => setShowCouponModal(true)} className="h-11">
                  <Gift className="h-4 w-4" />
                  Coupon
                </Button>
                <Button onClick={() => setShowMoreSheet(true)} aria-label="More actions" aria-haspopup="menu" className="h-11 w-11 px-0">
                  <MoreHorizontal className="h-5 w-5" />
                </Button>
              </div>
            </div>
          </div>
        </header>

        {/* ── Key numbers ────────────────────────────────── */}
        <section className={`${cardCls} ud-rise mb-4 grid grid-cols-2 gap-px overflow-hidden bg-[#EEF0F4] lg:grid-cols-4`} style={{ animationDelay: '60ms' }} aria-label="Key numbers">
          <MetricBlock icon={<Package />} tone="violet" label="Bookings" value={bookings.length} sub={`${metrics.confirmed} confirmed${metrics.cancelled ? ` · ${metrics.cancelled} cancelled` : ''}`} />
          <MetricBlock icon={<IndianRupee />} tone="green" label="Total paid" value={formatCurrency(metrics.paid)} sub={metrics.pendingDue > 0 ? `${formatCurrency(metrics.pendingDue)} due` : 'Nothing due'} subTone={metrics.pendingDue > 0 ? 'warn' : 'muted'} />
          <MetricBlock icon={<Wallet />} tone="amber" label="Wallet" value={formatCurrency(user.wallet_balance)} sub="Available balance" />
          <MetricBlock icon={<Calendar />} tone="blue" label="Member since" value={formatDate(user.created_at, { month: 'short', year: 'numeric' }, '—')} sub={formatDate(user.created_at, { day: 'numeric', month: 'long', year: 'numeric' }, '—')} />
        </section>

        {/* ── Tabs (stay under the top bar while scrolling) ── */}
        <div className="ud-rise sticky top-14 z-20 -mx-3 mb-4 bg-[#F7F8FC]/85 px-3 py-2 backdrop-blur-md sm:mx-0 sm:px-0 md:top-16" style={{ animationDelay: '120ms' }}>
          <nav className="relative grid grid-cols-3 rounded-2xl border border-[#E7E8EE] bg-white p-1 shadow-[0_4px_16px_rgba(23,23,28,0.05)]" aria-label="User detail tabs">
            <span
              aria-hidden="true"
              className="absolute bottom-1 left-1 top-1 w-[calc((100%-0.5rem)/3)] rounded-xl bg-[#8758F6] shadow-[0_6px_14px_rgba(135,88,246,0.30)] transition-transform duration-300"
              style={{ transform: `translateX(${tabIndex * 100}%)`, transitionTimingFunction: EASE }}
            />
            <TabButton active={activeTab === 'overview'} onClick={() => setActiveTab('overview')} icon={<Hash className="h-4 w-4" />}>Overview</TabButton>
            <TabButton active={activeTab === 'bookings'} onClick={() => setActiveTab('bookings')} icon={<Package className="h-4 w-4" />}>
              Bookings
              <span className={`min-w-[20px] rounded-full px-1.5 text-[11px] leading-[18px] transition-colors ${activeTab === 'bookings' ? 'bg-white/25 text-white' : 'bg-[#F1F2F6] text-[#4F5260]'}`}>{bookings.length}</span>
            </TabButton>
            <TabButton active={activeTab === 'activity'} onClick={() => setActiveTab('activity')} icon={<Activity className="h-4 w-4" />}>Activity</TabButton>
          </nav>
        </div>

        {activeTab === 'overview' && (
          <div key="overview" className="ud-fade grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
            <div className="min-w-0 space-y-4 lg:space-y-5">
              <SectionCard title="Profile details" icon={<User className="text-[#8758F6]" />} badge={<span className="text-xs font-medium text-[#8A8D99]">{profileCompleteness}% complete</span>}>
                <DetailGroup title="Contact">
                  <DetailItem label="Full name" value={fullName} />
                  <DetailItem label="Email" value={displayValue(user.email)} onCopy={() => copyText(user.email, 'Email')} />
                  <DetailItem label="Primary phone" value={displayValue(user.phone || user.phone_number)} onCopy={() => copyText(String(user.phone || user.phone_number), 'Phone number')} />
                  <DetailItem label="Alternative phone" value={displayValue(user.alternative_number)} onCopy={() => copyText(String(user.alternative_number), 'Phone number')} />
                </DetailGroup>
                <DetailGroup title="Personal">
                  <DetailItem label="Gender" value={displayValue(user.gender)} capitalize />
                  <DetailItem label="Date of birth" value={user.date_of_birth ? `${formatDate(user.date_of_birth)}${age !== null ? ` · ${age} yrs` : ''}` : 'Not provided'} />
                  <DetailItem label="Aadhaar ID" value={maskAadhaar(user.aadhaar_id)} mono={Boolean(user.aadhaar_id)} />
                  <DetailItem label="Bio" value={displayValue(user.bio)} wide />
                </DetailGroup>
                <DetailGroup title="Emergency" last cols={3}>
                  <DetailItem label="Name" value={displayValue(user.emergency_contact_name)} />
                  <DetailItem label="Phone" value={displayValue(user.emergency_contact)} onCopy={() => copyText(String(user.emergency_contact), 'Emergency phone')} />
                  <DetailItem label="Relation" value={displayValue(user.emergency_contact_relation)} capitalize />
                </DetailGroup>
              </SectionCard>

              <SectionCard
                title="Sign-in activity"
                icon={<Activity className="text-[#8758F6]" />}
                badge={
                  <Badge className="gap-1 border-[#E7E8EE] bg-[#FAFAFD] text-[#4F5260]">
                    {google ? <GoogleG className="h-3 w-3" /> : <Mail className="h-3 w-3" />}
                    {google ? (google.signedUpWithGoogle ? 'Google' : 'Email + Google') : <span className="capitalize">{authUser?.app_metadata?.provider || 'Email'}</span>}
                  </Badge>
                }
              >
                <ol className="relative">
                  <TimelineItem title="Last sign-in" date={formatDateTime(authUser?.last_sign_in_at)} relative={timeAgo(authUser?.last_sign_in_at)} icon={<LogIn className="h-4 w-4" />} highlight />
                  {google?.lastLoginAt && (
                    <TimelineItem title="Last Google sign-in" date={formatDateTime(google.lastLoginAt)} relative={timeAgo(google.lastLoginAt)} icon={<GoogleG className="h-4 w-4" />} />
                  )}
                  <TimelineItem title="Account created" date={formatDateTime(authUser?.created_at || user.created_at)} relative={timeAgo(authUser?.created_at || user.created_at)} icon={<User className="h-4 w-4" />} last />
                </ol>
              </SectionCard>
            </div>

            <aside className="min-w-0 space-y-4 lg:space-y-5">
              {google && <GoogleAccountCard google={google} profileName={fullName} profilePhoto={user.avatar_url} />}

              <SectionCard title="Referral & wallet" icon={<Gift className="text-green-600" />} bodyClassName="p-5 pt-4">
                {user.referral_code ? (
                  <button
                    type="button"
                    onClick={() => copyText(user.referral_code, 'Referral code')}
                    className="group flex w-full items-center justify-between gap-3 rounded-xl border border-dashed border-green-300 bg-green-50/70 px-3.5 py-3 text-left transition hover:border-green-400 hover:bg-green-50 active:scale-[0.99]"
                  >
                    <span className="min-w-0">
                      <span className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-green-700/70">Their code</span>
                      <code className="mt-0.5 block truncate font-mono text-[15px] font-bold tracking-wider text-green-800">{user.referral_code}</code>
                    </span>
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-green-700 shadow-sm transition group-hover:scale-105"><Copy className="h-4 w-4" /></span>
                  </button>
                ) : (
                  <p className="rounded-xl border border-dashed border-[#DADCE5] px-3.5 py-3 text-sm text-[#8A8D99]">No referral code yet</p>
                )}
                <dl className="mt-3 text-sm">
                  <InfoRow
                    label="Referred by"
                    value={user.referred_by ? (
                      referrer ? (
                        <Link href={`/admin/users/${referrer.id}`} className="font-semibold text-[#8758F6] hover:underline">{getFullName(referrer)}</Link>
                      ) : <span className="font-mono text-xs text-[#666873]">{String(user.referred_by).slice(0, 8)}…</span>
                    ) : 'No one'}
                  />
                  <InfoRow label="Wallet balance" value={<span className="tabular-nums">{formatCurrency(user.wallet_balance)}</span>} />
                </dl>
              </SectionCard>

              <SectionCard title="Account" icon={<ShieldCheck className="text-[#8758F6]" />} bodyClassName="px-5 py-2">
                <dl className="text-sm">
                  <InfoRow label="Status" value={<span className={`inline-flex items-center gap-1.5 ${user.email_verified ? 'text-green-700' : 'text-amber-700'}`}><span className={`h-1.5 w-1.5 rounded-full ${user.email_verified ? 'bg-green-500' : 'bg-amber-500'}`} />{user.email_verified ? 'Verified' : 'Unverified'}</span>} />
                  <InfoRow label="Member since" value={formatDate(user.created_at, { day: 'numeric', month: 'short', year: 'numeric' })} />
                  <InfoRow label="Role" value={<span className="capitalize">{user.role || 'user'}</span>} />
                  <InfoRow
                    label="User ID"
                    value={
                      <button type="button" onClick={copyUserId} className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#4F5260] transition hover:text-[#8758F6]">
                        #{userIdShort}<Copy className="h-3 w-3" />
                      </button>
                    }
                  />
                </dl>
              </SectionCard>
            </aside>
          </div>
        )}

        {activeTab === 'bookings' && (
          <div key="bookings" className="ud-fade">
            <SectionCard title="Booking history" icon={<Package className="text-[#8758F6]" />} badge={<Badge className="border-[#D8CCFF] bg-[#F1EBFF] text-[#8758F6]">{bookings.length} total</Badge>} bodyClassName="p-3 sm:p-5">
              {bookings.length ? (
                <div className="space-y-3">
                  {bookings.map((booking) => {
                    const total = parseFloat(String(booking.final_amount || booking.total_price || 0)) || 0;
                    const verifiedPaid = booking.payment_transactions
                      ?.filter((pt: any) => pt.payment_status === 'verified')
                      .reduce((sum: number, pt: any) => sum + parseFloat(String(pt.amount || 0)), 0) || 0;
                    const remaining = Math.max(0, total - verifiedPaid);
                    const hasPendingPayment = remaining > 0 && !['confirmed', 'cancelled', 'rejected'].includes(booking.booking_status);
                    const paidPct = total > 0 ? Math.min(100, Math.round((verifiedPaid / total) * 100)) : 0;
                    const cancelled = ['cancelled', 'rejected'].includes(booking.booking_status);

                    return (
                      <article key={booking.id} className="rounded-2xl border border-[#E7E8EE] bg-white p-4 transition duration-200 hover:border-[#D8CCFF] hover:shadow-[0_8px_24px_rgba(135,88,246,0.08)] sm:p-5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-start gap-3">
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#F5F1FF] text-[#8758F6]">
                              {booking.trips?.image_url ? <img src={booking.trips.image_url} alt="" className="h-full w-full object-cover" /> : <Package className="h-5 w-5" />}
                            </div>
                            <div className="min-w-0">
                              <h3 className="truncate text-[15px] font-semibold text-[#17171C]">{booking.trips?.title || 'Trip'}</h3>
                              <p className="mt-0.5 truncate text-[13px] text-[#666873]">{booking.trips?.destination || 'Destination not set'}</p>
                            </div>
                          </div>
                          <Badge className={statusClasses(booking.booking_status)}>{statusLabel(booking.booking_status)}</Badge>
                        </div>

                        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl bg-[#FAFAFD] p-3 text-sm sm:grid-cols-4 sm:p-3.5">
                          <InfoBlock label="Trip date" value={booking.trips?.start_date ? formatDate(booking.trips.start_date, { day: 'numeric', month: 'short', year: 'numeric' }) : 'Not scheduled'} />
                          <InfoBlock label="Travellers" value={String(booking.number_of_participants || 1)} />
                          <InfoBlock label="Total" value={formatCurrency(total)} />
                          <InfoBlock label="Booked on" value={formatDate(booking.created_at, { day: 'numeric', month: 'short', year: 'numeric' })} />
                        </dl>

                        {!cancelled && total > 0 && (
                          <div className="mt-4">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-medium text-[#4F5260]"><span className="font-semibold tabular-nums text-[#17171C]">{formatCurrency(verifiedPaid)}</span> paid of {formatCurrency(total)}</span>
                              <span className={`font-semibold tabular-nums ${remaining > 0 ? 'text-orange-600' : 'text-green-600'}`}>{remaining > 0 ? `${formatCurrency(remaining)} left` : 'Fully paid'}</span>
                            </div>
                            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#EEF0F4]">
                              <div className={`h-full rounded-full transition-[width] duration-700 ${remaining > 0 ? 'bg-gradient-to-r from-orange-400 to-orange-500' : 'bg-gradient-to-r from-green-400 to-green-500'}`} style={{ width: `${paidPct}%`, transitionTimingFunction: EASE }} />
                            </div>
                          </div>
                        )}

                        <div className="mt-4 flex flex-col gap-3 border-t border-[#F0F1F5] pt-4 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex flex-wrap gap-1.5">
                            {booking.coupon_code && <Badge className="border-green-200 bg-green-50 text-green-700">Coupon {booking.coupon_code}</Badge>}
                            {booking.payment_transactions?.map((pt: any) => (
                              <Badge key={pt.id} className={`tabular-nums ${statusClasses(pt.payment_status)}`}>
                                {formatCurrency(pt.amount)} · {statusLabel(pt.payment_status)}
                              </Badge>
                            ))}
                            {!booking.coupon_code && !booking.payment_transactions?.length && <span className="text-xs text-[#9A9DA8]">No payments yet</span>}
                          </div>
                          <div className="grid grid-cols-2 gap-2 sm:flex">
                            {hasPendingPayment && (
                              <Button className="h-9" onClick={() => { setSelectedBooking(booking); setShowReminderModal(true); }}>
                                <Send className="h-4 w-4" />
                                Remind
                              </Button>
                            )}
                            <Link href={`/admin/bookings/${booking.id}`} className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-[#DADCE5] bg-white px-3 text-sm font-semibold text-[#17171C] transition hover:border-[#8758F6] hover:text-[#8758F6] active:scale-[0.97] ${hasPendingPayment ? '' : 'col-span-2'}`}>
                              <Eye className="h-4 w-4" />
                              View booking
                            </Link>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <EmptyState icon={<Package className="h-6 w-6" />} title="No bookings yet" description="Trips this customer books will show up here." />
              )}
            </SectionCard>
          </div>
        )}

        {activeTab === 'activity' && (
          <div key="activity" className="ud-fade">
            <SectionCard title="Admin activity" icon={<Activity className="text-[#8758F6]" />} badge={<Badge className="border-[#D8CCFF] bg-[#F1EBFF] text-[#8758F6]">{activities.length} actions</Badge>}>
              {activities.length ? (
                <ol>
                  {activities.map((activity, index) => {
                    const adminName = activity.admin?.full_name || [activity.admin?.first_name, activity.admin?.last_name].filter(Boolean).join(' ') || activity.admin?.email || 'Admin';
                    const last = index === activities.length - 1;
                    return (
                      <li key={activity.id} className="relative flex gap-3.5 pb-5 last:pb-0">
                        {!last && <span className="absolute bottom-0 left-[17px] top-10 w-px bg-[#E7E8EE]" aria-hidden="true" />}
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F1EBFF] text-[#8758F6] ring-4 ring-white">
                          <Activity className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1 pt-0.5">
                          <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                            <p className="text-sm font-semibold leading-5 text-[#17171C]">{activity.action_description}</p>
                            <Badge className="self-start border-[#E7E8EE] bg-[#FAFAFD] text-[#666873]">{statusLabel(activity.action_type)}</Badge>
                          </div>
                          <p className="mt-1 text-xs text-[#8A8D99]">{adminName} · <span title={formatDateTime(activity.created_at)}>{timeAgo(activity.created_at) || formatDateTime(activity.created_at)}</span></p>
                          {activity.metadata && Object.keys(activity.metadata).length > 0 && (
                            <details className="group mt-2.5 rounded-xl border border-[#E7E8EE] bg-[#FAFAFD] text-xs text-[#666873] open:bg-white">
                              <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 font-medium [&::-webkit-details-marker]:hidden">
                                Details
                                <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
                              </summary>
                              <pre className="max-h-40 overflow-auto whitespace-pre-wrap border-t border-[#EEF0F4] px-3 py-2 font-mono">{JSON.stringify(activity.metadata, null, 2)}</pre>
                            </details>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <EmptyState icon={<Activity className="h-6 w-6" />} title="No admin activity yet" description="Edits, wallet changes and emails sent to this account will appear here." />
              )}
            </SectionCard>
          </div>
        )}
      </div>

      {showMoreSheet && (
        <ActionSheet title={fullName} onClose={() => setShowMoreSheet(false)}>
          {(close) => moreItems.map((item) => renderMoreItem(item, close, 'sheet'))}
        </ActionSheet>
      )}

      {showEmailModal && user && (
        <ModalShell
          title="Email user"
          subtitle="Write and send an email directly from the Ghumakkars dashboard."
          icon={<Mail className="h-5 w-5" />}
          onClose={() => setShowEmailModal(false)}
          width="max-w-5xl"
          footer={(
            <>
              <Button className="sm:mr-auto" onClick={() => setShowEmailPreview((value) => !value)} disabled={!emailSubject.trim() && !emailMessage.trim()}>
                {showEmailPreview ? 'Hide preview' : 'Preview'}
              </Button>
              <Button onClick={() => setShowEmailModal(false)} disabled={emailSending}>Cancel</Button>
              <Button variant="primary" onClick={handleSendComposedEmail} disabled={emailSending || !user.email || !emailSender || !emailSenderName.trim() || !emailSubject.trim() || !emailMessage.trim()}>
                {emailSending ? 'Sending...' : 'Send email'}
              </Button>
            </>
          )}
        >
          <div className="space-y-5">
            <div className="flex items-center gap-3 rounded-xl border border-[#E7E8EE] bg-[#FAFAFD] px-4 py-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EDE7FF] text-sm font-bold text-[#7040DD]">{user.avatar_url ? <img src={user.avatar_url} alt="" referrerPolicy="no-referrer" className="h-full w-full rounded-full object-cover" /> : <UserRound className="h-5 w-5" aria-hidden="true" />}</div>
              <div className="min-w-0"><p className="truncate text-sm font-semibold text-[#17171C]">{fullName}</p><p className="truncate text-xs text-[#666873]">{user.email}</p></div>
              <Badge className="ml-auto border-green-200 bg-green-50 text-green-700">Recipient</Badge>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="To">
                <div className="flex h-11 items-center rounded-xl border border-green-200 bg-green-50 px-3 text-sm font-medium text-green-800">
                  <span className="truncate">{fullName} &lt;{user.email}&gt;</span>
                </div>
              </Field>
              <Field label="Send from">
                <select value={emailSender} onChange={(event) => setEmailSender(event.target.value)} className={inputCls}>
                  {emailSenders.map((sender) => (
                    <option key={sender.email} value={sender.email}>{sender.email} - {sender.label}</option>
                  ))}
                </select>
              </Field>
              <Field label="Sender name">
                <input list="email-sender-names" value={emailSenderName} onChange={(event) => setEmailSenderName(event.target.value.replace(/[\r\n]/g, ''))} className={inputCls} placeholder="Ghumakkars Support" />
                <datalist id="email-sender-names">
                  {emailSenderNames.map((name) => <option key={name} value={name} />)}
                </datalist>
              </Field>
              <Field label="Subject">
                <input value={emailSubject} onChange={(event) => setEmailSubject(event.target.value.replace(/[\r\n]/g, '').slice(0, 140))} className={`${inputCls} ${emailDraftUpdated ? 'ring-4 ring-[#8758F6]/10' : ''}`} placeholder="Write a clear subject" />
                <span className="mt-1 block text-right text-xs text-[#8A8D99]">{emailSubject.length}/120 recommended</span>
              </Field>
            </div>

            {emailSender === 'no-reply@ghumakkars.in' && (
              <div className="rounded-xl border border-orange-200 bg-orange-50 p-3 text-sm text-orange-800">
                This address is for automated notifications. Replies should be directed to support@ghumakkars.in.
              </div>
            )}

            <div className="rounded-2xl border border-[#E7E8EE] bg-white p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-[#17171C]">AI email writer</h3>
                  <p className="mt-0.5 text-xs text-[#666873]">Generate a draft, then review and edit before sending.</p>
                </div>
                <Button onClick={() => setShowAiPanel((value) => !value)}>
                  {showAiPanel ? 'Hide AI' : 'Write with AI'}
                </Button>
              </div>

              {showAiPanel && (
                <div className="mt-4 space-y-4 border-t border-[#E7E8EE] pt-4">
                  <Field label="What should the email say?">
                    <textarea
                      value={emailInstruction}
                      onChange={(event) => setEmailInstruction(event.target.value)}
                      className={textareaCls}
                      placeholder="Write an email telling the customer that I have sent their ₹2,000 refund and it may take 5-7 working days to appear."
                    />
                  </Field>
                  <div>
                    <p className="mb-2 text-xs font-medium text-[#4F5260]">Email length</p>
                    <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#F7F8FC] p-1">
                      {[
                        ['short', 'Short', '50-90 words'],
                        ['standard', 'Standard', '100-180 words'],
                        ['detailed', 'Detailed', '200-350 words'],
                      ].map(([value, label, words]) => (
                        <button
                          key={value}
                          type="button"
                          onClick={() => setEmailLength(value as 'short' | 'standard' | 'detailed')}
                          className={`rounded-lg px-2 py-2 text-center text-xs font-semibold transition ${emailLength === value ? 'bg-white text-[#8758F6] shadow-sm' : 'text-[#666873] hover:text-[#17171C]'}`}
                        >
                          {label}
                          <span className="mt-0.5 block text-[10px] font-medium text-[#8A8D99]">{words}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="primary" onClick={() => handleGenerateEmailDraft()} disabled={emailGenerating}>
                      {emailGenerating ? 'Generating draft...' : emailDraftGenerated ? 'Regenerate' : 'Generate draft'}
                    </Button>
                    {emailDraftGenerated && (
                      <>
                        <Button onClick={() => handleGenerateEmailDraft('Make it shorter')} disabled={emailGenerating}>Make shorter</Button>
                        <Button onClick={() => handleGenerateEmailDraft('Make it more detailed')} disabled={emailGenerating}>More detailed</Button>
                        <Button onClick={() => handleGenerateEmailDraft('Make it more formal')} disabled={emailGenerating}>More formal</Button>
                        <Button onClick={() => handleGenerateEmailDraft('Make it more friendly')} disabled={emailGenerating}>More friendly</Button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between"><span className="text-xs font-medium text-[#4F5260]">Message</span><span className="text-xs text-[#8A8D99]">{emailMessage.length.toLocaleString()} characters</span></div>
              <RichEmailEditor html={emailHtml} onChange={(html, text) => { setEmailHtml(html); setEmailMessage(text); }} onAddFiles={handleEmailFiles} />
            </div>

            {emailAttachments.length > 0 && (
              <div>
                <div className="mb-2 flex items-center justify-between"><p className="text-xs font-semibold text-[#4F5260]">Attachments ({emailAttachments.length})</p><p className="text-xs text-[#8A8D99]">{(emailAttachments.reduce((sum, file) => sum + file.size, 0) / 1024 / 1024).toFixed(1)} MB total</p></div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {emailAttachments.map((file) => (
                    <div key={file.id} className="flex min-w-0 items-center gap-3 rounded-xl border border-[#E7E8EE] bg-[#FAFAFD] p-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-[#8758F6]"><Paperclip className="h-4 w-4" /></div>
                      <div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-[#25262C]">{file.name}</p><p className="mt-0.5 text-[11px] text-[#8A8D99]">{file.type.split('/').pop()?.toUpperCase()} · {(file.size / 1024).toFixed(0)} KB</p></div>
                      <button type="button" onClick={() => setEmailAttachments((current) => current.filter((item) => item.id !== file.id))} className="rounded-md p-1.5 text-[#8A8D99] hover:bg-red-50 hover:text-red-600" aria-label={`Remove ${file.name}`}><X className="h-4 w-4" /></button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <Button onClick={() => navigator.clipboard?.writeText(emailMessage)} disabled={!emailMessage.trim()}><Copy className="h-4 w-4" />Copy</Button>
              <Button onClick={() => { setEmailSubject(''); setEmailMessage(''); setEmailHtml(''); setEmailAttachments([]); setEmailDraftGenerated(false); }} disabled={!emailSubject && !emailMessage && !emailAttachments.length}>Clear</Button>
              {emailDraftGenerated && <span className="inline-flex items-center text-xs font-medium text-[#666873]">AI-generated draft. Review before sending.</span>}
            </div>

            {showEmailPreview && (
              <div className="rounded-2xl border border-[#E7E8EE] bg-[#FAFAFD] p-4">
                <h3 className="text-sm font-semibold text-[#17171C]">Preview</h3>
                <div className="mt-3 space-y-2 text-sm">
                  <InfoRow label="From" value={`${emailSenderName || 'Ghumakkars'} <${emailSender}>`} />
                  <InfoRow label="To" value={`${fullName} <${user.email}>`} />
                  <InfoRow label="Subject" value={emailSubject || 'Not provided'} />
                  <InfoRow label="Reply-to" value={emailSender === 'no-reply@ghumakkars.in' ? 'support@ghumakkars.in' : emailSender} />
                </div>
                <div className="mt-4 rounded-xl border border-[#E7E8EE] bg-white p-5 text-sm leading-6 text-[#17171C] [&_a]:text-[#7040DD] [&_img]:my-3 [&_img]:max-w-full [&_img]:rounded-xl" dangerouslySetInnerHTML={{ __html: emailHtml || '<span style="color:#8A8D99">No message written yet.</span>' }} />
                {emailAttachments.length > 0 && <p className="mt-3 text-xs font-medium text-[#666873]"><Paperclip className="mr-1 inline h-3.5 w-3.5" />{emailAttachments.length} attachment{emailAttachments.length === 1 ? '' : 's'} included</p>}
              </div>
            )}
          </div>
        </ModalShell>
      )}

      {showEditModal && user && (
        <ModalShell
          title="Edit user"
          subtitle="Update personal and contact information."
          icon={<Edit className="h-5 w-5" />}
          onClose={() => { setShowEditModal(false); setEditForm(user); }}
          footer={(
            <>
              <Button onClick={() => { setShowEditModal(false); setEditForm(user); }}>Cancel</Button>
              <Button variant="primary" onClick={handleUpdateUser} disabled={actionLoading}>{actionLoading ? 'Saving...' : 'Save changes'}</Button>
            </>
          )}
        >
          <div className="space-y-6">
            <FormSection title="Personal information">
              <Field label="First name"><input value={editForm?.first_name || ''} onChange={(e) => setEditForm({ ...editForm, first_name: e.target.value })} className={inputCls} /></Field>
              <Field label="Last name"><input value={editForm?.last_name || ''} onChange={(e) => setEditForm({ ...editForm, last_name: e.target.value })} className={inputCls} /></Field>
              <Field label="Full name" className="sm:col-span-2"><input value={editForm?.full_name || ''} onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })} className={inputCls} /></Field>
              <Field label="Gender">
                <select value={editForm?.gender || ''} onChange={(e) => setEditForm({ ...editForm, gender: e.target.value })} className={inputCls}>
                  <option value="">Select</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </Field>
              <Field label="Date of birth"><input type="date" value={editForm?.date_of_birth ? String(editForm.date_of_birth).split('T')[0] : ''} onChange={(e) => setEditForm({ ...editForm, date_of_birth: e.target.value })} className={inputCls} /></Field>
            </FormSection>
            <FormSection title="Contact information">
              <Field label="Phone"><input value={editForm?.phone || editForm?.phone_number || ''} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value, phone_number: e.target.value })} className={inputCls} /></Field>
              <Field label="Alternative phone"><input value={editForm?.alternative_number || ''} onChange={(e) => setEditForm({ ...editForm, alternative_number: e.target.value })} className={inputCls} /></Field>
            </FormSection>
            <FormSection title="Identity">
              <Field label="Aadhaar ID" className="sm:col-span-2"><input value={editForm?.aadhaar_id || ''} onChange={(e) => setEditForm({ ...editForm, aadhaar_id: e.target.value })} className={inputCls} placeholder="12 digit number" /></Field>
            </FormSection>
            <FormSection title="Emergency contact">
              <Field label="Name"><input value={editForm?.emergency_contact_name || ''} onChange={(e) => setEditForm({ ...editForm, emergency_contact_name: e.target.value })} className={inputCls} /></Field>
              <Field label="Phone"><input value={editForm?.emergency_contact || ''} onChange={(e) => setEditForm({ ...editForm, emergency_contact: e.target.value })} className={inputCls} /></Field>
              <Field label="Relation"><input value={editForm?.emergency_contact_relation || ''} onChange={(e) => setEditForm({ ...editForm, emergency_contact_relation: e.target.value })} className={inputCls} placeholder="Father, Mother" /></Field>
            </FormSection>
            <FormSection title="Additional information">
              <Field label="Bio" className="sm:col-span-2"><textarea value={editForm?.bio || ''} onChange={(e) => setEditForm({ ...editForm, bio: e.target.value })} className={textareaCls} /></Field>
            </FormSection>
          </div>
        </ModalShell>
      )}

      {showWalletModal && (
        <ModalShell
          title="Update wallet balance"
          icon={<Wallet className="h-5 w-5" />}
          onClose={() => setShowWalletModal(false)}
          width="max-w-md"
          footer={(
            <>
              <Button onClick={() => setShowWalletModal(false)}>Cancel</Button>
              <Button variant="primary" onClick={handleUpdateWallet} disabled={actionLoading}>{actionLoading ? 'Updating...' : 'Update wallet'}</Button>
            </>
          )}
        >
          <div className="space-y-5">
            <div className="rounded-xl border border-[#E7E8EE] bg-[#FAFAFD] p-4">
              <p className="text-xs font-medium uppercase tracking-[0.08em] text-[#666873]">Current balance</p>
              <p className="mt-2 text-3xl font-semibold text-[#17171C]">{formatCurrency(user.wallet_balance)}</p>
            </div>
            <div>
              <p className="mb-2 text-sm font-medium text-[#4F5260]">Action type</p>
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#F7F8FC] p-1">
                <button type="button" onClick={() => setWalletAction('add')} className={`h-10 rounded-lg text-sm font-semibold transition ${walletAction === 'add' ? 'bg-white text-[#8758F6] shadow-sm' : 'text-[#666873] hover:text-[#17171C]'}`}>Add amount</button>
                <button type="button" onClick={() => setWalletAction('set')} className={`h-10 rounded-lg text-sm font-semibold transition ${walletAction === 'set' ? 'bg-white text-[#8758F6] shadow-sm' : 'text-[#666873] hover:text-[#17171C]'}`}>Set amount</button>
              </div>
            </div>
            <Field label={walletAction === 'add' ? 'Amount to add' : 'New wallet balance'}>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-[#666873]">₹</span>
                <input type="number" value={walletAmount} onChange={(e) => setWalletAmount(e.target.value)} placeholder="Enter amount" className={`${inputCls} pl-8`} />
              </div>
            </Field>
          </div>
        </ModalShell>
      )}

      {showCouponModal && (
        <ModalShell
          title="Generate discount coupon"
          subtitle="Create a coupon for this customer."
          icon={<Gift className="h-5 w-5" />}
          onClose={() => setShowCouponModal(false)}
          width="max-w-md"
          footer={(
            <>
              <Button onClick={() => setShowCouponModal(false)}>Cancel</Button>
              <Button variant="primary" onClick={handleGenerateCoupon} disabled={actionLoading}>{actionLoading ? 'Generating...' : 'Generate and send'}</Button>
            </>
          )}
        >
          <div className="space-y-4">
            <Field label="Discount amount"><div className="relative"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-[#666873]">₹</span><input type="number" value={couponAmount} onChange={(e) => setCouponAmount(e.target.value)} placeholder="500" className={`${inputCls} pl-8`} /></div></Field>
            <Field label="Expiry date, optional"><input type="date" value={couponExpiry} onChange={(e) => setCouponExpiry(e.target.value)} className={inputCls} /></Field>
            <Field label="Description"><textarea value={couponDescription} onChange={(e) => setCouponDescription(e.target.value)} rows={3} className={textareaCls} /></Field>
            <div className="flex gap-2 rounded-xl border border-[#E7E8EE] bg-[#FAFAFD] p-3 text-sm text-[#4F5260]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#8758F6]" />
              A unique coupon code will be generated and sent to the user&apos;s email address.
            </div>
          </div>
        </ModalShell>
      )}

      {showReminderModal && (
        <ModalShell
          title="Send payment reminder"
          subtitle="Email a pending payment reminder for one booking."
          icon={<Send className="h-5 w-5" />}
          onClose={() => setShowReminderModal(false)}
          width="max-w-md"
          footer={(
            <>
              <Button onClick={() => setShowReminderModal(false)}>Cancel</Button>
              <Button variant="primary" onClick={handleSendReminder} disabled={actionLoading || !selectedBooking}>{actionLoading ? 'Sending...' : 'Send reminder'}</Button>
            </>
          )}
        >
          <Field label="Select booking">
            <select value={selectedBooking?.id || ''} onChange={(e) => setSelectedBooking(bookings.find((booking) => booking.id === e.target.value))} className={inputCls}>
              <option value="">Select a booking...</option>
              {remainingPaymentBookings.map((booking) => (
                <option key={booking.id} value={booking.id}>{booking.trips?.title || 'Trip'} - remaining payment due</option>
              ))}
            </select>
          </Field>
        </ModalShell>
      )}

      {impersonateLink && (
        <ModalShell
          title="Log in as this user"
          subtitle="Access the account exactly as the customer sees it."
          icon={<LogIn className="h-5 w-5" />}
          onClose={() => setImpersonateLink(null)}
          width="max-w-md"
          footer={(
            <>
              <Button onClick={() => setImpersonateLink(null)}>Done</Button>
              <Button variant="primary" onClick={() => window.open(impersonateLink, '_blank', 'noopener')}>Open user account</Button>
            </>
          )}
        >
          <div className="space-y-4">
            <div className="rounded-xl border border-orange-200 bg-orange-50 p-3 text-sm text-orange-800">
              Opening this link in the current browser may replace the admin session. Use a separate browser or incognito window. The link is temporary and private.
            </div>
            <div className="flex gap-2">
              <input readOnly value={impersonateLink} onFocus={(e) => e.target.select()} className={`${inputCls} min-w-0 font-mono text-xs`} />
              <Button variant="primary" onClick={() => { navigator.clipboard?.writeText(impersonateLink); setActionMessage({ type: 'success', text: 'Login link copied.' }); setTimeout(() => setActionMessage(null), 2500); }}><Copy className="h-4 w-4" />Copy</Button>
            </div>
            <p className="text-xs text-[#666873]">One-time link · Expires shortly · Keep it private</p>
          </div>
        </ModalShell>
      )}

      {showDeleteModal && user && (
        <ModalShell
          title="Delete this user?"
          subtitle="This is permanent and cannot be undone."
          icon={<Trash2 className="h-5 w-5" />}
          onClose={() => setShowDeleteModal(false)}
          width="max-w-md"
          footer={(
            <>
              <Button onClick={() => setShowDeleteModal(false)} disabled={deleting}>Cancel</Button>
              <Button variant="danger" onClick={handleDeleteUser} disabled={deleting || deleteConfirm.trim().toUpperCase() !== 'DELETE'}>{deleting ? 'Deleting...' : 'Delete permanently'}</Button>
            </>
          )}
        >
          <div className="space-y-4">
            <p className="text-sm text-[#4F5260]">Deleting <strong>{fullName}</strong> will remove the account and related data handled by the existing delete flow.</p>
            <div className="rounded-xl border border-[#E7E8EE] text-sm">
              <InfoRow label="Bookings" value={String(bookings.length)} />
              <InfoRow label="Revenue collected" value={formatCurrency(metrics.paid)} />
              <InfoRow label="Pending dues" value={formatCurrency(metrics.pendingDue)} />
              <InfoRow label="Wallet balance" value={formatCurrency(user.wallet_balance)} />
            </div>
            <Field label="Type DELETE to confirm"><input value={deleteConfirm} onChange={(e) => setDeleteConfirm(e.target.value)} placeholder="DELETE" className={inputCls} /></Field>
          </div>
        </ModalShell>
      )}

      {actionMessage && (
        <div
          key={actionMessage.text}
          role={actionMessage.type === 'error' ? 'alert' : 'status'}
          className="ud-toast ud-toast-surface fixed inset-x-3 bottom-[max(1rem,env(safe-area-inset-bottom))] z-[70] mx-auto flex max-w-sm items-center gap-3 rounded-2xl bg-[#17171C] py-3 pl-3.5 pr-2 text-sm font-medium text-white shadow-[0_16px_48px_rgba(15,16,32,0.28)] sm:inset-x-auto sm:bottom-6 sm:right-6"
        >
          <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${actionMessage.type === 'success' ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>
            {actionMessage.type === 'success' ? <CheckCircle className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
          </span>
          <span className="min-w-0 flex-1 leading-5">{actionMessage.text}</span>
          <button type="button" onClick={() => setActionMessage(null)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/60 transition hover:bg-white/10 hover:text-white" aria-label="Dismiss">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}

const METRIC_TONES = {
  violet: 'bg-[#F1EBFF] text-[#8758F6]',
  green: 'bg-green-50 text-green-600',
  amber: 'bg-amber-50 text-amber-600',
  blue: 'bg-sky-50 text-sky-600',
} as const;

function MetricBlock({ label, value, sub, icon, tone, subTone = 'muted' }: { label: string; value: React.ReactNode; sub: string; icon: React.ReactNode; tone: keyof typeof METRIC_TONES; subTone?: 'muted' | 'warn' }) {
  return (
    <div className="min-w-0 bg-white p-4 sm:p-5">
      <div className="flex items-center gap-2.5">
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] [&>svg]:h-4 [&>svg]:w-4 ${METRIC_TONES[tone]}`}>{icon}</span>
        <p className="truncate text-[12px] font-medium text-[#6B6E7A]">{label}</p>
      </div>
      <p className="mt-3 truncate text-[22px] font-bold leading-none tracking-[-0.02em] tabular-nums text-[#17171C] sm:text-[24px]">{value}</p>
      <p className={`mt-1.5 truncate text-xs ${subTone === 'warn' ? 'font-medium text-orange-600' : 'text-[#8A8D99]'}`}>{sub}</p>
    </div>
  );
}

function TabButton({ active, icon, children, onClick }: { active: boolean; icon: React.ReactNode; children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`relative z-10 flex h-10 min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 text-[13px] font-semibold outline-none transition-colors duration-200 focus-visible:ring-4 focus-visible:ring-[#8758F6]/15 sm:gap-2 sm:text-sm ${active ? 'text-white' : 'text-[#5A5D6A] hover:text-[#17171C]'}`}
    >
      <span className="hidden sm:inline-flex">{icon}</span>
      {children}
    </button>
  );
}

function TimelineItem({ title, date, relative, icon, last = false, highlight = false }: { title: string; date: string; relative?: string; icon: React.ReactNode; last?: boolean; highlight?: boolean }) {
  return (
    <li className={`relative flex gap-3.5 ${last ? '' : 'pb-5'}`}>
      {!last && <span className="absolute bottom-0 left-[17px] top-10 w-px bg-[#E7E8EE]" aria-hidden="true" />}
      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ring-4 ring-white ${highlight ? 'bg-[#8758F6] text-white shadow-[0_4px_12px_rgba(135,88,246,0.35)]' : 'bg-[#F1EBFF] text-[#8758F6]'}`}>{icon}</div>
      <div className="flex min-w-0 flex-1 flex-col pt-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[#17171C]">{title}</p>
          <p className="mt-0.5 text-[13px] tabular-nums text-[#666873]">{date}</p>
        </div>
        {relative && <span className="mt-1 self-start whitespace-nowrap rounded-full bg-[#F4F5F8] px-2 py-0.5 text-[11px] font-medium text-[#5A5D6A] sm:mt-0">{relative}</span>}
      </div>
    </li>
  );
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex min-h-[44px] items-center justify-between gap-4 border-b border-[#F0F1F5] py-2.5 last:border-0">
      <dt className="shrink-0 text-[#6B6E7A]">{label}</dt>
      <dd className="min-w-0 truncate text-right font-semibold text-[#17171C]"><Value value={value} /></dd>
    </div>
  );
}

function InfoBlock({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#8A8D99]">{label}</dt>
      <dd className="mt-1 truncate font-semibold tabular-nums text-[#17171C]">{value}</dd>
    </div>
  );
}

function EmptyState({ icon, title, description }: { icon: React.ReactNode; title: string; description: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#DADCE5] bg-[#FAFAFD] px-4 py-10 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-[#8A8D99]">{icon}</div>
      <p className="mt-3 text-sm font-semibold text-[#17171C]">{title}</p>
      <p className="mt-1 text-sm text-[#666873]">{description}</p>
    </div>
  );
}

function FormSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-3 text-sm font-semibold text-[#17171C]">{title}</h3>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

function GoogleG({ className = 'h-3 w-3' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

/** What Google shared about this user, and how their account uses Google. */
function GoogleAccountCard({ google, profileName, profilePhoto }: { google: GoogleIdentity; profileName: string; profilePhoto?: string | null }) {
  const googleName = google.name || [google.givenName, google.familyName].filter(Boolean).join(' ') || null;
  const nameDiffers = googleName && profileName && googleName.trim().toLowerCase() !== profileName.trim().toLowerCase();
  return (
    <SectionCard
      title="Google Account"
      icon={<GoogleG className="h-5 w-5" />}
      badge={
        <Badge className={google.signedUpWithGoogle ? 'border-[#D8CCFF] bg-[#F1EBFF] text-[#8758F6]' : 'border-[#E7E8EE] bg-[#FAFAFD] text-[#666873]'}>
          {google.signedUpWithGoogle ? 'Signed up with Google' : 'Linked later'}
        </Badge>
      }
    >
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#E8EAF0]">
          {google.picture ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={google.picture} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
          ) : (
            <UserRound className="h-6 w-6 text-[#8A90A2]" aria-hidden="true" />
          )}
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-[#17171C]">{googleName || 'Name not shared'}</p>
          <p className="truncate text-xs text-[#666873]">{google.email || '—'}</p>
        </div>
      </div>

      <dl className="mt-3 border-t border-[#F0F1F5] pt-1">
        <GoogleRow label="How they joined" value={google.signedUpWithGoogle ? 'Continue with Google' : 'Email sign-up, then Google'} />
        <GoogleRow label="First name (Google)" value={google.givenName || '—'} />
        <GoogleRow label="Last name (Google)" value={google.familyName || '—'} />
        <GoogleRow label="Profile photo" value={google.picture ? (profilePhoto && profilePhoto !== google.picture ? 'From Google (not used)' : 'From Google') : 'Not shared'} />
        <GoogleRow label="Connected on" value={formatDateTime(google.linkedAt)} />
        <GoogleRow label="Last Google sign-in" value={formatDateTime(google.lastLoginAt)} />
      </dl>

      {nameDiffers && (
        <p className="mt-4 rounded-xl border border-[#E7E8EE] bg-[#FAFAFD] p-3 text-xs text-[#666873]">
          Their profile name is <span className="font-semibold text-[#17171C]">{profileName}</span>; Google calls them <span className="font-semibold text-[#17171C]">{googleName}</span>.
        </p>
      )}
    </SectionCard>
  );
}

function GoogleRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex min-h-[40px] items-center justify-between gap-3 border-b border-[#F3F4F7] py-2 text-sm last:border-0">
      <dt className="shrink-0 text-[#6B6E7A]">{label}</dt>
      <dd className="min-w-0 truncate text-right font-medium text-[#17171C]"><Value value={value} /></dd>
    </div>
  );
}
