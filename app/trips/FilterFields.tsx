import type { ReactNode } from 'react';
import type { BudgetKey, Filters, LengthKey, SortKey } from '@/lib/trips-list-view';

export const BUDGETS: { value: Exclude<BudgetKey, ''>; label: string; min: number; max: number }[] = [
  { value: 'u5', label: 'Under ₹5,000', min: 0, max: 4999.99 },
  { value: '5to10', label: '₹5,000–10,000', min: 5000, max: 10000 },
  { value: '10to15', label: '₹10,000–15,000', min: 10000.01, max: 15000 },
  { value: 'o15', label: 'Over ₹15,000', min: 15000.01, max: Infinity },
];

export const LENGTHS: { value: Exclude<LengthKey, ''>; label: string; min: number; max: number }[] = [
  { value: 'short', label: '2–3 days', min: 1, max: 3 },
  { value: 'mid', label: '4–5 days', min: 4, max: 5 },
  { value: 'long', label: '6+ days', min: 6, max: 99 },
];

const SORTS: { value: SortKey; label: string }[] = [
  { value: 'newest', label: 'Recommended' },
  { value: 'price_low', label: 'Lowest price' },
  { value: 'price_high', label: 'Highest price' },
  { value: 'duration', label: 'Longest first' },
];

/** What is inside FilterSheet: the sort order and the filters. */
export default function FilterFields({ filters, onChange, sortBy, onSort, has }: {
  filters: Filters;
  onChange: (f: Filters) => void;
  sortBy: SortKey;
  onSort: (s: SortKey) => void;
  /** Is there any trip at all behind this choice? Choices that would always be empty are left out. */
  has: (f: Partial<Filters>) => boolean;
}) {
  return (
    <>
      <Group title="Sort by">
        {SORTS.map((o) => <Option key={o.value} name="trip-sort" on={sortBy === o.value} onPick={() => onSort(o.value)}>{o.label}</Option>)}
      </Group>
      <Group title="Price">
        <Option name="trip-price" on={!filters.budget} onPick={() => onChange({ ...filters, budget: '' })}>Any price</Option>
        {BUDGETS.filter((b) => filters.budget === b.value || has({ budget: b.value })).map((b) => (
          <Option key={b.value} name="trip-price" on={filters.budget === b.value} onPick={() => onChange({ ...filters, budget: b.value })}>{b.label}</Option>
        ))}
      </Group>
      <Group title="Trip length">
        <Option name="trip-length" on={!filters.length} onPick={() => onChange({ ...filters, length: '' })}>Any length</Option>
        {LENGTHS.filter((l) => filters.length === l.value || has({ length: l.value })).map((l) => (
          <Option key={l.value} name="trip-length" on={filters.length === l.value} onPick={() => onChange({ ...filters, length: l.value })}>{l.label}</Option>
        ))}
      </Group>
      <Option on={filters.openOnly} onPick={() => onChange({ ...filters, openOnly: !filters.openOnly })}>Hide paused trips</Option>
    </>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="mb-3">
      <legend className="mb-0.5 text-sm font-semibold text-[#625a75]">{title}</legend>
      <div className="grid grid-cols-2 gap-x-3">{children}</div>
    </fieldset>
  );
}

/** A radio button when it has a `name`, a checkbox when it stands alone. */
function Option({ name, on, onPick, children }: { name?: string; on: boolean; onPick: () => void; children: ReactNode }) {
  return (
    <label className="flex min-h-[40px] cursor-pointer sm:min-h-[34px] items-center gap-2.5 whitespace-nowrap text-[15px] text-[#1b1036] hover:text-[#6d28d9]">
      <input type={name ? 'radio' : 'checkbox'} name={name} checked={on} onChange={onPick} className="no-min-touch h-[18px] w-[18px] shrink-0 cursor-pointer accent-[#6d28d9]" />
      {children}
    </label>
  );
}
