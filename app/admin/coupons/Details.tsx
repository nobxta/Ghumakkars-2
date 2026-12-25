import { ReactNode } from 'react';
import { AlertTriangle, Pause, Pencil, Play } from 'lucide-react';
import {
  count,
  customers,
  dayText,
  money,
  offer,
  Row,
  stamp,
  statusNote,
  statusOf,
  useData,
  useNames,
  validity,
} from './data';
import { Alert, Bones, CopyCode, cx, Dialog, Meter, Pill } from './ui';
import type { Act } from './Table';
import s from './studio.module.css';

function Facts({ title, rows }: { title: string; rows: [string, ReactNode][] }) {
  return (
    <section className={s.facts}>
      <h3>{title}</h3>
      <dl>
        {rows
          .filter(([, v]) => v || v === 0)
          .map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
      </dl>
    </section>
  );
}
function Figures({ items }: { items: [string, ReactNode][] }) {
  return (
    <div className={s.figures}>
      {items.map(([k, v]) => (
        <div key={k}>
          <span>{k}</span>
          <b>{v}</b>
        </div>
      ))}
    </div>
  );
}
/** The two main actions. Duplicate and Archive live in the row menu. */
function Actions({ r, act, busy }: { r: Row; act: Act; busy: boolean }) {
  return (
    <>
      <span className={s.grow} />
      {!r.draft && !r.review_required && (
        <button
          type="button"
          className={s.btn}
          disabled={busy}
          onClick={() => act(r.is_active ? 'pause' : 'activate', r)}
        >
          {r.is_active ? <Pause size={15} /> : <Play size={15} />}
          {r.is_active ? 'Pause' : 'Resume'}
        </button>
      )}
      <button type="button" className={cx(s.btn, s.primary)} onClick={() => act('edit', r)}>
        <Pencil size={15} /> Edit
      </button>
    </>
  );
}
const shortList = (ids: string[], names: Row) => (
  <>
    {ids.slice(0, 8).map((i) => (
      <span key={i} className={s.lineItem}>
        {names[i] || '…'}
      </span>
    ))}
    {ids.length > 8 && <small>and {ids.length - 8} more</small>}
  </>
);

export function CouponDetails({
  row: r,
  version,
  busy,
  act,
  close,
  notify,
}: {
  row: Row;
  version: number;
  busy: boolean;
  act: Act;
  close: () => void;
  notify: (t: string, bad?: boolean) => void;
}) {
  const history = useData('tab=redemptions&size=10&coupon=' + r.id, version);
  const report = useData('tab=analytics&coupon=' + r.id, version);
  const users = useNames('users', (r.user_ids || []).slice(0, 8)).names;
  const trips = useNames('trips', (r.trip_ids || []).slice(0, 8)).names;
  const totals = report.data?.leaders?.[0] || { uses: 0, discounts: 0, revenue: 0 };
  const figure = (v: ReactNode) => (report.data ? v : report.error ? '—' : '…');
  const note = statusNote(r);
  return (
    <Dialog
      kind="drawer"
      title={
        <span className={s.drawerTitle}>
          <span className={s.mono}>{r.code}</span>
          <CopyCode code={r.code} notify={notify} />
        </span>
      }
      subtitle={r.name || undefined}
      close={close}
      footer={statusOf(r) !== 'archived' && <Actions {...{ r, act, busy }} />}
    >
      <div className={s.lead}>
        <strong>{offer(r)} off</strong>
        <Pill r={r} />
      </div>
      {note && (
        <Alert tone="warn">
          <AlertTriangle size={16} />
          <span>{note}</span>
        </Alert>
      )}
      <Figures
        items={[
          ['Times used', figure(count(totals.uses))],
          ['Discount given', figure(money(totals.discounts))],
          ['Average discount', figure(totals.uses ? money(totals.discounts / totals.uses) : '—')],
          ['Booked value', figure(money(totals.revenue))],
        ]}
      />
      <div className={s.meters}>
        <div>
          <span>Uses, including unpaid holds</span>
          <Meter value={r.used_count} limit={r.usage_limit} unit="· no limit" />
        </div>
        <div>
          <span>Total discount, including unpaid holds</span>
          <Meter cash value={r.total_discount_given} limit={r.max_total_discount} unit="· no limit" />
        </div>
      </div>
      <Facts
        title="Discount"
        rows={[
          ['Minimum booking', Number(r.min_amount) > 0 ? money(r.min_amount) : 'None'],
          [
            'Maximum discount',
            r.discount_type === 'percentage' && (Number(r.max_discount) > 0 ? money(r.max_discount) : 'None'),
          ],
          ['Message to customers', r.description],
        ]}
      />
      <Facts
        title="Rules"
        rows={[
          ['Customers', r.user_ids ? shortList(r.user_ids, users) : 'Anyone with the code'],
          ['Booking history', r.customer_type !== 'all' && customers[r.customer_type]],
          ['Trips', r.trip_ids ? shortList(r.trip_ids, trips) : 'All trips'],
          ['Departures', r.departures?.map(dayText).join(', ')],
          ['Early bird', r.is_early_bird && r.early_bird_days_before + ' days before departure'],
          ['Uses per customer', r.per_user_limit || 'Unlimited'],
          ['Valid', validity(r)],
          [
            'Campaign',
            r.campaign ? (
              <button type="button" className={s.link} onClick={() => act('campaign', r)}>
                {r.campaign}
              </button>
            ) : (
              'None'
            ),
          ],
        ]}
      />
      <section className={s.facts}>
        <header>
          <h3>Redemption history</h3>
          {!!history.data?.total && (
            <button type="button" className={s.link} onClick={() => act('history', r)}>
              View all {count(history.data.total)}
            </button>
          )}
        </header>
        {history.error ? (
          <Alert>{history.error}</Alert>
        ) : !history.data ? (
          <Bones rows={3} />
        ) : !history.data.total ? (
          <p className={s.muted}>Not used yet.</p>
        ) : (
          <ul className={s.history}>
            {history.data.redemptions.map((u: Row) => (
              <li key={u.id}>
                <div>
                  <b>{u.customer || 'Deleted customer'}</b>
                  <small>
                    {stamp(u.used_at)}
                    {u.booking_id && (
                      <>
                        {' · '}
                        <a href={'/admin/bookings/' + u.booking_id}>Booking {u.booking_id.slice(0, 8)}</a>
                      </>
                    )}
                  </small>
                </div>
                <div>
                  <b>{money(u.discount_amount)}</b>
                  <Pill r={u} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      {r.admin_notes && (
        <section className={s.facts}>
          <h3>Private notes</h3>
          <p className={s.notes}>{r.admin_notes}</p>
        </section>
      )}
      <Facts
        title="History (IST)"
        rows={[
          ['Created', stamp(r.created_at)],
          ['Updated', stamp(r.updated_at)],
          ['Archived', r.archived_at && stamp(r.archived_at)],
        ]}
      />
    </Dialog>
  );
}

export function CampaignDetails({
  row: r,
  busy,
  act,
  close,
}: {
  row: Row;
  busy: boolean;
  act: Act;
  close: () => void;
}) {
  return (
    <Dialog
      kind="drawer"
      title={r.name}
      subtitle="Campaign"
      close={close}
      footer={statusOf(r) !== 'archived' && <Actions {...{ r, act, busy }} />}
    >
      <div className={s.lead}>
        <strong>{r.budget ? money(r.budget - r.spent) + ' left' : 'No budget limit'}</strong>
        <Pill r={r} />
      </div>
      <Figures
        items={[
          ['Times used', count(r.redemptions)],
          ['Discount given', money(r.discounts)],
          ['Booked value', money(r.revenue)],
          ['Coupons', count(r.coupons)],
        ]}
      />
      <div className={s.meters}>
        <div>
          <span>Budget used, including unpaid holds</span>
          <Meter cash value={r.spent} limit={r.budget} unit="· no limit" />
        </div>
      </div>
      <Facts
        title="Campaign"
        rows={[
          ['Description', r.description],
          ['Validity', validity(r)],
          ['Created', stamp(r.created_at)],
          ['Archived', r.archived_at && stamp(r.archived_at)],
        ]}
      />
      <button type="button" className={s.btn} onClick={() => act('coupons', r)}>
        View Coupons
      </button>
    </Dialog>
  );
}
