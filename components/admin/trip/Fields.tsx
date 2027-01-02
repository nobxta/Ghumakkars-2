'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState, type InputHTMLAttributes } from 'react';
import { Check, ChevronDown, Minus, Plus } from 'lucide-react';
import { useGlide } from './useGlide';
import s from './trip.module.css';

interface Shared { label: string; /** Said after the label, in grey. */ aside?: string; /** What is wrong with it, in words. */ wrong?: string }

/** One thing to write: its label above, an example inside. */
export function Field({ label, aside, wrong, money, hint, ...input }: Shared & { money?: boolean; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className={s.cell}>
      <label htmlFor={id} className={s.label}>{label}{aside && <i> {aside}</i>}</label>
      <div className={s.field} data-money={money}>
        {money && <span className={s.rupee} aria-hidden>₹</span>}
        {/* Turning the wheel over a number would change it. */}
        <input id={id} placeholder={hint} autoComplete="off" aria-invalid={!!wrong || undefined} onWheel={money ? (e) => e.currentTarget.blur() : undefined} {...input} />
      </div>
      {wrong && <span className={s.wrong} role="alert">{wrong}</span>}
    </div>
  );
}

export interface Choice { value: string; label: string; note?: string }

/** Choosing one from a list. Looks like a field, and opens its own list instead of the browser's. */
export function Pick({ label, wrong, value, choices, empty, disabled, onChange }: Shared & {
  value: string; choices: Choice[]; /** Said when nothing is chosen. */ empty?: string; disabled?: boolean; onChange: (value: string) => void;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const chosen = choices.find((c) => c.value === value);
  const now = useRef({ choices, at });
  now.current = { choices, at };

  const choose = (next: string) => {
    setOpen(false);
    button.current?.focus();
    if (next === value) return;
    onChange(next);
    // The window asks before closing when something was changed.
    button.current?.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const show = () => {
    setAt(Math.max(0, choices.findIndex((c) => c.value === value)));
    setOpen(true);
  };

  // Above everything, so no window can cut it off; under the field, or over it when there is no room.
  useLayoutEffect(() => {
    if (!open) return;
    const box = list.current!;
    const field = button.current!.getBoundingClientRect();
    box.setAttribute('popover', 'manual');
    box.showPopover?.();
    const under = window.innerHeight - field.bottom - 16, over = field.top - 16;
    const up = under < Math.min(box.scrollHeight, 220) && over > under;
    const width = Math.max(field.width, 180);
    Object.assign(box.style, {
      left: `${Math.max(8, Math.min(field.left, window.innerWidth - width - 8))}px`, width: `${width}px`, maxHeight: `${Math.min(272, up ? over : under)}px`,
      top: up ? 'auto' : `${field.bottom + 6}px`, bottom: up ? `${window.innerHeight - field.top + 6}px` : 'auto',
    });
    const row = box.querySelector<HTMLElement>('[aria-selected="true"]');
    if (row) box.scrollTop = row.offsetTop - box.clientHeight / 2 + row.offsetHeight / 2;
  }, [open]);

  const pickAt = useRef(choose);
  pickAt.current = choose;
  useEffect(() => {
    if (!open) return;
    let typed = '', last = 0;
    const go = (to: number) => {
      const next = Math.max(0, Math.min(now.current.choices.length - 1, to));
      setAt(next);
      list.current?.children[next]?.scrollIntoView({ block: 'nearest' });
    };
    const key = (e: KeyboardEvent) => {
      const { choices: all, at: here } = now.current;
      if (e.key === 'Tab') return setOpen(false);
      const to = { ArrowDown: here + 1, ArrowUp: here - 1, Home: 0, End: all.length - 1 }[e.key];
      if (to !== undefined) go(to);
      else if (e.key === 'Enter' || (e.key === ' ' && e.timeStamp - last > 700)) { if (all[here]) pickAt.current(all[here].value); }
      else if (e.key === 'Escape') setOpen(false);
      else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
        typed = e.timeStamp - last > 700 ? e.key : typed + e.key;
        last = e.timeStamp;
        const found = all.findIndex((c) => c.label.toLowerCase().includes(typed.toLowerCase()));
        if (found >= 0) go(found);
      } else return;
      e.preventDefault();
      e.stopPropagation();
    };
    const away = (e: Event) => { if (!list.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) setOpen(false); };
    const gone = () => setOpen(false);
    window.addEventListener('keydown', key, true);
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('scroll', away, true);
    window.addEventListener('resize', gone);
    return () => {
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('pointerdown', away, true);
      window.removeEventListener('scroll', away, true);
      window.removeEventListener('resize', gone);
    };
  }, [open]);

  return (
    <div className={s.cell}>
      <span id={`${id}name`} className={s.label} onClick={() => button.current?.focus()}>{label}</span>
      <button ref={button} type="button" role="combobox" className={`no-min-touch ${s.field}`} disabled={disabled}
        aria-haspopup="listbox" aria-expanded={open} aria-controls={`${id}list`} aria-labelledby={`${id}name ${id}value`} aria-invalid={!!wrong || undefined}
        aria-activedescendant={open ? `${id}${at}` : undefined}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={(e) => { if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); show(); } }}>
        <span id={`${id}value`} className={s.value} data-none={!chosen || !value}>{chosen?.label || empty || ''}</span>
        <ChevronDown aria-hidden />
      </button>
      {wrong && <span className={s.wrong} role="alert">{wrong}</span>}
      {open && (
        <ul ref={list} id={`${id}list`} role="listbox" aria-labelledby={`${id}name`} className={s.options}>
          {choices.map((c, i) => (
            <li key={c.value} id={`${id}${i}`} role="option" aria-selected={c.value === value} data-at={i === at}
              onPointerMove={() => setAt(i)} onClick={() => choose(c.value)}>
              <span>{c.label}</span>
              {c.note && <i>{c.note}</i>}
              {c.value === value && <Check aria-hidden />}
            </li>
          ))}
          {choices.length === 0 && <li data-none>Nothing to choose</li>}
        </ul>
      )}
    </div>
  );
}

