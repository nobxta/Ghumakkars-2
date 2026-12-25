import { ReactNode } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Copy,
  MoreHorizontal,
  Pause,
  Pencil,
  Play,
} from 'lucide-react';
import {
  audience,
  count,
  dayText,
  istDay,
  money,
  offer,
  Prefs,
  Row,
  stamp,
  statusOf,
  validity,
} from './data';
import { Checkbox, CopyCode, cx, Meter, MenuItem, Pill, Popover } from './ui';
import s from './studio.module.css';

export type Act = (op: string, r: Row) => void;
type Column = {
  key: string;
  label: string;
  sort?: string;
  right?: boolean;
  optional?: boolean;
  cell: (r: Row, tools: { act: Act; notify: (t: string, bad?: boolean) => void }) => ReactNode;
};

function Validity({ r }: { r: Row }) {
  const live = statusOf(r) === 'active' && r.expiry_date && r.expiry_date <= istDay(14);
  const left = live && Math.round((Date.parse(r.expiry_date) - Date.parse(istDay())) / 86400000);
  return (
    <>
      {validity(r)}
      {live && (
        <small className={s.warn}>
          {left <= 0 ? 'Ends today' : left === 1 ? 'Ends tomorrow' : 'Ends in ' + left + ' days'}
        </small>
      )}
    </>
  );
}

export const columns: Record<string, Column[]> = {
  coupons: [
    {
      key: 'code',
      label: 'Coupon',
      sort: 'code',
      cell: (r, { act, notify }) => {
        const about = [r.name || r.description, r.user_ids && 'Private'].filter(Boolean).join(' · ');
        return (
          <div className={s.title}>
            <span className={s.code}>
              <button type="button" onClick={() => act('details', r)}>
                {r.code}
              </button>
              <CopyCode code={r.code} notify={notify} />
            </span>
            {about && (
              <small className={s.clip} title={about}>
                {about}
              </small>
            )}
          </div>
        );
      },
    },
    {
      key: 'discount',
      label: 'Discount',
      sort: 'discount_value',
      optional: true,
      cell: (r) => (
        <>
          <b>{offer(r)}</b>
          {r.discount_type === 'percentage' && Number(r.max_discount) > 0 && (
            <small>up to {money(r.max_discount)}</small>
          )}
        </>
      ),
    },
    {
      key: 'audience',
      label: 'Who can use it',
      optional: true,
      cell: (r) => <span className={s.clip}>{audience(r)}</span>,
    },
    {
      key: 'campaign',
      label: 'Campaign',
      optional: true,
      cell: (r) => r.campaign || <span className={s.muted}>None</span>,
    },
    {
      key: 'usage',
      label: 'Used',
      sort: 'used_count',
      optional: true,
      cell: (r) => (
        <Meter value={r.used_count} limit={r.usage_limit} unit={r.used_count === 1 ? 'use' : 'uses'} />
      ),
    },
    {
      key: 'budget',
      label: 'Discount given',
      sort: 'total_discount_given',
      optional: true,
      cell: (r) => <Meter cash value={r.total_discount_given} limit={r.max_total_discount} />,
    },
    {
      key: 'validity',
      label: 'Valid',
      sort: 'expiry_date',
      optional: true,
      cell: (r) => <Validity r={r} />,
    },
    { key: 'created', label: 'Created', sort: 'created_at', optional: true, cell: (r) => dayText(r.day) },
    { key: 'status', label: 'Status', sort: 'status', cell: (r) => <Pill r={r} /> },
  ],
  campaigns: [
    {
      key: 'name',
      label: 'Campaign',
      sort: 'name',
      cell: (r, { act }) => (
        <span className={s.code}>
          <button type="button" data-plain="" onClick={() => act('details', r)}>
            {r.name}
          </button>
        </span>
      ),
    },
    { key: 'coupons', label: 'Coupons', cell: (r) => count(r.coupons) },
    {
      key: 'spent',
      label: 'Budget used',
      sort: 'spent',
      cell: (r) => <Meter cash value={r.spent} limit={r.budget} />,
    },
    {
      key: 'redemptions',
      label: 'Redemptions',
      sort: 'redemptions',
      right: true,
      cell: (r) => count(r.redemptions),
    },
    { key: 'revenue', label: 'Booked value', sort: 'revenue', right: true, cell: (r) => money(r.revenue) },
    { key: 'validity', label: 'Validity', sort: 'expiry_date', cell: (r) => validity(r) },
    { key: 'status', label: 'Status', cell: (r) => <Pill r={r} /> },
  ],
  redemptions: [
    { key: 'code', label: 'Coupon', sort: 'code', cell: (r) => <b className={s.mono}>{r.code}</b> },
    {
      key: 'customer',
      label: 'Customer',
      cell: (r) =>
        r.user_id ? (
          <a href={'/admin/users/' + r.user_id}>{r.customer || 'Unnamed customer'}</a>
        ) : (
          <span className={s.muted}>Deleted customer</span>
        ),
    },
    {
      key: 'trip',
      label: 'Trip',
      cell: (r) => (
        <>
          <span className={s.clip}>{r.trip || <span className={s.muted}>No trip</span>}</span>
          {r.departure && <small>{dayText(r.departure)}</small>}
        </>
      ),
    },
    {
      key: 'booking',
      label: 'Booking',
      cell: (r) =>
        r.booking_id ? (
          <a title={r.booking_id} href={'/admin/bookings/' + r.booking_id}>
            {r.booking_id.slice(0, 8)}
          </a>
        ) : (
          <span className={s.muted}>Deleted</span>
        ),
    },
    {
      key: 'discount',
      label: 'Discount',
      sort: 'discount_amount',
      right: true,
      cell: (r) => money(r.discount_amount),
    },
    { key: 'used', label: 'Used (IST)', sort: 'used_at', cell: (r) => stamp(r.used_at) },
    {
      key: 'status',
      label: 'Status',
      cell: (r) => (
        <>
          <Pill r={r} />
          {r.payment_status && <small>Payment {r.payment_status}</small>}
        </>
      ),
    },
  ],
};

