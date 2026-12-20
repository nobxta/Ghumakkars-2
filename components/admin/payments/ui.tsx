/**
 * Shared look for the admin Payments and Settlements tabs, so both read as one page:
 * overview stat cards, white cards with one compact filter row, and dense tables
 * with tinted status badges. Brand purple is the only accent.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';

const TD_BASE = 'px-4 py-3 align-middle';

export const ui = {
  card: 'bg-white text-gray-900 rounded-xl border border-gray-200 shadow-[0_1px_3px_rgba(16,24,40,0.05)]',
  cardHeader: 'flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-gray-200',
  input: 'h-9 px-3 rounded-lg border border-gray-200 bg-white text-sm text-gray-900 min-w-0 lg:min-w-[110px] placeholder:text-gray-400 focus:outline-none focus:border-purple-500 focus:ring-4 focus:ring-purple-500/10 transition',
  btn: 'inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50 hover:border-gray-300 disabled:opacity-50 transition',
  btnPrimary: 'inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-purple-700 text-sm font-medium text-white hover:bg-purple-800 disabled:opacity-60 transition',
  link: 'text-purple-700 hover:text-purple-900 hover:underline underline-offset-2',
  table: 'w-full text-sm text-gray-700',
  thead: 'bg-gray-50/80',
  th: 'px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-[0.06em] text-gray-500 whitespace-nowrap border-b border-gray-200',
  tr: 'border-b border-gray-100 last:border-b-0 hover:bg-purple-50/40 transition-colors',
  td: TD_BASE,
  num: `${TD_BASE} text-right tabular-nums whitespace-nowrap text-gray-700`,
  tfoot: 'bg-gray-50/80 border-t border-gray-200 font-semibold text-gray-900',
  mono: 'font-mono text-xs text-gray-600',
  /** One compact row: search, date, Filters button, actions. Wraps on phones. */
  bar: 'flex flex-wrap items-center gap-2 px-3 sm:px-4 py-2.5 border-b border-gray-200',
  /** Compact select with no label of its own: its first option says what it is. */
  select: 'h-9 min-w-0 rounded-lg border border-gray-200 bg-white pl-2.5 pr-7 text-sm text-gray-800 focus:outline-none focus:border-purple-500 focus:ring-4 focus:ring-purple-500/10 transition',
  /** Square icon-only button. */
  iconBtn: 'inline-flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 hover:text-gray-900 disabled:opacity-50 transition',
};

export type Tone = 'green' | 'amber' | 'red' | 'purple' | 'gray' | 'blue';

const BADGE: Record<Tone, string> = {
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  amber: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  red: 'bg-red-50 text-red-700 ring-red-600/20',
  purple: 'bg-purple-50 text-purple-700 ring-purple-600/20',
  blue: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  gray: 'bg-gray-50 text-gray-600 ring-gray-500/20',
};

export function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap ${BADGE[tone]}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />
      {children}
    </span>
  );
}

const ACCENT: Record<Tone, { chip: string; bar: string }> = {
  green: { chip: 'bg-emerald-50 text-emerald-700', bar: 'bg-emerald-500' },
  amber: { chip: 'bg-amber-50 text-amber-700', bar: 'bg-amber-500' },
  red: { chip: 'bg-red-50 text-red-700', bar: 'bg-red-500' },
  purple: { chip: 'bg-purple-50 text-purple-700', bar: 'bg-purple-600' },
  blue: { chip: 'bg-sky-50 text-sky-700', bar: 'bg-sky-500' },
  gray: { chip: 'bg-gray-100 text-gray-600', bar: 'bg-gray-400' },
};

/**
 * A headline figure: label, big value, and up to two lines of context.
 * Used for the fixed "overview" row that ignores the filters below it.
 */
