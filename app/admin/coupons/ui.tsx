import {
  CSSProperties,
  KeyboardEvent as ReactKey,
  MouseEvent as ReactMouse,
  ReactNode,
  RefObject,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Check, ChevronDown, Copy, HelpCircle, Loader2, Search, X } from 'lucide-react';
import { api, label, money, count, Row, statusName, statusNote, statusOf, useNames } from './data';
import s from './studio.module.css';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

/* ── Floating layer: rendered in the browser's top layer so scrolling panels never clip it ── */

const layers: symbol[] = [];
function useFloating(
  open: boolean,
  anchor: RefObject<HTMLElement>,
  panel: RefObject<HTMLElement>,
  align: 'start' | 'end' | 'center' = 'start',
) {
  useLayoutEffect(() => {
    const el = panel.current,
      from = anchor.current;
    if (!open || !el || !from) return;
    el.setAttribute('popover', 'manual');
    (el as any).showPopover?.();
    function place() {
      const a = from.getBoundingClientRect(),
        w = el.offsetWidth,
        h = el.offsetHeight,
        below = innerHeight - a.bottom - 14,
        above = a.top - 14;
      const left = align === 'end' ? a.right - w : align === 'center' ? a.left + a.width / 2 - w / 2 : a.left;
      const up = h > below && above > below;
      el.style.left = Math.max(8, Math.min(left, innerWidth - w - 8)) + 'px';
      el.style.top = (up ? Math.max(8, a.top - h - 6) : a.bottom + 6) + 'px';
      el.style.setProperty('--room', Math.max(180, up ? above : below) + 'px');
    }
    place();
    const resize = new ResizeObserver(place);
    resize.observe(el);
    addEventListener('resize', place);
    addEventListener('scroll', place, true);
    return () => {
      resize.disconnect();
      removeEventListener('resize', place);
      removeEventListener('scroll', place, true);
    };
  }, [open, align, anchor, panel]);
}

const focusable =
  'button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled)';