export function RowMenu({ r, tab, act }: { r: Row; tab: string; act: Act }) {
  const name = r.code || r.name,
    open = statusOf(r) !== 'archived';
  // Opening the row shows its details, so the menu only holds changes.
  if (!open && tab !== 'coupons') return null;
  return (
    <Popover
      menu
      align="end"
      title={'Actions for ' + name}
      trigger={(p) => (
        <button {...p} type="button" className={s.icon} aria-label={'Actions for ' + name}>
          <MoreHorizontal size={18} />
        </button>
      )}
    >
      {(close) => {
        const pick = (op: string) => () => {
          close();
          act(op, r);
        };
        return (
          <>
            {open && (
              <MenuItem icon={<Pencil size={16} />} onSelect={pick('edit')}>
                Edit
              </MenuItem>
            )}
            {tab === 'coupons' && (
              <MenuItem icon={<Copy size={16} />} onSelect={pick('duplicate')}>
                Duplicate
              </MenuItem>
            )}
            {open && !r.draft && !r.review_required && (
              <MenuItem
                icon={r.is_active ? <Pause size={16} /> : <Play size={16} />}
                onSelect={pick(r.is_active ? 'pause' : 'activate')}
              >
                {r.is_active ? 'Pause' : 'Resume'}
              </MenuItem>
            )}
            {open && (
              <>
                <hr />
                <MenuItem danger icon={<Archive size={16} />} onSelect={pick('archive')}>
                  Archive
                </MenuItem>
              </>
            )}
          </>
        );
      }}
    </Popover>
  );
}

