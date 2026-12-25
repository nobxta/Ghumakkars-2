import { CSSProperties, ReactNode, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { count, dayText, defaults, istDay, money, Prefs, Row } from './data';
import {
  Alert,
  Bones,
  Checkbox,
  cx,
  DateField,
  Dialog,
  Empty,
  Field,
  NumberField,
  Picker,
  Segmented,
} from './ui';
import { columns } from './Table';
import s from './studio.module.css';

/* ── Months ── */

const monthName = (m: string, long = false) =>
  new Date(m + '-01T00:00:00Z').toLocaleDateString('en-IN', {
    timeZone: 'UTC',
    month: long ? 'long' : 'short',
    year: long ? 'numeric' : undefined,
  });
function shiftMonth(m: string, by: number) {
  const d = new Date(m + '-01T00:00:00Z');
  d.setUTCMonth(d.getUTCMonth() + by);
  return d.toISOString().slice(0, 7);
}
/** One entry per month from the first to the last, so months without redemptions show as zero. */
function months(trend: Row[], from: string, to: string) {
  const found = Object.fromEntries((trend || []).map((r) => [r.month.slice(0, 7), r]));
  const out: { month: string; uses: number; discounts: number }[] = [];
  for (let m = from; m <= to && out.length < 240; m = shiftMonth(m, 1))
    out.push({ month: m, uses: Number(found[m]?.uses || 0), discounts: Number(found[m]?.discounts || 0) });
  return out;
}

/* ── Totals above the coupon list ── */

export function Totals({ data, error }: { data?: Row; error?: string }) {
  const month = data?.today?.slice(0, 7);
  const now = data && months(data.trend, month, month)[0];
  const items: [string, ReactNode, ReactNode][] = [
    ['Working now', count(data?.counts.active), 'of ' + count(data?.counts.all) + ' coupons'],
    ['Times used', count(data?.redemptions), now?.uses ? count(now.uses) + ' this month' : 'none this month'],
    [
      'Discount given',
      money(data?.discounts),
      now?.discounts ? money(now.discounts) + ' this month' : 'none this month',
    ],
  ];
  return (
    <dl className={s.totals}>
      {items.map(([title, value, note]) => (
        <div key={title}>
          <dt>{title}</dt>
          <dd>
            {data ? (
              <>
                <b>{value}</b> <small>{note}</small>
              </>
            ) : error ? (
              <small>Not available</small>
            ) : (
              <b className="sk" />
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/* ── Chart: a single series in the brand hue, with a table alternative ── */

function Trend({ data }: { data: ReturnType<typeof months> }) {
  const [measure, set] = useState<'uses' | 'discounts'>('uses'),
    [table, show] = useState(false),
    [at, point] = useState<number | null>(null);
  const fmt = measure === 'uses' ? count : money;
  const max = Math.max(...data.map((d) => d[measure]), 1);
  const every = Math.ceil(data.length / 12);
  const spot = at == null ? null : data[at];
  return (
    <section className={s.card}>
      <header>
        <h2>Use by month</h2>
        <Segmented
          small
          label="Measure"
          value={measure}
          onChange={(v) => set(v as typeof measure)}
          options={[
            { value: 'uses', label: 'Times used' },
            { value: 'discounts', label: 'Discount' },
          ]}
        />
        <button type="button" className={s.link} onClick={() => show(!table)}>
          {table ? 'Show chart' : 'Show table'}
        </button>
      </header>
      {table ? (
        <div className={s.plainTable}>
          <table>
            <thead>
              <tr>
                <th>Month</th>
                <th>Redemptions</th>
                <th>Discount</th>
              </tr>
            </thead>
            <tbody>
              {[...data].reverse().map((d) => (
                <tr key={d.month}>
                  <td>{monthName(d.month, true)}</td>
                  <td>{count(d.uses)}</td>
                  <td>{money(d.discounts)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <div className={s.chart} onMouseLeave={() => point(null)}>
            <div className={s.axis} aria-hidden>
              <span>{fmt(max)}</span>
              <span>0</span>
            </div>
            <div className={s.bars}>
              {data.map((d, i) => (
                <button
                  key={d.month}
                  type="button"
                  aria-label={
                    monthName(d.month, true) + ': ' + count(d.uses) + ' redeemed, ' + money(d.discounts) + ' discount'
                  }
                  onMouseEnter={() => point(i)}
                  onFocus={() => point(i)}
                  onBlur={() => point(null)}
                  onClick={() => point(i)}
                >
                  <i style={{ height: (100 * d[measure]) / max + '%' }} data-zero={!d[measure] || undefined} />
                  <span>{(data.length - 1 - i) % every ? '' : monthName(d.month)}</span>
                </button>
              ))}
              {spot && (
                <div
                  className={s.tip}
                  style={{ '--x': ((at + 0.5) / data.length) * 100 + '%' } as CSSProperties}
                  aria-hidden
                >
                  <b>{monthName(spot.month, true)}</b>
                  <span>{count(spot.uses)} redeemed</span>
                  <span>{money(spot.discounts)} discount</span>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
function Leaders({ rows, open }: { rows: Row[]; open: (code: string) => void }) {
  const max = Math.max(...rows.map((r) => Number(r.uses)), 1);
  return (
    <section className={s.card}>
      <header>
        <h2>Most-used coupons</h2>
      </header>
      {rows.length ? (
        <ol className={s.leaders}>
          {rows.map((r) => (
            <li key={r.code}>
              <button type="button" onClick={() => open(r.code)}>
                <span className={s.mono}>{r.code}</span>
                <span>
                  {count(r.uses)} {Number(r.uses) === 1 ? 'use' : 'uses'} · {money(r.discounts)}
                </span>
                <i>
                  <b style={{ width: (100 * r.uses) / max + '%' }} />
                </i>
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <p className={s.muted}>No redemptions yet.</p>
      )}
    </section>
  );
}

/* ── Analytics ── */

export function Analytics({
  data,
  error,
  loading,
  params,
  patch,
  open,
  retry,
}: {
  data?: Row;
  error?: string;
  loading: boolean;
  params: URLSearchParams;
  patch: (values: Row) => void;
  open: (values: Row) => void;
  retry: () => void;
}) {
  const from = params.get('from') || '',
    to = params.get('to') || '',
    coupon = params.get('coupon') || '';
  const today = data?.today || istDay();
  const ranges = { '30': '30 days', '90': '90 days', '365': '12 months', '': 'All time' };
  const starts = Object.fromEntries(Object.keys(ranges).map((k) => [k, k ? istDay(1 - Number(k)) : '']));
  const [custom, pickDates] = useState(false);
  const range = custom || to ? 'custom' : Object.keys(ranges).find((k) => starts[k] === from) ?? 'custom';
  const trend: Row[] = data?.trend || [];
  const sum = (k: string) => trend.reduce((n, r) => n + Number(r[k] || 0), 0);
  const uses = sum('uses'),
    discounts = sum('discounts');
  const first = trend.length ? trend[trend.length - 1].month.slice(0, 7) : today.slice(0, 7);
  const end = (to && to < today ? to : today).slice(0, 7);
  const last = trend.length && trend[0].month.slice(0, 7) > end ? trend[0].month.slice(0, 7) : end;
  // Keep at least six months in view so one busy month does not read as a trend.
  const start = from ? from.slice(0, 7) : [first, shiftMonth(last, -5)].sort()[0];
  const backwards = !!from && !!to && from > to;
  return (
    <div className={s.analytics}>
      <div className={s.rangeBar}>
        <Segmented
          label="Date range"
          value={range}
          onChange={(k) => {
            pickDates(k === 'custom');
            if (k !== 'custom') patch({ from: starts[k], to: '' });
          }}
          options={[
            ...['30', '90', '365', ''].map((k) => ({ value: k, label: ranges[k] })),
            { value: 'custom', label: 'Custom' },
          ]}
        />
        {range === 'custom' && (
          <div className={s.customRange}>
            <DateField aria-label="From date" value={from} onChange={(v) => patch({ from: v })} />
            <span>to</span>
            <DateField aria-label="To date" value={to} onChange={(v) => patch({ to: v })} />
          </div>
        )}
        <Picker
          single
          kind="coupons"
          placeholder="All coupons"
          aria-label="Coupon"
          ids={coupon ? [coupon] : []}
          onChange={(a) => patch({ coupon: a[0] || '' })}
        />
      </div>
      {backwards ? (
        <Alert>The end date is before the start date.</Alert>
      ) : error ? (
        <Alert>
          <span>{error}</span>
          <button type="button" className={s.link} onClick={retry}>
            Try again
          </button>
        </Alert>
      ) : !data ? (
        <section className={s.card}>
          <Bones />
        </section>
      ) : (
        <div className={s.analyticsBody} data-loading={loading || undefined}>
          <div className={s.figures}>
            {(
              [
                ['Times used', count(uses)],
                ['Discount given', money(discounts)],
                ['Average discount', uses ? money(discounts / uses) : '—'],
                ['Booked value', money(sum('revenue'))],
              ] as const
            ).map(([k, v]) => (
              <div key={k}>
                <span>{k}</span>
                <b>{v}</b>
              </div>
            ))}
          </div>
          {uses ? (
            <Trend key={start + last} data={months(trend, start, last)} />
          ) : (
            <section className={s.card}>
              <Empty
                icon={<BarChart3 size={22} />}
                title="No redemptions in this period"
                action={
                  (from || to || coupon) && (
                    <button
                      type="button"
                      className={s.btn}
                      onClick={() => {
                        pickDates(false);
                        patch({ from: '', to: '', coupon: '' });
                      }}
                    >
                      Show All Time
                    </button>
                  )
                }
              >
                Charts appear once a coupon is used in a confirmed booking.
              </Empty>
            </section>
          )}
          <div className={s.pair}>
            <Leaders rows={data.leaders || []} open={(q) => open({ tab: 'coupons', q })} />
            {!coupon && (
              <section className={s.card}>
                <header>
                  <h2>Rarely used coupons</h2>
                </header>
                {data.quiet?.length ? (
                  <ul className={s.leaders}>
                    {data.quiet.map((r: Row) => (
                      <li key={r.id}>
                        <button type="button" onClick={() => open({ tab: 'coupons', q: r.code })}>
                          <span className={s.mono}>{r.code}</span>
                          <span>
                            {r.used_count ? '1 use' : 'Never used'} · since {dayText(r.created_at.slice(0, 10))}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className={s.muted}>Every active coupon is being used.</p>
                )}
                <small>Active for two weeks or more with at most one use. Not affected by the date range.</small>
              </section>
            )}
          </div>
          <small className={s.muted}>
            Counts confirmed bookings only, by the month the coupon was used (IST). Booked value is the trip price
            after the coupon. It does not show whether the coupon caused the booking.
          </small>
        </div>
      )}
    </div>
  );
}

/* ── Settings: the only place for table layout and new coupon defaults ── */

export function Settings({
  prefs,
  save,
  close,
  notify,
}: {
  prefs: Prefs;
  save: (p: Partial<Prefs>) => void;
  close: () => void;
  notify: (t: string) => void;
}) {
  return (
    <Dialog
      title="Settings"
      subtitle="Saved as you change them, in this browser only"
      close={close}
      footer={
        <>
          <button
            type="button"
            className={s.link}
            onClick={() => {
              save({ ...defaults, views: prefs.views });
              notify('Settings reset');
            }}
          >
            Reset to defaults
          </button>
          <span className={s.grow} />
          <button type="button" className={cx(s.btn, s.primary)} onClick={close}>
            Done
          </button>
        </>
      }
    >
      <div className={s.grid}>
        <h3 className={s.wide}>Coupon table</h3>
        <fieldset className={cx(s.columnList, s.wide)}>
          <legend>Columns to show</legend>
          {columns.coupons
            .filter((c) => c.optional)
            .map((c) => (
              <div key={c.key}>
                <Checkbox
                  name={c.label}
                  checked={!prefs.hidden.includes(c.key)}
                  onChange={() => save({ hidden: toggleColumn(prefs, c.key) })}
                />
                <span aria-hidden>{c.label}</span>
              </div>
            ))}
        </fieldset>
        <div className={cx(s.field, s.wide)}>
          <span className={s.fieldLabel}>Row height</span>
          <Segmented
            label="Row height"
            value={prefs.density}
            onChange={(density) => save({ density })}
            options={[
              { value: 'comfortable', label: 'Comfortable' },
              { value: 'compact', label: 'Compact' },
            ]}
          />
        </div>
        <hr className={s.wide} />
        <h3 className={s.wide}>New coupons start with</h3>
        <div className={cx(s.field, s.wide)}>
          <span className={s.fieldLabel}>Discount type</span>
          <Segmented
            label="Default discount type"
            value={prefs.type}
            onChange={(type) => save({ type })}
            options={[
              { value: 'percentage', label: 'Percentage' },
              { value: 'fixed', label: 'Flat amount' },
            ]}
          />
        </div>
        <Field label="Uses per customer">
          {(p) => (
            <NumberField
              {...p}
              whole
              placeholder="Unlimited"
              value={prefs.perUser}
              onChange={(v) => save({ perUser: v })}
            />
          )}
        </Field>
        <Field label="Expires after">
          {(p) => (
            <NumberField
              {...p}
              whole
              max={3650}
              suffix="days"
              placeholder="No expiry"
              value={prefs.days}
              onChange={(v) => save({ days: v })}
            />
          )}
        </Field>
      </div>
    </Dialog>
  );
}
export const toggleColumn = (prefs: Prefs, key: string) =>
  prefs.hidden.includes(key) ? prefs.hidden.filter((x) => x !== key) : [...prefs.hidden, key];