export function StatCard({ label, value, sub, foot, icon, tone = 'purple', footTone, loading, onClick, active }: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  foot?: ReactNode;
  icon?: ReactNode;
  tone?: Tone;
  footTone?: 'good' | 'warn' | 'bad';
  loading?: boolean;
  /** Makes the card a button, e.g. a shortcut to a filter. */
  onClick?: () => void;
  /** Highlights the card while its filter is on. */
  active?: boolean;
}) {
  const a = ACCENT[tone];
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag data-static
      {...(onClick ? { type: 'button' as const, onClick, 'aria-pressed': !!active } : {})}
      className={`${ui.card} relative flex min-w-0 flex-col overflow-hidden px-3 py-3 sm:px-4 sm:py-3.5 text-left ${onClick ? 'transition hover:border-purple-300 hover:shadow-md focus:outline-none focus-visible:ring-4 focus-visible:ring-purple-500/15' : ''} ${active ? 'border-purple-400 ring-1 ring-purple-400' : ''}`}
    >
      <span className={`absolute inset-y-0 left-0 w-[3px] ${a.bar}`} aria-hidden="true" />
      <span className="flex min-w-0 items-center gap-2">
        {icon && <span className={`hidden sm:flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md [&>svg]:h-3.5 [&>svg]:w-3.5 ${a.chip}`}>{icon}</span>}
        <span className="block truncate text-[10.5px] sm:text-[11px] font-semibold uppercase tracking-[0.07em] text-gray-500">{label}</span>
      </span>
      {loading ? (
        <span className="block mt-2 space-y-1.5">
          <span className="block h-6 w-24 animate-pulse rounded bg-gray-100" />
          <span className="block h-3 w-full max-w-[9rem] animate-pulse rounded bg-gray-100" />
        </span>
      ) : (
        <>
          <span className="block mt-1 truncate text-lg sm:text-xl 2xl:text-2xl font-semibold leading-tight tabular-nums tracking-tight text-gray-900">{value}</span>
          {sub && <span className="block mt-0.5 line-clamp-2 text-[11px] sm:text-xs leading-snug text-gray-500">{sub}</span>}
          {foot && (
            <span className={`block mt-auto pt-2 text-[11px] sm:text-xs font-medium leading-snug ${footTone === 'good' ? 'text-emerald-700' : footTone === 'warn' ? 'text-amber-700' : footTone === 'bad' ? 'text-red-700' : 'text-gray-600'}`}>
              <span className="block line-clamp-2 break-words">{foot}</span>
            </span>
          )}
        </>
      )}
    </Tag>
  );
}