export function Table({
  tab,
  rows,
  prefs,
  loading,
  selected,
  select,
  act,
  notify,
  highlight,
  sort,
  dir,
  onSort,
}: {
  tab: string;
  rows: Row[];
  prefs: Prefs;
  loading: boolean;
  selected: string[];
  select: (ids: string[]) => void;
  act: Act;
  notify: (t: string, bad?: boolean) => void;
  highlight: string;
  sort: string;
  dir: string;
  onSort: (key: string) => void;
}) {
  const shown = columns[tab].filter((c) => tab !== 'coupons' || !prefs.hidden.includes(c.key));
  const pickable = tab !== 'redemptions';
  const all = rows.every((r) => selected.includes(r.id));
  return (
    <div className={s.table} data-density={prefs.density} aria-busy={loading} data-loading={loading || undefined}>
      <table>
        <caption className={s.srOnly}>{tab}</caption>
        <thead>
          <tr>
            {pickable && (
              <th className={s.tight}>
                <Checkbox
                  name="Select all on this page"
                  checked={all}
                  some={!!selected.length}
                  onChange={() => select(all ? [] : rows.map((r) => r.id))}
                />
              </th>
            )}
            {shown.map((c) => {
              const on = sort === c.sort;
              return (
                <th
                  key={c.key}
                  data-right={c.right}
                  aria-sort={c.sort && on ? (dir === 'asc' ? 'ascending' : 'descending') : undefined}
                >
                  {c.sort ? (
                    <button type="button" data-on={on || undefined} onClick={() => onSort(c.sort)}>
                      {c.label}
                      {!on ? (
                        <ChevronsUpDown size={13} />
                      ) : dir === 'asc' ? (
                        <ArrowUp size={13} />
                      ) : (
                        <ArrowDown size={13} />
                      )}
                    </button>
                  ) : (
                    c.label
                  )}
                </th>
              );
            })}
            {pickable && (
              <th className={s.tight}>
                <span className={s.srOnly}>Actions</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const on = selected.includes(r.id);
            return (
              <tr
                key={r.id}
                data-selected={on || undefined}
                data-click={pickable || undefined}
                className={highlight === r.id ? s.flash : undefined}
                onClick={(e) => {
                  // Selecting text or using a control inside the row is not a click on the row.
                  if (!pickable || (e.target as Element).closest('button,a,label,input')) return;
                  if (!String(getSelection())) act('details', r);
                }}
              >
                {pickable && (
                  <td className={s.tight} data-slot="check">
                    <Checkbox
                      name={'Select ' + (r.code || r.name)}
                      checked={on}
                      onChange={() => select(on ? selected.filter((x) => x !== r.id) : [...selected, r.id])}
                    />
                  </td>
                )}
                {shown.map((c, i) => (
                  <td
                    key={c.key}
                    data-label={c.label}
                    data-slot={i === 0 ? 'title' : c.key === 'status' ? 'status' : undefined}
                    data-right={c.right}
                  >
                    <div>{c.cell(r, { act, notify })}</div>
                  </td>
                ))}
                {pickable && (
                  <td className={s.tight} data-slot="menu">
                    <RowMenu {...{ r, tab, act }} />
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function Pagination({
  page,
  size,
  total,
  loading,
  go,
  resize,
}: {
  page: number;
  size: number;
  total: number;
  loading: boolean;
  go: (page: number) => void;
  resize: (size: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / size));
  const near = Array.from(new Set([1, page - 1, page, page + 1, pages]))
    .filter((p) => p >= 1 && p <= pages)
    .sort((a, b) => a - b);
  return (
    <footer className={s.pager}>
      <span aria-live="polite">
        {total ? count((page - 1) * size + 1) + '–' + count(Math.min(total, page * size)) : 0} of {count(total)}
      </span>
      <label>
        <span>Rows</span>
        <select value={size} onChange={(e) => resize(Number(e.target.value))}>
          {[10, 20, 50, 100].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <nav aria-label="Pagination">
        <button
          type="button"
          aria-label="Previous page"
          disabled={page <= 1 || loading}
          onClick={() => go(page - 1)}
        >
          <ChevronLeft size={16} />
        </button>
        {near.map((p, i) => (
          <span key={p}>
            {i > 0 && p - near[i - 1] > 1 && <i>…</i>}
            <button type="button" aria-current={p === page ? 'page' : undefined} onClick={() => go(p)}>
              {p}
            </button>
          </span>
        ))}
        <button
          type="button"
          aria-label="Next page"
          disabled={page >= pages || loading}
          onClick={() => go(page + 1)}
        >
          <ChevronRight size={16} />
        </button>
      </nav>
    </footer>
  );
}
