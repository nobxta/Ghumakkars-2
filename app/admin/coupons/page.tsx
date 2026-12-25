'use client';
import { useEffect, useRef, useState } from 'react';
import {
  Archive,
  Download,
  Loader2,
  Megaphone,
  Pause,
  Play,
  Plus,
  Search,
  SearchX,
  Settings as Gear,
  X,
} from 'lucide-react';
import { useAdminLive } from '@/components/admin/live/AdminLiveProvider';
import { api, count, defaults, download, Row, useData, usePrefs } from './data';
import { Alert, Bones, Confirm, cx, Empty, Toast } from './ui';
import { Pagination, Table } from './Table';
import { active, FilterButton, FilterChips, presets, SavedViews } from './Filters';
import Editor, { CampaignForm } from './Editor';
import { CampaignDetails, CouponDetails } from './Details';
import { Analytics, Settings, Totals } from './Reports';
import s from './studio.module.css';

const tabs = {
  coupons: 'Coupons',
  campaigns: 'Campaigns',
  redemptions: 'Redemptions',
  analytics: 'Performance',
};
const lists = ['coupons', 'campaigns', 'redemptions'];
const sorted = { coupons: 'created_at', campaigns: 'created_at', redemptions: 'used_at' };
const searchHint = {
  coupons: 'Search by code, name or campaign',
  campaigns: 'Search campaigns',
  redemptions: 'Search by code, customer, trip or booking',
};