/** Search field with its icon, for the compact filter row. */
export function SearchBox({ value, onChange, placeholder, className = '' }: {
  value: string; onChange: (v: string) => void; placeholder: string; className?: string;
}) {
  return (
    <div className={`relative ${className}`}>
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
      <input
        value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder}
        className={`${ui.input} w-full pl-8 ${value ? 'pr-8' : ''}`}
      />
      {value && (
        <button onClick={() => onChange('')} aria-label="Clear search" className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700">
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

/** "Filters" button that opens the extra filters; shows how many are on. */
export function FilterToggle({ open, count, onClick }: { open: boolean; count: number; onClick: () => void }) {
  return (
    <button
      type="button" onClick={onClick} aria-expanded={open}
      className={`inline-flex h-9 flex-shrink-0 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition ${open || count ? 'border-purple-300 bg-purple-50 text-purple-800' : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'}`}
    >
      <SlidersHorizontal className="h-4 w-4" />
      <span className="hidden sm:inline">Filters</span>
      {count > 0 && <span className="min-w-[1.25rem] rounded-full bg-purple-700 px-1.5 text-[11px] font-semibold leading-5 text-white">{count}</span>}
    </button>
  );
}

/** The extra filters, in a tight grid under the filter row. */
export function FilterPanel({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 border-b border-gray-200 bg-gray-50/70 px-3 sm:px-4 py-2.5">
      {children}
    </div>
  );
}

/** A control in the filter panel with a small label. */
export function MiniField({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={`flex min-w-0 flex-col gap-0.5 ${wide ? 'col-span-2' : ''} [&>select]:w-full`}>
      <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-gray-500">{label}</span>
      {children}
    </label>
  );
}

/**
 * One slim strip under the filters: active filter tags on the left, the
 * totals for what's selected on the right.
 */
export function ResultBar({ chips = [], onClearAll, items }: {
  chips?: { label: string; clear: () => void }[];
  onClearAll?: () => void;
  items: { label: string; value: string; tone?: 'good' | 'warn' | 'bad' }[];
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-gray-200 bg-gray-50/60 px-3 sm:px-4 py-2">
      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map((c) => (
            <span key={c.label} className="inline-flex items-center gap-0.5 rounded-full bg-purple-50 py-0.5 pl-2 pr-0.5 text-[11px] font-medium text-purple-800 ring-1 ring-inset ring-purple-600/20">
              <span className="max-w-[12rem] truncate">{c.label}</span>
              <button onClick={c.clear} aria-label={`Remove filter ${c.label}`} className="rounded-full p-0.5 hover:bg-purple-100"><X className="h-3 w-3" /></button>
            </span>
          ))}
          {onClearAll && <button onClick={onClearAll} className="text-[11px] font-medium text-gray-500 hover:text-gray-800">Clear</button>}
        </div>
      )}
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 sm:ml-auto">
        {items.map((it) => (
          <span key={it.label} className="text-[11px] sm:text-xs whitespace-nowrap">
            <span className="text-gray-500">{it.label} </span>
            <span className={`font-semibold tabular-nums ${it.tone === 'good' ? 'text-emerald-700' : it.tone === 'warn' ? 'text-amber-700' : it.tone === 'bad' ? 'text-red-700' : 'text-gray-900'}`}>{it.value}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** Segmented switch, used for the views inside a card. */
export function Segmented<T extends string>({ value, onChange, items }: {
  value: T;
  onChange: (v: T) => void;
  items: { value: T; label: string; count?: number }[];
}) {
  return (
    <div className="inline-flex max-w-full overflow-x-auto rounded-lg bg-gray-100 p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {items.map((it) => {
        const on = it.value === value;
        return (
          <button
            key={it.value}
            onClick={() => onChange(it.value)}
            className={`h-7 px-2.5 sm:px-3 rounded-md text-[13px] sm:text-sm font-medium whitespace-nowrap transition ${on ? 'bg-white text-gray-900 shadow-sm ring-1 ring-gray-200' : 'text-gray-500 hover:text-gray-800'}`}
          >
            {it.label}
            {it.count !== undefined && <span className={`ml-1.5 tabular-nums ${on ? 'text-purple-700' : 'text-gray-400'}`}>{it.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function CardTitle({ title, count, sub }: { title: string; count?: number; sub?: string }) {
  return (
    <div className="min-w-0">
      <h2 className="text-sm font-semibold text-gray-900">
        {title}
        {count !== undefined && <span className="ml-2 text-gray-400 font-normal tabular-nums">{count}</span>}
      </h2>
      {sub && <p className="text-xs text-gray-500 mt-0.5">{sub}</p>}
    </div>
  );
}

/** Rupees, e.g. ₹12,500. */
export const fmtINR = (n: number | string | null | undefined) =>
  '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

/** Razorpay timestamps are unix seconds. */
export const fmtUnix = (s: number | null | undefined, withTime = true) =>
  s
    ? new Date(s * 1000).toLocaleString('en-IN', withTime
        ? { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
        : { day: 'numeric', month: 'short', year: 'numeric' })
    : '—';

/** Empty / error / loading states inside a card. */
export function CardState({ icon, title, sub, action }: { icon?: ReactNode; title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="px-6 py-14 text-center">
      {icon && <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-purple-50 text-purple-700">{icon}</div>}
      <p className="text-sm font-semibold text-gray-900">{title}</p>
      {sub && <p className="mx-auto mt-1 max-w-sm text-sm text-gray-500">{sub}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/**
 * Popup: a bottom sheet on phones, a centred dialog from `sm` up. Closes on
 * the backdrop and Esc, and locks page scroll while open.
 */
export function Modal({ open, onClose, title, sub, children, footer, size = 'md' }: {
  open: boolean;
  onClose: () => void;
  title: string;
  sub?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
}) {
  useModalEffects(open, onClose);
  if (!open) return null;
  const w = size === 'sm' ? 'sm:max-w-md' : size === 'lg' ? 'sm:max-w-2xl' : 'sm:max-w-lg';
  return (
    <div className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center bg-black/60 sm:p-4" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className={`flex w-full ${w} max-h-[92dvh] flex-col rounded-t-2xl sm:rounded-2xl bg-white shadow-2xl`} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 border-b border-gray-200 px-4 sm:px-5 py-3.5">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-gray-900">{title}</h2>
            {sub && <p className="mt-0.5 text-xs text-gray-500">{sub}</p>}
          </div>
          <button onClick={onClose} aria-label="Close" className="-mr-1 rounded-md p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700">
            <svg viewBox="0 0 20 20" className="h-5 w-5" fill="currentColor" aria-hidden="true"><path d="M5.3 5.3a1 1 0 0 1 1.4 0L10 8.6l3.3-3.3a1 1 0 1 1 1.4 1.4L11.4 10l3.3 3.3a1 1 0 0 1-1.4 1.4L10 11.4l-3.3 3.3a1 1 0 0 1-1.4-1.4L8.6 10 5.3 6.7a1 1 0 0 1 0-1.4Z" /></svg>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4">{children}</div>
        {footer && <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 border-t border-gray-200 px-4 sm:px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>
  );
}

function useModalEffects(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [open, onClose]);
}