/** A few choices side by side. */
export function Segments({ label, value, choices, clears, onChange }: { label: string; value: string; choices: readonly (readonly [string, string])[]; /** Pressing the chosen one again clears it. */ clears?: boolean; onChange: (value: string) => void }) {
  const name = useId();
  const row = useRef<HTMLDivElement>(null);
  useGlide(row, value);
  return (
    <div className={s.cell}>
      <span id={`${name}name`} className={s.label}>{label}</span>
      <div ref={row} className={s.segments} role="radiogroup" aria-labelledby={`${name}name`}>
        {choices.map(([key, words]) => (
          <label key={key}>
            <input type="radio" name={name} checked={value === key} onChange={() => onChange(key)} onClick={() => { if (clears && value === key) onChange(''); }} />
            <span>{words}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

/** How many, with a minus and a plus. */
export function Count({ label, value, min = 1, max = 60, onChange }: Shared & { value: number; min?: number; max?: number; onChange: (value: number) => void }) {
  return (
    <div className={s.cell} role="group" aria-label={label}>
      <span className={s.label} aria-hidden>{label}</span>
      <div className={s.count}>
        <button type="button" className="no-min-touch" onClick={() => onChange(value - 1)} disabled={value <= min} aria-label="One less"><Minus aria-hidden /></button>
        <output aria-live="polite"><b key={value}>{value}</b></output>
        <button type="button" className="no-min-touch" onClick={() => onChange(value + 1)} disabled={value >= max} aria-label="One more"><Plus aria-hidden /></button>
      </div>
    </div>
  );
}

/** Something that can be on or off, as a small button with a plus that becomes a tick. */
export function Chip({ on, onChange, children }: { on: boolean; onChange: (on: boolean) => void; children: string }) {
  return (
    <label className={s.chip}>
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span>{on ? <Check aria-hidden /> : <Plus aria-hidden />}{children}</span>
    </label>
  );
}
