import { useState } from 'react';
import { Bookmark, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { dayText, Prefs, Row, statusName, useNames } from './data';
import { cx, DateField, Field, Picker, Popover, Segmented } from './ui';
import s from './studio.module.css';

/** Status tabs above the coupon list. Empty ones stay hidden, except the first two. */
export const presets = [
  { key: 'all', label: 'All', status: '', always: true },
  { key: 'active', label: 'Active', status: 'active', always: true },
  { key: 'expiring', label: 'Expiring Soon', status: 'expiring' },
  { key: 'review', label: 'Needs Review', status: 'review' },
  { key: 'scheduled', label: 'Scheduled', status: 'scheduled' },
  { key: 'inactive', label: 'Paused', status: 'inactive' },
  { key: 'draft', label: 'Drafts', status: 'draft' },
  { key: 'exhausted', label: 'Used Up', status: 'exhausted' },
  { key: 'expired', label: 'Expired', status: 'expired' },
  { key: 'archived', label: 'Archived', status: 'archived' },
];
const statuses = {
  campaigns: ['active', 'scheduled', 'expired', 'inactive', 'exhausted', 'archived'],
  redemptions: ['reserved', 'redeemed', 'released', 'reversed', 'review'],
};
const usage = {
  unused: 'Never used',
  used: 'Used at least once',
  limited: 'Has a usage limit',
  unlimited: 'No usage limit',
};
/** Filter keys each list supports, in the order chips are shown. Coupon status has its own tabs. */
const keys = {
  coupons: [
    'type',
    'campaign',
    'visibility',
    'usage',
    'from',
    'to',
    'expires_from',
    'expires_to',
  ],
  campaigns: ['status', 'from', 'to'],
  redemptions: ['status', 'type', 'coupon', 'campaign', 'from', 'to'],
  analytics: ['coupon', 'from', 'to'],
};
export const active = (params: URLSearchParams, tab: string): string[] =>
  (keys[tab] || []).filter((k: string) => params.get(k));

export function FilterButton({
  params,
  tab,
  apply,
}: {
  params: URLSearchParams;
  tab: string;
  apply: (values: Row) => void;
}) {
  const on = active(params, tab).length;
  return (
    <Popover
      title="Filters"
      align="end"
      width={400}
      trigger={(p) => (
        <button {...p} type="button" className={s.btn} data-on={!!on || undefined}>
          <SlidersHorizontal size={15} />
          Filters
          {!!on && <em>{on}</em>}
        </button>
      )}
    >
      {(close) => (
        <Panel
          {...{ params, tab }}
          apply={(v) => {
            close();
            apply(v);
          }}
        />
      )}
    </Popover>
  );
}
function Panel({
  params,
  tab,
  apply,
}: {
  params: URLSearchParams;
  tab: string;
  apply: (values: Row) => void;
}) {
  const [f, set] = useState<Row>(() => Object.fromEntries(keys[tab].map((k) => [k, params.get(k) || ''])));
  const change = (k: string, v: string) => set((x) => ({ ...x, [k]: v }));
  const coupons = tab === 'coupons';
  const bad = (a: string, b: string) => (f[a] && f[b] && f[a] > f[b] ? 'Ends before it starts' : '');
  const range = (title: string, a: string, b: string) => (
    <fieldset className={s.range}>
      <legend>{title}</legend>
      <DateField aria-label={title + ' from'} value={f[a]} onChange={(v) => change(a, v)} />
      <span>to</span>
      <DateField aria-label={title + ' to'} value={f[b]} onChange={(v) => change(b, v)} />
      {bad(a, b) && (
        <small role="alert" className={s.error}>
          {bad(a, b)}
        </small>
      )}
    </fieldset>
  );
  return (
    <form
      className={s.filters}
      onSubmit={(e) => {
        e.preventDefault();
        if (!bad('from', 'to') && !bad('expires_from', 'expires_to')) apply(f);
      }}
    >
      <header>
        <strong>Filters</strong>
        <button
          type="button"
          className={s.link}
          onClick={() => set(Object.fromEntries(keys[tab].map((k) => [k, ''])))}
        >
          Clear all
        </button>
      </header>
      <div className={s.filterBody}>
        {!coupons && (
          <Field label="Status">
            {(p) => (
              <select
                {...p}
                data-autofocus
                className={s.input}
                value={f.status}
                onChange={(e) => change('status', e.target.value)}
              >
                <option value="">Any status</option>
                {statuses[tab].map((x) => (
                  <option key={x} value={x}>
                    {statusName(x)}
                  </option>
                ))}
              </select>
            )}
          </Field>
        )}
        {tab !== 'campaigns' && (
          <div className={s.field}>
            <span className={s.fieldLabel}>Discount type</span>
            <Segmented
              label="Discount type"
              value={f.type}
              onChange={(v) => change('type', v)}
              options={[
                { value: '', label: 'Any' },
                { value: 'percentage', label: 'Percentage' },
                { value: 'fixed', label: 'Flat' },
              ]}
            />
          </div>
        )}
        {coupons && (
          <>
            <div className={s.field}>
              <span className={s.fieldLabel}>Visibility</span>
              <Segmented
                label="Visibility"
                value={f.visibility}
                onChange={(v) => change('visibility', v)}
                options={[
                  { value: '', label: 'Any' },
                  { value: 'public', label: 'Public' },
                  { value: 'private', label: 'Private' },
                ]}
              />
            </div>
            <Field label="Usage">
              {(p) => (
                <select
                  {...p}
                  className={s.input}
                  value={f.usage}
                  onChange={(e) => change('usage', e.target.value)}
                >
                  <option value="">Any usage</option>
                  {Object.entries(usage).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </>
        )}
        {['coupon', 'campaign']
          .filter((k) => k in f)
          .map((k) => (
            <Field key={k} label={k === 'coupon' ? 'Coupon' : 'Campaign'}>
              {(p) => (
                <Picker
                  {...p}
                  single
                  kind={k + 's'}
                  placeholder={'Any ' + k}
                  ids={f[k] ? [f[k]] : []}
                  onChange={(a) => change(k, a[0] || '')}
                />
              )}
            </Field>
          ))}
        {range(tab === 'redemptions' ? 'Date used' : 'Date created', 'from', 'to')}
        {coupons && range('Expiry date', 'expires_from', 'expires_to')}
      </div>
      <footer className={s.popFoot}>
        <button type="submit" className={cx(s.btn, s.primary)}>
          Apply filters
        </button>
      </footer>
    </form>
  );
}

export function FilterChips({
  params,
  tab,
  patch,
  clear,
}: {
  params: URLSearchParams;
  tab: string;
  patch: (values: Row) => void;
  clear: () => void;
}) {
  const coupon = useNames('coupons', [params.get('coupon')].filter(Boolean)).names;
  const campaign = useNames('campaigns', [params.get('campaign')].filter(Boolean)).names;
  const on = active(params, tab);
  if (!on.length) return null;
  const text = (k: string) => {
    const v = params.get(k);
    if (k === 'status') return 'Status: ' + statusName(v);
    if (k === 'type') return 'Type: ' + (v === 'fixed' ? 'Flat' : 'Percentage');
    if (k === 'visibility') return v === 'private' ? 'Private' : 'Public';
    if (k === 'usage') return usage[v] || v;
    if (k === 'coupon') return 'Coupon: ' + (coupon[v] || '…');
    if (k === 'campaign') return 'Campaign: ' + (campaign[v] || '…');
    const about = k.startsWith('expires') ? 'Expires' : tab === 'redemptions' ? 'Used' : 'Created';
    return about + (k.endsWith('from') ? ' from ' : ' until ') + dayText(v);
  };
  return (
    <div className={s.chips} aria-label="Active filters" role="group">
      {on.map((k) => (
        <button
          key={k}
          type="button"
          className={s.chip}
          aria-label={'Remove filter ' + text(k)}
          onClick={() => patch({ [k]: '' })}
        >
          <span>{text(k)}</span>
          <X size={13} />
        </button>
      ))}
      <button type="button" className={s.link} onClick={clear}>
        Clear all
      </button>
    </div>
  );
}

/** Saves the current search, status, filters and sorting under a name. */
export function SavedViews({
  prefs,
  save,
  query,
  open,
  notify,
}: {
  prefs: Prefs;
  save: (p: Partial<Prefs>) => void;
  query: string;
  open: (query: string) => void;
  notify: (t: string) => void;
}) {
  const [name, set] = useState('');
  const title = name.trim();
  return (
    <Popover
      title="Saved filters"
      align="end"
      width={300}
      trigger={(p) => (
        <button {...p} type="button" className={s.btn} aria-label="Saved filters">
          <Bookmark size={15} />
          <span className={s.wideOnly}>Saved</span>
          {!!prefs.views.length && <em>{prefs.views.length}</em>}
        </button>
      )}
    >
      {(close) => (
        <form
          className={s.filters}
          onSubmit={(e) => {
            e.preventDefault();
            if (!title) return;
            save({ views: [...prefs.views.filter((v) => v.name !== title), { name: title, query }] });
            notify('Filters saved');
            set('');
            close();
          }}
        >
          <header>
            <strong>Saved filters</strong>
          </header>
          <div className={s.viewList}>
            {!prefs.views.length && <p>Save the current filters to reuse them. Kept in this browser.</p>}
            {prefs.views.map((v) => (
              <div key={v.name}>
                <button
                  type="button"
                  aria-current={v.query === query || undefined}
                  onClick={() => {
                    close();
                    open(v.query);
                  }}
                >
                  {v.name}
                </button>
                <button
                  type="button"
                  className={s.icon}
                  aria-label={'Delete ' + v.name}
                  onClick={() => {
                    save({ views: prefs.views.filter((x) => x.name !== v.name) });
                    notify('Saved filters deleted');
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
          <footer className={s.popFoot}>
            <input
              data-autofocus
              className={s.input}
              aria-label="Name for the current filters"
              placeholder="Name, e.g. Summer coupons"
              maxLength={40}
              value={name}
              onChange={(e) => set(e.target.value)}
            />
            <button type="submit" className={cx(s.btn, s.primary)} disabled={!title}>
              Save
            </button>
          </footer>
        </form>
      )}
    </Popover>
  );
}