export function Popover({
  trigger,
  title,
  children,
  align = 'start',
  menu = false,
  width,
  wrap,
  onOpen,
}: {
  trigger: (p: {
    onClick: (e: ReactMouse) => void;
    'aria-expanded': boolean;
    'aria-haspopup': 'menu' | 'dialog';
  }) => ReactNode;
  title: string;
  children: (close: () => void) => ReactNode;
  align?: 'start' | 'end';
  menu?: boolean;
  width?: number;
  wrap?: string;
  onOpen?: () => void;
}) {
  const [open, set] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null),
    panel = useRef<HTMLDivElement>(null);
  useFloating(open, anchor, panel, align);
  function close() {
    set(false);
    anchor.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }
  useEffect(() => {
    if (!open) return;
    const id = Symbol();
    layers.push(id);
    const first = panel.current?.querySelector<HTMLElement>(
      menu ? '[role^=menuitem]:not(:disabled)' : '[data-autofocus]',
    );
    (first || panel.current)?.focus({ preventScroll: true });
    function outside(e: Event) {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !anchor.current?.contains(t)) set(false);
    }
    function key(e: KeyboardEvent) {
      if (e.key !== 'Escape' || layers[layers.length - 1] !== id) return;
      // Only this layer closes. A dialog underneath stays open.
      e.preventDefault();
      e.stopPropagation();
      close();
    }
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', key, true);
    return () => {
      layers.splice(layers.indexOf(id), 1);
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', key, true);
    };
  }, [open, menu]);
  function move(e: ReactKey) {
    if (e.key === 'Tab') {
      const all = Array.from(panel.current.querySelectorAll<HTMLElement>(focusable));
      const edge = e.shiftKey ? all[0] : all[all.length - 1];
      if (menu || document.activeElement === edge || !all.length) {
        e.preventDefault();
        e.stopPropagation();
        close();
      }
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    if (!menu && !(e.target as Element).closest('[data-list]')) return;
    const items = Array.from(
      panel.current.querySelectorAll<HTMLElement>('[role^=menuitem]:not(:disabled),[data-option]'),
    );
    if (!items.length) return;
    e.preventDefault();
    e.stopPropagation();
    const at = items.indexOf(document.activeElement as HTMLElement);
    const to =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? items.length - 1
          : at < 0
            ? e.key === 'ArrowDown'
              ? 0
              : items.length - 1
            : (at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    items[to].focus();
  }
  return (
    <span className={cx(s.anchor, wrap)} ref={anchor}>
      {trigger({
        onClick: (e) => {
          e.stopPropagation();
          if (!open) onOpen?.();
          set(!open);
        },
        'aria-expanded': open,
        'aria-haspopup': menu ? 'menu' : 'dialog',
      })}
      {open && (
        <div
          ref={panel}
          role={menu ? 'menu' : 'dialog'}
          aria-label={title}
          tabIndex={-1}
          className={cx(s.popover, menu && s.menu)}
          style={width ? { width } : undefined}
          onKeyDown={move}
          onClick={(e) => e.stopPropagation()}
        >
          {children(close)}
        </div>
      )}
    </span>
  );
}
export function MenuItem({
  icon,
  children,
  onSelect,
  danger,
  checked,
  disabled,
}: {
  icon?: ReactNode;
  children: ReactNode;
  onSelect: () => void;
  danger?: boolean;
  checked?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role={checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
      aria-checked={checked}
      disabled={disabled}
      className={cx(s.item, danger && s.danger)}
      onClick={onSelect}
    >
      {checked === undefined ? icon : <i className={s.tick}>{checked && <Check size={14} />}</i>}
      {children}
    </button>
  );
}
/** Short explanation for a setting, shown on hover, focus or tap. */
export function Hint({ children }: { children: string }) {
  const [open, set] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLSpanElement>(null),
    id = useId();
  useFloating(open, anchor, panel, 'center');
  return (
    <span className={s.anchor}>
      <button
        ref={anchor}
        type="button"
        className={s.hint}
        aria-label="More information"
        aria-describedby={open ? id : undefined}
        onMouseEnter={() => set(true)}
        onMouseLeave={() => set(false)}
        onFocus={() => set(true)}
        onBlur={() => set(false)}
        onClick={(e) => {
          e.preventDefault();
          set(true);
        }}
      >
        <HelpCircle size={14} />
      </button>
      {open && (
        <span ref={panel} id={id} role="tooltip" className={s.tooltip}>
          {children}
        </span>
      )}
    </span>
  );
}

/* ── Dialogs ── */

// Nested dialogs can unmount together with their parent.
let locks = 0;
let originalOverflow = '';
export function Dialog({
  title,
  subtitle,
  kind = 'small',
  close,
  children,
  footer,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  kind?: 'small' | 'editor' | 'drawer';
  close: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    id = useId();
  const pressed = useRef(false);
  useEffect(() => {
    const el = ref.current!,
      prior = document.activeElement as HTMLElement;
    if (locks++ === 0) {
      originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    el.showModal();
    el.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true });
    return () => {
      el.close();
      if (--locks === 0) document.body.style.overflow = originalOverflow;
      prior?.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      data-studio=""
      ref={ref}
      aria-labelledby={id}
      className={cx(s.modal, s[kind])}
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        close();
      }}
      // Only a press that starts on the backdrop closes, so dragging a text selection out does not.
      onPointerDown={(e) => (pressed.current = e.target === ref.current)}
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === ref.current && pressed.current) close();
      }}
    >
      <div className={s.frame}>
        <header className={s.modalHead}>
          <div>
            <h2 id={id}>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className={s.icon} aria-label="Close" onClick={close}>
            <X size={18} />
          </button>
        </header>
        <div data-scroll="" className={s.scroll}>{children}</div>
        {footer && <footer className={s.modalFoot}>{footer}</footer>}
      </div>
    </dialog>
  );
}
export function Confirm({
  title,
  children,
  action,
  danger,
  busy,
  error,
  close,
  confirm,
}: {
  title: string;
  children: ReactNode;
  action: string;
  danger?: boolean;
  busy?: boolean;
  error?: string;
  close: () => void;
  confirm: () => void;
}) {
  return (
    <Dialog
      title={title}
      close={() => !busy && close()}
      footer={
        <>
          <button type="button" className={s.btn} disabled={busy} data-autofocus onClick={close}>
            Cancel
          </button>
          <button
            type="button"
            className={cx(s.btn, danger ? s.destructive : s.primary)}
            disabled={busy}
            onClick={confirm}
          >
            {busy && <Loader2 size={15} className={s.spin} />}
            {action}
          </button>
        </>
      }
    >
      <div className={s.prose}>{children}</div>
      {error && <Alert>{error}</Alert>}
    </Dialog>
  );
}
export function Alert({ children, tone = 'bad' }: { children: ReactNode; tone?: 'bad' | 'warn' | 'info' }) {
  return (
    <div role={tone === 'bad' ? 'alert' : 'status'} className={s.alert} data-tone={tone}>
      {children}
    </div>
  );
}
/** Sits in the top layer so it stays visible above an open dialog. */
export function Toast({ text, tone, seq }: { text: string; tone: 'ok' | 'bad'; seq: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current as any;
    el.setAttribute('popover', 'manual');
    el.showPopover?.();
    return () => el.hidePopover?.();
  }, [seq]);
  return (
    <div ref={ref} role="status" className={s.toast} data-tone={tone}>
      {tone === 'ok' ? <Check size={16} /> : <X size={16} />}
      {text}
    </div>
  );
}