export default function AdminCouponsPage() {
  const { setOverlay: setShellOverlay } = useAdminLive();
  const { prefs: stored, save } = usePrefs();
  const prefs = stored || defaults;
  const [query, setQuery] = useState<string | null>(null),
    [search, setSearch] = useState(''),
    [version, refresh] = useState(0),
    [overlay, setOverlay] = useState<Row>({}),
    [selected, select] = useState<string[]>([]),
    [toast, setToast] = useState<{ text: string; bad: boolean; seq: number } | null>(null),
    [highlight, flash] = useState(''),
    [busy, wait] = useState(false),
    [exporting, setExporting] = useState(false),
    [failure, fail] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>(),
    pending = useRef<ReturnType<typeof setTimeout>>(),
    searchBox = useRef<HTMLInputElement>(null);
  const params = new URLSearchParams(query || ''),
    tab = Object.hasOwn(tabs, params.get('tab') || '') ? params.get('tab') : 'coupons',
    page = Math.max(1, Math.floor(Number(params.get('page'))) || 1);
  const currentQuery = useRef(query);
  currentQuery.current = query;
  const { mode, row } = overlay,
    list = lists.includes(tab),
    analytics = tab === 'analytics';
  const ready = query !== null && !!stored;

  const listQuery = new URLSearchParams(params);
  listQuery.set('tab', tab);
  listQuery.set('size', String(prefs.size));
  const { data, loading, error } = useData(ready && (list || analytics) ? listQuery.toString() : null, version);
  const summary = useData(ready && tab === 'coupons' ? 'summary=1' : null, version);
  const rows: Row[] | undefined = data?.[tab];
  const total = data?.total || 0;

  function notify(text: string, bad = false) {
    clearTimeout(timer.current);
    setToast((t) => ({ text, bad, seq: (t?.seq || 0) + 1 }));
    timer.current = setTimeout(() => setToast(null), bad ? 6000 : 3200);
  }

  /* ── Navigation: list state lives in the URL, one history entry covers any open overlay ── */

  function navigate(values: Row, replace = false) {
    clearTimeout(pending.current);
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(values)) if (v && k !== 'new' && k !== 'detail') p.set(k, String(v));
    const url = location.pathname + (p.toString() ? '?' + p : '');
    history[replace ? 'replaceState' : 'pushState']({}, '', url);
    setQuery(p.toString());
    setSearch(p.get('q') || '');
    select([]);
    setOverlay({});
  }
  const patch = (values: Row, replace = false) =>
    navigate({ ...Object.fromEntries(params), page: '', ...values }, replace);
  /** Leaves an overlay for another list, reusing the overlay's history entry. */
  const leave = (values: Row) => navigate(values, !!history.state?.couponOverlay);
  function open(mode: string, row?: Row) {
    clearTimeout(pending.current);
    fail('');
    if (!history.state?.couponOverlay) history.pushState({ couponOverlay: true }, '', location.href);
    setOverlay({ mode, row });
  }
  function close() {
    setOverlay({});
    fail('');
    if (history.state?.couponOverlay) history.back();
  }
  useEffect(() => {
    function sync() {
      const p = new URLSearchParams(location.search);
      const clean = () => history.replaceState({}, '', location.pathname + (p.toString() ? '?' + p : ''));
      if (p.has('new')) {
        p.delete('new');
        clean();
        open('edit');
      } else if (p.has('detail')) {
        const id = p.get('detail');
        p.delete('detail');
        clean();
        api('ids=' + encodeURIComponent(id))
          .then((d) => (d.coupons[0] ? open('details', d.coupons[0]) : notify('Coupon not found', true)))
          .catch((e) => notify(e.message, true));
      }
      setQuery(p.toString());
      setSearch(p.get('q') || '');
    }
    function back() {
      clearTimeout(pending.current);
      const dialogs = document.querySelectorAll('dialog[open][data-studio]');
      if (dialogs.length && !history.state?.couponOverlay) {
        // Let the top dialog decide, so Back also gets the unsaved changes prompt.
        history.pushState({ couponOverlay: true }, '', location.href);
        dialogs[dialogs.length - 1].dispatchEvent(new Event('cancel', { bubbles: true, cancelable: true }));
        return;
      }
      if (!history.state?.couponOverlay) {
        setOverlay({});
        if (location.search.slice(1) !== currentQuery.current) select([]);
        sync();
      }
    }
    sync();
    window.addEventListener('popstate', back);
    return () => {
      window.removeEventListener('popstate', back);
      clearTimeout(pending.current);
      clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The admin shell's own shortcuts pause while a studio dialog is open.
  useEffect(() => {
    setShellOverlay('coupons', !!mode);
    return () => setShellOverlay('coupons', false);
  }, [mode, setShellOverlay]);
  // "/" jumps to the search box.
  useEffect(() => {
    function key(e: KeyboardEvent) {
      const t = e.target as HTMLElement;
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || mode) return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable) return;
      if (!searchBox.current) return;
      e.preventDefault();
      searchBox.current.focus();
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [mode]);

  function saved(id: string, text: string) {
    close();
    refresh((v) => v + 1);
    select([]);
    flash(id);
    setTimeout(() => flash(''), 2200);
    notify(text);
  }
  async function perform(op: string, ids: string[], target?: Row) {
    wait(true);
    fail('');
    try {
      const d = await api('', { action: op, ids, tab: tab === 'campaigns' ? 'campaigns' : 'coupons' });
      const done = { activate: 'resumed', pause: 'paused', archive: 'archived' }[op];
      const skipped = ids.length - d.changed;
      saved(
        ids.length === 1 ? ids[0] : '',
        !d.changed
          ? 'Nothing changed. Archived, draft and review items are skipped.'
          : (ids.length === 1 ? (target?.code || target?.name || '1 ' + tab.slice(0, -1)) + ' ' : count(d.changed) + ' ') +
              done +
              (skipped ? ', ' + skipped + ' skipped (archived, draft or in review)' : ''),
      );
    } catch (e: any) {
      if (mode) fail(e.message);
      notify(e.message, true);
    } finally {
      wait(false);
    }
  }
  async function act(op: string, r?: Row) {
    if (op === 'history') leave({ tab: 'redemptions', coupon: r.id });
    else if (op === 'coupons') leave({ tab: 'coupons', campaign: r.id });
    else if (op === 'campaign') leave({ tab: 'campaigns', q: r.campaign });
    else if (op === 'activate') perform(op, r ? [r.id] : selected, r);
    else open(op, r);
  }
  async function exportCsv(ids: string[] = []) {
    setExporting(true);
    try {
      const n = await download(params, tab, ids);
      notify(count(n) + ' ' + (n === 1 ? tab.slice(0, -1) : tab) + ' exported');
    } catch (e: any) {
      notify(e.message, true);
    } finally {
      setExporting(false);
    }
  }
  function find(q: string) {
    setSearch(q);
    clearTimeout(pending.current);
    pending.current = setTimeout(() => patch({ q }, true), 300);
  }
  const sort = params.get('sort') || sorted[tab],
    dir = params.get('dir') === 'asc' ? 'asc' : 'desc';
  const filtered = active(params, tab).length > 0 || !!params.get('q') || !!params.get('status');
  const status = params.get('status') || '';
  const viewQuery = new URLSearchParams(params);
  viewQuery.delete('page');
  const isCampaign = tab === 'campaigns';
  const retry = () => refresh((v) => v + 1);

  return (
    <div className={s.root}>
      <header className={s.head}>
        <div>
          <h1>Coupon Studio</h1>
          <p>Manage discounts, campaigns and coupon performance.</p>
        </div>
        <div className={s.headActions}>
          <button
            type="button"
            className={cx(s.btn, s.square)}
            aria-label="Settings"
            title="Settings"
            onClick={() => open('settings')}
          >
            <Gear size={17} />
          </button>
          <button
            type="button"
            className={cx(s.btn, s.primary)}
            onClick={() => open(isCampaign ? 'campaign' : 'edit')}
          >
            <Plus size={16} />
            {isCampaign ? 'Create Campaign' : 'Create Coupon'}
          </button>
        </div>
      </header>

      <nav className={s.nav} aria-label="Coupon Studio">
        {Object.entries(tabs).map(([k, title]) => (
          <button
            key={k}
            type="button"
            aria-current={tab === k ? 'page' : undefined}
            onClick={(e) => {
              navigate({ tab: k === 'coupons' ? '' : k });
              e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            }}
          >
            {title}
          </button>
        ))}
      </nav>

      {tab === 'coupons' && <Totals data={summary.data} error={summary.error} />}
      {analytics && (
        <Analytics {...{ data, error, loading, params, retry }} patch={(v) => patch(v)} open={(v) => navigate(v)} />
      )}

      {list && (
        <section className={s.panel} aria-label={tabs[tab]}>
          {tab === 'coupons' && (
            <div className={s.views} role="group" aria-label="Status">
              {presets
                .filter((p) => p.always || p.status === status || summary.data?.counts[p.key])
                .map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    data-status={p.status}
                    aria-pressed={status === p.status}
                    onClick={() => patch({ status: p.status })}
                  >
                    {p.label}
                    {summary.data && <em>{count(summary.data.counts[p.key])}</em>}
                  </button>
                ))}
            </div>
          )}
          <div className={s.toolbar}>
            <div className={s.search}>
              <Search size={16} />
              <input
                ref={searchBox}
                type="search"
                aria-label={searchHint[tab]}
                placeholder={searchHint[tab]}
                value={search}
                onChange={(e) => find(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && search) {
                    e.preventDefault();
                    find('');
                  }
                }}
              />
              {search && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    find('');
                    searchBox.current?.focus();
                  }}
                >
                  <X size={14} />
                </button>
              )}
            </div>
            <div className={s.tools}>
              <FilterButton key={query} {...{ params, tab }} apply={(v) => patch(v)} />
              {/* Saved filters appear once there is something to save or open. */}
              {tab === 'coupons' && (!!prefs.views.length || filtered) && (
                <SavedViews
                  {...{ prefs, save, notify }}
                  query={viewQuery.toString()}
                  open={(q) => navigate({ ...Object.fromEntries(new URLSearchParams(q)), tab: 'coupons' })}
                />
              )}
              <button type="button" className={s.btn} disabled={exporting} onClick={() => exportCsv()}>
                {exporting ? <Loader2 size={15} className={s.spin} /> : <Download size={15} />}
                Export
              </button>
            </div>
          </div>
          <FilterChips
            {...{ params, tab }}
            patch={(v) => patch(v)}
            clear={() =>
              navigate({
                tab,
                q: params.get('q'),
                status: tab === 'coupons' && status,
                sort: params.get('sort'),
                dir: params.get('dir'),
              })
            }
          />
          {tab === 'coupons' && status === 'review' && (
            <p className={s.listNote}>
              Their past use does not match your bookings, so customers cannot use them. Duplicate one to offer it
              again, then archive the old one.
            </p>
          )}
          {!!selected.length && (
            <div className={s.bulk} role="region" aria-label="Bulk actions">
              <b>{selected.length} selected</b>
              <button type="button" className={s.btn} disabled={busy} onClick={() => act('activate')}>
                <Play size={15} /> Resume
              </button>
              <button type="button" className={s.btn} disabled={busy} onClick={() => act('pause')}>
                <Pause size={15} /> Pause
              </button>
              <button type="button" className={s.btn} disabled={busy} onClick={() => act('archive')}>
                <Archive size={15} /> Archive
              </button>
              <button type="button" className={s.btn} disabled={exporting} onClick={() => exportCsv(selected)}>
                <Download size={15} /> Export selected
              </button>
              <button type="button" className={s.link} onClick={() => select([])}>
                Clear
              </button>
            </div>
          )}
          {error ? (
            <div className={s.pad}>
              <Alert>
                <span>{error}</span>
                <button type="button" className={s.link} onClick={retry}>
                  Try again
                </button>
              </Alert>
            </div>
          ) : !rows ? (
            <Bones rows={8} />
          ) : rows.length ? (
            <Table
              {...{ tab, rows, prefs, loading, selected, select, act, notify, highlight, sort, dir }}
              onSort={(k) =>
                patch({ sort: k, dir: sort === k ? (dir === 'asc' ? 'desc' : 'asc') : /code|name|status|type|expiry/.test(k) ? 'asc' : 'desc' })
              }
            />
          ) : loading ? (
            <Bones rows={8} />
          ) : filtered || page > 1 ? (
            <Empty
              icon={<SearchX size={22} />}
              title={'No ' + tab + ' found'}
              action={
                <button type="button" className={s.btn} onClick={() => navigate({ tab })}>
                  Clear Search and Filters
                </button>
              }
            >
              Try a different search or remove a filter.
            </Empty>
          ) : (
            <Empty
              icon={isCampaign ? <Megaphone size={22} /> : <Plus size={22} />}
              title={tab === 'redemptions' ? 'No redemptions yet' : 'No ' + tab + ' yet'}
            >
              {tab === 'redemptions'
                ? 'Coupons used in bookings will appear here.'
                : isCampaign
                  ? 'Group coupons under one budget and date range.'
                  : 'Create a coupon to offer a discount.'}
            </Empty>
          )}
          {!!rows?.length && (
            <Pagination
              {...{ page, total, loading }}
              size={prefs.size}
              go={(p) => patch({ page: p > 1 ? p : '' })}
              resize={(size) => {
                save({ size });
                patch({ page: '' }, true);
              }}
            />
          )}
        </section>
      )}

      {(mode === 'campaign' || (mode === 'edit' && row && isCampaign)) && (
        <CampaignForm
          row={row || {}}
          close={close}
          saved={(id) => saved(id, row ? 'Campaign updated' : 'Campaign created')}
        />
      )}
      {['edit', 'duplicate'].includes(mode) && !(row && isCampaign) && (
        <Editor
          key={mode + (row?.id || '')}
          {...{ row, prefs, close, saved, notify }}
          duplicate={mode === 'duplicate'}
          changed={retry}
        />
      )}
      {mode === 'details' &&
        (isCampaign ? (
          <CampaignDetails {...{ busy, act, close }} row={rows?.find((r) => r.id === row.id) || row} />
        ) : (
          <CouponDetails {...{ version, busy, act, close, notify }} row={rows?.find((r) => r.id === row.id) || row} />
        ))}
      {['pause', 'archive'].includes(mode) && (
        <Confirm
          title={
            (mode === 'pause' ? 'Pause ' : 'Archive ') +
            (row?.code || row?.name || selected.length + ' ' + (selected.length === 1 ? tab.slice(0, -1) : tab)) +
            '?'
          }
          action={mode === 'pause' ? 'Pause' : 'Archive'}
          danger={mode === 'archive'}
          {...{ busy, close }}
          error={failure}
          confirm={() => perform(mode, row ? [row.id] : selected, row)}
        >
          <p>
            {isCampaign ? 'Its coupons stop working for new bookings. ' : 'It stops working for new bookings. '}
            Existing bookings keep their discount.
          </p>
          <p>
            {mode === 'archive'
              ? 'The history stays available under Archived, but this cannot be undone from the studio.'
              : 'You can resume it at any time.'}
          </p>
        </Confirm>
      )}
      {mode === 'settings' && <Settings {...{ prefs, save, close, notify }} />}
      {toast && <Toast text={toast.text} tone={toast.bad ? 'bad' : 'ok'} seq={toast.seq} />}
    </div>
  );
}