/* ── Form controls ── */

export function Field({
  label: text,
  hint,
  note,
  error,
  wide,
  children,
}: {
  label: string;
  hint?: string;
  note?: ReactNode;
  error?: string;
  wide?: boolean;
  children: (p: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string }) => ReactNode;
}) {
  const id = useId();
  return (
    <div className={cx(s.field, wide && s.wide)}>
      <div className={s.fieldLabel}>
        <label htmlFor={id}>{text}</label>
        {hint && <Hint>{hint}</Hint>}
      </div>
      {children({ id, 'aria-invalid': !!error, 'aria-describedby': error || note ? id + 'n' : undefined })}
      {(error || note) && (
        <small id={id + 'n'} className={error ? s.error : undefined} role={error ? 'alert' : undefined}>
          {error || note}
        </small>
      )}
    </div>
  );
}
export function NumberField({
  prefix,
  suffix,
  value,
  onChange,
  whole,
  ...rest
}: {
  prefix?: string;
  suffix?: string;
  value: any;
  onChange: (v: string) => void;
  whole?: boolean;
  [k: string]: any;
}) {
  return (
    <div className={s.affix}>
      {prefix && <span>{prefix}</span>}
      <input
        type="number"
        inputMode={whole ? 'numeric' : 'decimal'}
        min={0}
        step={whole ? 1 : 0.01}
        value={value ?? ''}
        // Scrolling the page over a focused number must not change it.
        onWheel={(e) => e.currentTarget.blur()}
        onChange={(e) => onChange(e.target.value)}
        {...rest}
      />
      {suffix && <span>{suffix}</span>}
    </div>
  );
}
export function Segmented<T extends string>({
  label: text,
  value,
  onChange,
  options,
  small,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode; title?: string }[];
  small?: boolean;
}) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={text} className={cx(s.segmented, small && s.segSmall)}>
      {options.map((o) => (
        <label key={o.value} title={o.title}>
          <input
            type="radio"
            name={name}
            checked={value === o.value}
            aria-label={o.title}
            onChange={() => onChange(o.value)}
          />
          <span>{o.label}</span>
        </label>
      ))}
    </div>
  );
}
export function RadioCards<T extends string>({
  label: text,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; note: string }[];
}) {
  const name = useId();
  return (
    <fieldset className={cx(s.radios, s.wide)}>
      <legend>{text}</legend>
      {options.map((o) => (
        <label key={o.value}>
          <input type="radio" name={name} checked={value === o.value} onChange={() => onChange(o.value)} />
          <span>
            <b>{o.label}</b>
            <small>{o.note}</small>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
export function Switch({
  label: text,
  note,
  checked,
  onChange,
}: {
  label: string;
  note?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  const id = useId();
  return (
    <div className={cx(s.switchRow, s.wide)}>
      <label htmlFor={id}>
        <b>{text}</b>
        {note && <small>{note}</small>}
      </label>
      <input
        id={id}
        type="checkbox"
        role="switch"
        className={s.switch}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
    </div>
  );
}
export function Checkbox({
  name,
  checked,
  some,
  onChange,
}: {
  name: string;
  checked: boolean;
  some?: boolean;
  onChange: () => void;
}) {
  return (
    <label className={s.check} onClick={(e) => e.stopPropagation()}>
      <input
        type="checkbox"
        aria-label={name}
        checked={checked}
        ref={(el) => {
          if (el) el.indeterminate = !!some && !checked;
        }}
        onChange={onChange}
      />
    </label>
  );
}
/** Range slider with a filled track. Pair it with a NumberField for exact entry. */
export function Slider({
  value,
  min,
  max,
  step = 1,
  onChange,
  text,
  ...rest
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  text: string;
  [k: string]: any;
}) {
  const at = ((Math.min(max, Math.max(min, value)) - min) / (max - min)) * 100;
  return (
    <input
      type="range"
      className={s.slider}
      style={{ '--at': at + '%' } as CSSProperties}
      min={min}
      max={max}
      step={step}
      value={value}
      aria-valuetext={text}
      onChange={(e) => onChange(Number(e.target.value))}
      {...rest}
    />
  );
}
export function DateField({
  value,
  onChange,
  presets,
  ...rest
}: {
  value: string;
  onChange: (v: string) => void;
  presets?: { label: string; value: string }[];
  [k: string]: any;
}) {
  return (
    <>
      <input
        type="date"
        className={s.input}
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        {...rest}
      />
      {presets && (
        <div className={s.presets}>
          {presets.map((p) => (
            <button
              key={p.label}
              type="button"
              aria-pressed={(value || '') === p.value}
              onClick={() => onChange(p.value)}
            >
              {p.label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
/** Searchable dropdown for customers, trips, campaigns and coupons. */
export function Picker({
  kind,
  ids,
  onChange,
  single = false,
  disabled,
  placeholder,
  ...rest
}: {
  kind: string;
  ids: string[];
  onChange: (a: string[]) => void;
  single?: boolean;
  disabled?: boolean;
  placeholder?: string;
  [k: string]: any;
}) {
  const { names, learn } = useNames(kind, ids);
  const noun = kind === 'users' ? 'customers' : kind;
  const empty = placeholder || (single ? 'Choose a ' + noun.slice(0, -1) : 'Choose ' + noun);
  return (
    <div className={s.picker}>
      <Popover
        title={empty}
        wrap={s.block}
        width={340}
        trigger={(p) => (
          <button {...p} {...rest} type="button" disabled={disabled} className={s.select}>
            <span data-empty={!ids.length || undefined}>
              {!ids.length
                ? empty
                : single
                  ? names[ids[0]] || 'Loading…'
                  : ids.length + ' ' + (ids.length === 1 ? noun.slice(0, -1) : noun) + ' selected'}
            </span>
            <ChevronDown size={16} />
          </button>
        )}
      >
        {(close) => (
          <Options
            {...{ kind, ids, single, noun }}
            toggle={(r) => {
              learn(r);
              onChange(ids.includes(r.id) ? ids.filter((i) => i !== r.id) : single ? [r.id] : [...ids, r.id]);
              if (single) close();
            }}
            done={close}
          />
        )}
      </Popover>
      {!single && !!ids.length && (
        <div className={s.chips}>
          {ids.slice(0, 12).map((id) => (
            <button
              key={id}
              type="button"
              className={s.chip}
              disabled={disabled}
              aria-label={'Remove ' + (names[id] || id)}
              onClick={() => onChange(ids.filter((i) => i !== id))}
            >
              <span>{names[id] || '…'}</span>
              <X size={13} />
            </button>
          ))}
          {ids.length > 12 && <small>+{ids.length - 12} more</small>}
          {ids.length > 1 && (
            <button type="button" className={s.link} onClick={() => onChange([])}>
              Clear all
            </button>
          )}
        </div>
      )}
      {single && !!ids.length && !disabled && (
        <button type="button" className={s.link} onClick={() => onChange([])}>
          Clear selection
        </button>
      )}
    </div>
  );
}
function Options({
  kind,
  ids,
  single,
  noun,
  toggle,
  done,
}: {
  kind: string;
  ids: string[];
  single: boolean;
  noun: string;
  toggle: (r: Row) => void;
  done: () => void;
}) {
  const [term, setTerm] = useState(''),
    [page, setPage] = useState(1),
    [rows, set] = useState<Row[]>([]),
    [state, move] = useState({ loading: true, more: false, error: '' });
  useEffect(() => {
    const c = new AbortController();
    move((x) => ({ ...x, loading: true, error: '' }));
    const timer = setTimeout(
      () =>
        api(
          new URLSearchParams({ pick: kind, q: term, page: String(page) }).toString(),
          undefined,
          c.signal,
        )
          .then((d) => {
            set((r) => (page === 1 ? d[kind] : [...r, ...d[kind]]));
            move({ loading: false, more: d.more, error: '' });
          })
          .catch((e) => !c.signal.aborted && move({ loading: false, more: false, error: e.message })),
      term ? 250 : 0,
    );
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [kind, term, page]);
  return (
    <div data-list="">
      <div className={s.optionSearch}>
        <Search size={15} />
        <input
          data-autofocus
          type="search"
          placeholder={'Search ' + noun}
          aria-label={'Search ' + noun}
          value={term}
          onChange={(e) => {
            setPage(1);
            setTerm(e.target.value);
          }}
        />
      </div>
      <div className={s.options} aria-busy={state.loading}>
        {state.error ? (
          <p role="alert">{state.error}</p>
        ) : !rows.length ? (
          <p>{state.loading ? 'Loading…' : term ? 'No matches for “' + term + '”' : 'No ' + noun + ' yet'}</p>
        ) : (
          rows.map((r) => {
            const on = ids.includes(r.id);
            return (
              <button key={r.id} type="button" data-option="" aria-pressed={on} onClick={() => toggle(r)}>
                <i className={s.tick} data-box={!single || undefined}>
                  {on && <Check size={13} />}
                </i>
                <span>{label(r)}</span>
              </button>
            );
          })
        )}
        {state.more && (
          <button type="button" className={s.link} disabled={state.loading} onClick={() => setPage(page + 1)}>
            {state.loading ? 'Loading…' : 'Load more'}
          </button>
        )}
      </div>
      {!single && (
        <footer className={s.popFoot}>
          <span>{ids.length} selected</span>
          <button type="button" className={cx(s.btn, s.primary, s.slim)} onClick={done}>
            Done
          </button>
        </footer>
      )}
    </div>
  );
}

/* ── Display ── */

export function Pill({ r }: { r: Row }) {
  const status = statusOf(r);
  return (
    <span className={s.pill} data-status={status} title={statusNote(r) || undefined}>
      {statusName(status)}
    </span>
  );
}
export function CopyCode({ code, notify }: { code: string; notify: (t: string, bad?: boolean) => void }) {
  const [done, set] = useState(false);
  return (
    <button
      type="button"
      className={s.icon}
      aria-label={'Copy ' + code}
      title="Copy code"
      disabled={!code}
      onClick={async (e) => {
        e.stopPropagation();
        try {
          await navigator.clipboard.writeText(code);
          set(true);
          notify(code + ' copied');
          setTimeout(() => set(false), 1600);
        } catch {
          notify('Clipboard is blocked in this browser', true);
        }
      }}
    >
      {done ? <Check size={15} /> : <Copy size={15} />}
    </button>
  );
}
export function Meter({
  value,
  limit,
  cash,
  unit = '',
}: {
  value: number;
  limit?: number | null;
  cash?: boolean;
  unit?: string;
}) {
  const fmt = (n: number) => (cash ? money(n) : count(n));
  const part = limit ? Math.min(100, (100 * Number(value || 0)) / Number(limit)) : 0;
  return (
    <div className={s.meter} title={limit ? Math.round(part) + '% used, including unpaid holds' : 'No limit'}>
      <span>
        {fmt(value)}
        <small>{limit ? ' / ' + fmt(limit) : unit && ' ' + unit}</small>
      </span>
      {!!limit && (
        <i>
          <b style={{ width: part + '%' }} data-full={part >= 100 || undefined} />
        </i>
      )}
    </div>
  );
}
export function Empty({
  icon,
  title,
  children,
  action,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className={s.empty}>
      <i>{icon}</i>
      <h3>{title}</h3>
      <p>{children}</p>
      {action}
    </div>
  );
}
export function Bones({ rows = 6 }: { rows?: number }) {
  return (
    <div className={s.bones} aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="sk" />
      ))}
    </div>
  );
}
