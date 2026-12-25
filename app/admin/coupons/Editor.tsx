import { ReactNode, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Loader2,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import { couponSettings } from '@/lib/coupons';
import {
  api,
  audience,
  dayText,
  estimate,
  istDay,
  money,
  offer,
  Prefs,
  Row,
  stamp,
  useData,
  useNames,
  validity,
} from './data';
import {
  Alert,
  Confirm,
  CopyCode,
  cx,
  DateField,
  Dialog,
  Field,
  Meter,
  NumberField,
  Picker,
  Pill,
  RadioCards,
  Segmented,
  Slider,
  Switch,
} from './ui';
import s from './studio.module.css';

const steps = ['Code', 'Discount', 'Who can use it', 'Dates & limits', 'Review'];
const stepOf: Record<string, number> = {
  code: 0,
  name: 0,
  admin_notes: 0,
  discount_value: 1,
  max_discount: 1,
  min_amount: 1,
  user_ids: 2,
  trip_ids: 2,
  early_bird_days_before: 2,
  usage_limit: 3,
  per_user_limit: 3,
  start_date: 3,
  expiry_date: 3,
  max_total_discount: 3,
};
const templates: Record<string, Row> = {
  Welcome: { discount_type: 'percentage', discount_value: 10, customer_type: 'first', per_user_limit: 1 },
  'Early bird': {
    discount_type: 'fixed',
    discount_value: 500,
    is_early_bird: true,
    early_bird_days_before: 30,
  },
  Loyalty: { discount_type: 'percentage', discount_value: 15, customer_type: 'returning', per_user_limit: 1 },
};
/** Unfinished new coupons are kept here until they are saved or discarded. */
const RECOVERY = 'gk_coupon_unsaved';
function recovered(): { at: string; form: Row } | null {
  try {
    const saved = JSON.parse(localStorage.getItem(RECOVERY) || 'null');
    return saved?.form ? saved : null;
  } catch {
    return null;
  }
}
function remember(form: Row | null) {
  try {
    if (form) localStorage.setItem(RECOVERY, JSON.stringify({ at: new Date().toISOString(), form }));
    else localStorage.removeItem(RECOVERY);
  } catch {
    /* storage blocked */
  }
}
function useLeaveWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [dirty]);
}

export default function Editor({
  row = {},
  duplicate,
  prefs,
  close,
  saved,
  changed,
  notify,
}: {
  row?: Row;
  duplicate?: boolean;
  prefs: Prefs;
  close: () => void;
  saved: (id: string, text: string) => void;
  /** Data changed on the server while the editor stays open. */
  changed: () => void;
  notify: (t: string, bad?: boolean) => void;
}) {
  const id = duplicate ? undefined : row.id;
  const fresh = !id && !duplicate;
  const live = !!id && !row.draft;
  const [f, set] = useState<Row>(() => ({
    ...row,
    code: duplicate ? '' : row.code || '',
    name: duplicate ? ((row.name || row.code) + ' copy').slice(0, 100) : row.name || '',
    discount_type: row.discount_type || prefs.type,
    per_user_limit: fresh ? prefs.perUser : row.per_user_limit,
    expiry_date: fresh && Number(prefs.days) > 0 ? istDay(Number(prefs.days)) : row.expiry_date,
    customer_type: row.customer_type || 'all',
    apply_to_all_users: row.user_ids == null,
    apply_to_all_trips: row.trip_ids == null,
    // Pausing and resuming happens from the list, so a new coupon always starts switched on.
    is_active: !live || row.is_active !== false,
    departures: row.departures || [],
  }));
  const [step, go] = useState(0),
    [touched, touch] = useState<Record<string, boolean>>({}),
    [dirty, mark] = useState(false),
    [ask, prompt] = useState<'' | 'discard' | 'publish'>(''),
    [error, fail] = useState(''),
    [busy, wait] = useState(false),
    [auto, setAuto] = useState(''),
    [campaign, editCampaign] = useState<Row | null>(null),
    [campaigns, refreshCampaign] = useState(0),
    [recovery, setRecovery] = useState<ReturnType<typeof recovered>>(null);
  const body = useRef<HTMLDivElement>(null);
  const latest = useRef(f);
  latest.current = f;
  const saving = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    if (fresh) setRecovery(recovered());
  }, [fresh]);
  useLeaveWarning(dirty);

  const code = String(f.code || '')
    .trim()
    .toUpperCase();
  const check = useData(
    code ? 'check=' + encodeURIComponent(code) + '&id=' + (id || '') : null,
    0,
    300,
  );
  const taken = !check.loading && check.data?.taken;

  function update(patch: Row) {
    set((x) => ({ ...x, ...patch }));
    mark(true);
    fail('');
  }
  const change = (key: string, value: any) => update({ [key]: value });

  /* Validation: the shared server rules decide, these messages only point at the right field. */
  const issues: Record<string, string> = {};
  if (!code || code.length > 50) issues.code = 'Enter a code of 1 to 50 characters';
  else if (taken) issues.code = 'This code already exists';
  if (!(f.discount_value > 0)) issues.discount_value = 'Enter a discount above zero';
  else if (f.discount_type === 'percentage' && f.discount_value > 100)
    issues.discount_value = 'A percentage cannot exceed 100';
  if (!f.apply_to_all_users && !f.user_ids?.length) issues.user_ids = 'Choose at least one customer';
  if (!f.apply_to_all_trips && !f.trip_ids?.length) issues.trip_ids = 'Choose at least one trip';
  if (f.is_early_bird && !(f.early_bird_days_before > 0))
    issues.early_bird_days_before = 'Enter the days before departure';
  if (f.start_date && f.expiry_date && f.start_date > f.expiry_date)
    issues.expiry_date = 'Expiry must be on or after the start date';
  try {
    couponSettings(f);
  } catch (e: any) {
    const field = Object.keys(stepOf).find((k) => e.message === 'Invalid ' + k.replaceAll('_', ' '));
    if (field) issues[field] ||= /limit|days/.test(field) ? 'Enter a whole number above zero' : 'Enter a valid amount';
    else if (!Object.keys(issues).length) issues.settings = e.message;
  }
  const problems = Object.keys(issues);
  const problemsAt = (i: number) => problems.filter((k) => (stepOf[k] ?? 4) === i);
  const show = (k: string) => (touched[k] ? issues[k] : undefined);
  const seen = (k: string) => () => touch((t) => ({ ...t, [k]: true }));
  const valid = !problems.length;

  function reveal(i: number) {
    go(i);
    body.current?.closest('dialog')?.querySelector('[data-scroll]')?.scrollTo?.(0, 0);
    requestAnimationFrame(() => body.current?.focus({ preventScroll: true }));
  }
  /** Shows every problem and jumps to the first step that has one. */
  function blocked() {
    if (valid) return false;
    touch(Object.fromEntries(problems.map((k) => [k, true])));
    const at = Math.min(...problems.map((k) => stepOf[k] ?? 4));
    if (at !== step) reveal(at);
    fail(Object.values(issues)[0]);
    return true;
  }
  function next() {
    const here = problemsAt(step);
    if (here.length) {
      touch((t) => ({ ...t, ...Object.fromEntries(here.map((k) => [k, true])) }));
      return;
    }
    reveal(step + 1);
  }
  async function submit(draft: boolean) {
    prompt('');
    if (blocked()) return;
    wait(true);
    fail('');
    try {
      // An autosave still on its way must not land after this save.
      await saving.current;
      const r = await api('', { id, tab: 'coupons', settings: { ...f, code, draft } });
      if (fresh) remember(null);
      mark(false);
      saved(r.id, draft ? 'Draft saved' : live ? 'Coupon updated' : 'Coupon published');
    } catch (e: any) {
      fail(e.message);
      wait(false);
    }
  }
  function cancel() {
    if (busy) return;
    if (dirty) prompt('discard');
    else close();
  }

  // A new coupon is kept in this browser while it is being written.
  useEffect(() => {
    if (!fresh || !dirty) return;
    const timer = setTimeout(() => remember(f), 400);
    return () => clearTimeout(timer);
  }, [f, fresh, dirty]);
  // An existing draft saves itself once its settings are valid. Published coupons never do.
  useEffect(() => {
    if (!id || !row.draft || !dirty || !valid || busy || check.loading || ask) return;
    const timer = setTimeout(() => {
      const form = f;
      setAuto('Saving…');
      saving.current = api('', { id, tab: 'coupons', settings: { ...form, draft: true } })
        .then(() => {
          setAuto('Draft saved automatically');
          if (latest.current === form) mark(false);
          changed();
        })
        .catch(() => setAuto('Autosave failed. Use Save Draft.'));
    }, 1500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f, dirty, valid, busy, check.loading, ask]);

  const number = (
    k: string,
    label: string,
    p: { prefix?: string; suffix?: string; whole?: boolean; hint?: string; note?: string; empty?: string } = {},
  ) => (
    <Field label={label} hint={p.hint} note={p.note} error={show(k)}>
      {(a) => (
        <NumberField
          {...a}
          prefix={p.prefix}
          suffix={p.suffix}
          whole={p.whole}
          placeholder={p.empty}
          value={f[k]}
          onChange={(v) => change(k, v)}
          onBlur={seen(k)}
        />
      )}
    </Field>
  );
  const basics = (
    <>
      {recovery && !dirty && (
        <div className={s.wide}>
          <Alert tone="info">
            <span>
              You have an unsaved coupon{recovery.form.code && ' (' + recovery.form.code + ')'} from{' '}
              {stamp(recovery.at)}.
            </span>
            <button
              type="button"
              className={s.link}
              onClick={() => {
                set({ ...recovery.form, is_active: true });
                mark(true);
                setRecovery(null);
              }}
            >
              Restore
            </button>
            <button
              type="button"
              className={s.link}
              onClick={() => {
                remember(null);
                setRecovery(null);
              }}
            >
              Dismiss
            </button>
          </Alert>
        </div>
      )}
      {fresh && (
        <div className={cx(s.wide, s.presets)}>
          <span>Start from</span>
          {Object.keys(templates).map((t) => (
            <button key={t} type="button" onClick={() => update({ is_early_bird: false, ...templates[t] })}>
              {t}
            </button>
          ))}
        </div>
      )}
      <Field label="Coupon code" error={show('code') || (taken ? issues.code : undefined)} wide>
        {(p) => (
          <>
            <div className={s.codeRow}>
              <div className={s.affix}>
                <input
                  {...p}
                  data-autofocus
                  className={s.mono}
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={50}
                  placeholder="MONSOON10"
                  value={f.code}
                  onBlur={seen('code')}
                  onChange={(e) => change('code', e.target.value.toUpperCase())}
                />
                <CopyCode code={code} notify={notify} />
              </div>
              <button
                type="button"
                className={s.btn}
                onClick={() => change('code', 'GH' + crypto.randomUUID().slice(0, 8).toUpperCase())}
              >
                <Sparkles size={15} /> Generate Code
              </button>
            </div>
            {code && !taken && (
              <small className={cx(s.avail, check.error ? s.error : !check.loading && s.good)} role="status">
                {check.loading ? (
                  <>
                    <Loader2 size={13} className={s.spin} /> Checking {code}…
                  </>
                ) : check.error ? (
                  'Could not check this code. Try again.'
                ) : (
                  <>
                    <CheckCircle2 size={13} /> {code} is available
                  </>
                )}
              </small>
            )}
          </>
        )}
      </Field>
      <Field label="Name (optional)" note="Helps you find it. Customers never see this." wide>
        {(p) => (
          <input
            {...p}
            className={s.input}
            maxLength={100}
            placeholder="Monsoon weekend offer"
            value={f.name}
            onChange={(e) => change('name', e.target.value)}
          />
        )}
      </Field>
      <Field label="Message to customers (optional)" note="Shown when they apply the code." wide>
        {(p) => (
          <textarea
            {...p}
            className={s.input}
            rows={2}
            placeholder="10% off your first trip"
            value={f.description || ''}
            onChange={(e) => change('description', e.target.value)}
          />
        )}
      </Field>
      <Field label="Private notes (optional)" note="Only admins see this." wide>
        {(p) => (
          <textarea
            {...p}
            className={s.input}
            rows={3}
            maxLength={2000}
            placeholder="Why this coupon exists, who asked for it…"
            value={f.admin_notes || ''}
            onChange={(e) => change('admin_notes', e.target.value)}
          />
        )}
      </Field>
    </>
  );
  const percent = f.discount_type === 'percentage';
  const discount = (
    <>
      <div className={cx(s.field, s.wide)}>
        <span className={s.fieldLabel}>Discount type</span>
        <Segmented
          label="Discount type"
          value={f.discount_type}
          onChange={(v) => change('discount_type', v)}
          options={[
            { value: 'percentage', label: 'Percentage' },
            { value: 'fixed', label: 'Flat amount' },
          ]}
        />
      </div>
      <Field
        label={percent ? 'Discount percentage' : 'Discount amount'}
        error={show('discount_value')}
        wide
      >
        {(p) =>
          percent ? (
            <div className={s.slideRow}>
              <Slider
                aria-label="Discount percentage slider"
                min={0}
                max={100}
                value={Number(f.discount_value) || 0}
                text={(f.discount_value || 0) + ' percent'}
                onChange={(v) => change('discount_value', v)}
              />
              <NumberField
                {...p}
                suffix="%"
                max={100}
                value={f.discount_value}
                onChange={(v) => change('discount_value', v)}
                onBlur={seen('discount_value')}
              />
            </div>
          ) : (
            <NumberField
              {...p}
              prefix="₹"
              value={f.discount_value}
              onChange={(v) => change('discount_value', v)}
              onBlur={seen('discount_value')}
            />
          )
        }
      </Field>
      {number('min_amount', 'Minimum booking amount', {
        prefix: '₹',
        empty: 'No minimum',
        hint: 'The trip price before the coupon, wallet credit and add-ons.',
      })}
      {percent &&
        number('max_discount', 'Maximum discount', {
          prefix: '₹',
          empty: 'No maximum',
          hint: 'Caps what a percentage can take off one booking.',
        })}
      <Simulation f={f} />
    </>
  );
  const eligibility = (
    <>
      <RadioCards
        label="Customers"
        value={f.apply_to_all_users ? 'public' : 'private'}
        onChange={(v) => change('apply_to_all_users', v === 'public')}
        options={[
          { value: 'public', label: 'Anyone with the code', note: 'Share it publicly.' },
          {
            value: 'private',
            label: 'Only customers I choose',
            note: 'It will not work for anyone else.',
          },
        ]}
      />
      {!f.apply_to_all_users && (
        <Field label="Selected customers" error={show('user_ids')} wide>
          {(p) => (
            <Picker {...p} kind="users" ids={f.user_ids || []} onChange={(a) => change('user_ids', a)} />
          )}
        </Field>
      )}
      <div className={cx(s.field, s.wide)}>
        <span className={s.fieldLabel}>New or returning customers</span>
        <Segmented
          label="New or returning customers"
          value={f.customer_type}
          onChange={(v) => change('customer_type', v)}
          options={[
            { value: 'all', label: 'Both' },
            { value: 'first', label: 'New only' },
            { value: 'returning', label: 'Returning only' },
          ]}
        />
        <small>Returning means they already have a seat lock or a confirmed trip.</small>
      </div>
      <Switch
        label="All trips"
        note="Turn off to limit the coupon to specific trips."
        checked={f.apply_to_all_trips}
        onChange={(v) => change('apply_to_all_trips', v)}
      />
      {!f.apply_to_all_trips && (
        <Field label="Eligible trips" error={show('trip_ids')} wide>
          {(p) => (
            <Picker {...p} kind="trips" ids={f.trip_ids || []} onChange={(a) => change('trip_ids', a)} />
          )}
        </Field>
      )}
      <Field
        label="Departure dates (optional)"
        note={f.departures.length ? undefined : 'Leave empty to allow every departure.'}
        wide
      >
        {(p) => (
          <>
            <input
              {...p}
              type="date"
              className={s.input}
              onChange={(e) => {
                const d = e.target.value;
                // Browsers report half-typed years, so wait for a realistic date.
                if (d < '2020-01-01') return;
                if (!f.departures.includes(d)) change('departures', [...f.departures, d].sort());
                e.target.value = '';
              }}
            />
            {!!f.departures.length && (
              <div className={s.chips}>
                {f.departures.map((d: string) => (
                  <button
                    key={d}
                    type="button"
                    className={s.chip}
                    aria-label={'Remove ' + dayText(d)}
                    onClick={() =>
                      change(
                        'departures',
                        f.departures.filter((x: string) => x !== d),
                      )
                    }
                  >
                    <span>{dayText(d)}</span>
                    <X size={13} />
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </Field>
      <Switch
        label="Early bird only"
        note="Require booking well before the departure."
        checked={!!f.is_early_bird}
        onChange={(v) => change('is_early_bird', v)}
      />
      {f.is_early_bird &&
        number('early_bird_days_before', 'Days before departure', { suffix: 'days', whole: true })}
    </>
  );
  const locked = live && (Number(row.used_count) > 0 || Number(row.total_discount_given) > 0);
  const budget = (
    <>
      <Field label="Start date" note="Leave empty to start now.">
        {(p) => (
          <DateField
            {...p}
            value={f.start_date}
            onChange={(v) => change('start_date', v)}
            presets={[
              { label: 'Now', value: '' },
              { label: 'Tomorrow', value: istDay(1) },
            ]}
          />
        )}
      </Field>
      <Field label="Expiry date" error={issues.expiry_date} note="Valid through the end of this day, IST.">
        {(p) => (
          <DateField
            {...p}
            value={f.expiry_date}
            min={f.start_date || undefined}
            onChange={(v) => change('expiry_date', v)}
            presets={[
              { label: 'No expiry', value: '' },
              { label: '7 days', value: istDay(7) },
              { label: '30 days', value: istDay(30) },
              { label: '90 days', value: istDay(90) },
            ]}
          />
        )}
      </Field>
      <hr className={s.wide} />
      {number('per_user_limit', 'Uses per customer', { whole: true, empty: 'Unlimited' })}
      {number('usage_limit', 'Total uses', {
        whole: true,
        empty: 'Unlimited',
        hint: 'Unpaid bookings hold a use until they are paid or expire.',
      })}
      {number('max_total_discount', 'Total discount limit', {
        prefix: '₹',
        empty: 'Unlimited',
        hint: 'The coupon stops once its discounts add up to this. A campaign budget applies on top.',
      })}
      {live && Number(row.max_total_discount) > 0 && (
        <div className={s.wide}>
          <Meter cash value={row.total_discount_given} limit={row.max_total_discount} />
          <small>
            {money(Math.max(0, row.max_total_discount - row.total_discount_given))} of the saved coupon budget
            remains
          </small>
        </div>
      )}
      <hr className={s.wide} />
      <Field
        label="Campaign (optional)"
        hint="Coupons in one campaign share its budget and dates."
        note={locked ? 'This coupon has been used, so its campaign is locked. Duplicate it to change.' : undefined}
        wide
      >
        {(p) => (
          <div className={s.campaignRow}>
            <Picker
              {...p}
              single
              disabled={locked}
              kind="campaigns"
              placeholder="No campaign"
              ids={f.campaign_id ? [f.campaign_id] : []}
              onChange={(a) => change('campaign_id', a[0] || null)}
            />
            {!locked && (
              <button type="button" className={s.btn} onClick={() => editCampaign({})}>
                <Plus size={15} /> New
              </button>
            )}
          </div>
        )}
      </Field>
      {f.campaign_id && <CampaignCard id={f.campaign_id} version={campaigns} edit={editCampaign} />}
    </>
  );
  const review = (
    <div className={s.wide}>
      {valid ? (
        <Alert tone="info">
          <CheckCircle2 size={16} />
          <span>
            {!live
              ? 'Ready to publish.'
              : f.is_active
                ? 'Ready to save.'
                : 'Ready to save. This coupon stays paused until you resume it.'}
          </span>
        </Alert>
      ) : (
        <Alert>
          <AlertTriangle size={16} />
          <span>
            {problems.map((k) => (
              <button key={k} type="button" className={s.link} onClick={() => reveal(stepOf[k] ?? 0)}>
                {issues[k]}
              </button>
            ))}
          </span>
        </Alert>
      )}
      <Summary f={{ ...f, code }} go={reveal} />
      <Trial settings={{ ...f, code }} id={id} valid={valid} />
    </div>
  );
  const panes: ReactNode[] = [basics, discount, eligibility, budget, review];
  const last = step === steps.length - 1;
  return (
    <Dialog
      kind="editor"
      title={live ? 'Edit coupon' : id ? 'Edit draft' : duplicate ? 'Duplicate coupon' : 'Create coupon'}
      subtitle={'Step ' + (step + 1) + ' of ' + steps.length + ' · ' + steps[step]}
      close={cancel}
      footer={
        <>
          <button
            type="button"
            className={s.btn}
            disabled={busy}
            onClick={() => (step ? reveal(step - 1) : cancel())}
          >
            {step ? <ArrowLeft size={15} /> : null}
            {step ? 'Back' : 'Cancel'}
          </button>
          <span className={cx(s.footNote, error && s.error)} role={error ? 'alert' : 'status'}>
            {error || auto || (dirty ? (fresh ? 'Kept in this browser until saved' : 'Unsaved changes') : '')}
          </span>
          {!live && (
            <button type="button" className={s.btn} disabled={busy || check.loading} onClick={() => submit(true)}>
              Save Draft
            </button>
          )}
          {live && !last && (
            <button
              type="button"
              className={s.btn}
              disabled={busy || check.loading || !dirty}
              onClick={() => submit(false)}
            >
              Save Changes
            </button>
          )}
          {last ? (
            <button
              type="button"
              className={cx(s.btn, s.primary)}
              disabled={busy || check.loading || (live && !dirty)}
              onClick={() => (live ? submit(false) : blocked() || prompt('publish'))}
            >
              {busy && <Loader2 size={15} className={s.spin} />}
              {live ? 'Save Changes' : 'Publish'}
            </button>
          ) : (
            <button type="button" className={cx(s.btn, s.primary)} disabled={busy} onClick={next}>
              Next <ArrowRight size={15} />
            </button>
          )}
        </>
      }
    >
      <ol className={s.stepper}>
        {steps.map((t, i) => {
          const bad = problemsAt(i).some((k) => touched[k]);
          return (
            <li key={t} data-done={i < step || undefined} data-bad={bad || undefined}>
              <button
                type="button"
                aria-current={step === i ? 'step' : undefined}
                aria-label={'Step ' + (i + 1) + ': ' + t + (bad ? ', needs attention' : '')}
                onClick={() => reveal(i)}
              >
                <i>{bad ? '!' : i < step ? <Check size={13} /> : i + 1}</i>
                <span>{t}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className={cx(s.columns, last && s.single)}>
        <section ref={body} tabIndex={-1} aria-label={steps[step]} className={s.grid}>
          {panes[step]}
        </section>
        {!last && <Ticket f={{ ...f, code }} />}
      </div>
      {campaign && (
        <CampaignForm
          row={campaign}
          close={() => editCampaign(null)}
          saved={(cid) => {
            if (cid !== f.campaign_id) change('campaign_id', cid);
            refreshCampaign((v) => v + 1);
            editCampaign(null);
            changed();
            notify('Campaign saved');
          }}
        />
      )}
      {ask === 'publish' && (
        <Confirm
          title={'Publish ' + code + '?'}
          action="Publish"
          close={() => prompt('')}
          confirm={() => submit(false)}
        >
          <p>
            {(f.apply_to_all_users ? 'Anyone with the code' : 'The selected customers') +
                ' can use it ' +
                (f.start_date > istDay() ? 'from ' + dayText(f.start_date) : 'right away') +
                (f.expiry_date ? ' until ' + dayText(f.expiry_date) : '') +
                ' for ' +
                offer(f) +
                ' off.'}
          </p>
          {!f.usage_limit && !f.max_total_discount && !f.campaign_id && (
            <Alert tone="warn">
              <AlertTriangle size={16} />
              <span>There is no usage limit or budget, so the total discount is uncapped.</span>
            </Alert>
          )}
        </Confirm>
      )}
      {ask === 'discard' && (
        <Dialog
          title="Leave without saving?"
          close={() => prompt('')}
          footer={
            <>
              <button
                type="button"
                className={cx(s.btn, s.destructive)}
                onClick={() => {
                  if (fresh) remember(null);
                  close();
                }}
              >
                Discard
              </button>
              {!live && (
                <button type="button" className={s.btn} onClick={() => submit(true)}>
                  Save Draft
                </button>
              )}
              <button
                type="button"
                data-autofocus
                className={cx(s.btn, s.primary)}
                onClick={() => prompt('')}
              >
                Keep Editing
              </button>
            </>
          }
        >
          <p className={s.prose}>
            {row.draft && id ? 'Changes since the last autosave will be lost.' : 'Your changes will be lost.'}
          </p>
        </Dialog>
      )}
    </Dialog>
  );
}

/** Coupon as a ticket, always visible beside the form. */
function Ticket({ f }: { f: Row }) {
  return (
    <aside className={s.ticket} aria-label="Coupon preview">
      <small>Preview</small>
      <strong>{Number(f.discount_value) > 0 ? offer(f) + ' off' : 'Set a discount'}</strong>
      <code>{f.code || 'YOURCODE'}</code>
      {f.description && <p>{f.description}</p>}
      <ul>
        <li>{Number(f.min_amount) > 0 ? 'Bookings from ' + money(f.min_amount) : 'No minimum booking'}</li>
        {f.discount_type === 'percentage' && Number(f.max_discount) > 0 && (
          <li>Up to {money(f.max_discount)} off</li>
        )}
        <li>{audience(clean(f))}</li>
        <li>{validity(f)}</li>
      </ul>
    </aside>
  );
}
/** The form keeps a hidden selection when "all" is switched back on. Ignore it for display. */
const clean = (f: Row) => ({
  ...f,
  user_ids: f.apply_to_all_users ? null : f.user_ids || [],
  trip_ids: f.apply_to_all_trips ? null : f.trip_ids || [],
});

/** What the discount means for a few booking sizes. Updates while typing. */
function Simulation({ f }: { f: Row }) {
  if (!(Number(f.discount_value) > 0)) return null;
  return (
    <section className={cx(s.simulation, s.wide)} aria-label="Example bookings">
      <table>
        <thead>
          <tr>
            <th>Example booking</th>
            <th>Discount</th>
            <th>Customer pays</th>
          </tr>
        </thead>
        <tbody>
          {[2500, 5000, 10000].map((value) => {
            const off = estimate(f, value);
            return (
              <tr key={value}>
                <td>{money(value)}</td>
                <td>{off ? '− ' + money(off) : value < Number(f.min_amount || 0) ? 'Below minimum' : '—'}</td>
                <td>
                  <b>{money(value - off)}</b>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <small>Examples only, not real bookings.</small>
    </section>
  );
}

function CampaignCard({ id, version, edit }: { id: string; version: number; edit: (r: Row) => void }) {
  const { data, error, loading } = useData('tab=campaigns&ids=' + id, version);
  const g = data?.campaigns?.[0];
  if (error) return <Alert>{error}</Alert>;
  if (!g || (loading && g.id !== id)) return <div className={cx('sk', s.wide, s.cardBone)} />;
  return (
    <div className={cx(s.campaignCard, s.wide)}>
      <header>
        <b>{g.name}</b>
        <Pill r={g} />
        {!g.archived_at && (
          <button type="button" className={s.link} onClick={() => edit(g)}>
            Edit budget and dates
          </button>
        )}
      </header>
      <Meter cash value={g.spent} limit={g.budget} />
      <dl>
        <div>
          <dt>Remaining</dt>
          <dd>{g.budget ? money(g.budget - g.spent) : 'Unlimited'}</dd>
        </div>
        <div>
          <dt>Validity</dt>
          <dd>{validity(g)}</dd>
        </div>
        <div>
          <dt>Coupons</dt>
          <dd>{g.coupons}</dd>
        </div>
      </dl>
      {g.status !== 'active' && (
        <Alert tone="warn">
          <AlertTriangle size={16} />
          <span>This coupon will not work until its campaign is active.</span>
        </Alert>
      )}
    </div>
  );
}

function Summary({ f, go }: { f: Row; go: (step: number) => void }) {
  const users = useNames('users', f.apply_to_all_users ? [] : f.user_ids || []).names;
  const trips = useNames('trips', f.apply_to_all_trips ? [] : f.trip_ids || []).names;
  const campaigns = useNames('campaigns', f.campaign_id ? [f.campaign_id] : []).names;
  const list = (ids: string[], names: Row) =>
    ids
      .slice(0, 3)
      .map((i) => names[i] || '…')
      .join(', ') + (ids.length > 3 ? ' and ' + (ids.length - 3) + ' more' : '');
  const rows: [string, number, ReactNode][] = [
    [
      'Discount',
      1,
      offer(f) +
        ' off' +
        (f.discount_type === 'percentage' && Number(f.max_discount) > 0
          ? ', up to ' + money(f.max_discount)
          : ''),
    ],
    ['Minimum booking', 1, Number(f.min_amount) > 0 ? money(f.min_amount) : 'None'],
    [
      'Customers',
      2,
      (f.apply_to_all_users ? 'Anyone with the code' : 'Only ' + list(f.user_ids || [], users)) +
        (f.customer_type === 'first'
          ? ' · new customers only'
          : f.customer_type === 'returning'
            ? ' · returning customers only'
            : ''),
    ],
    ['Trips', 2, f.apply_to_all_trips ? 'All trips' : list(f.trip_ids || [], trips)],
    f.departures.length && ['Departures', 2, f.departures.map(dayText).join(', ')],
    f.is_early_bird && ['Early bird', 2, (f.early_bird_days_before || '?') + ' days before departure'],
    ['Valid', 3, validity(f)],
    [
      'Uses',
      3,
      (f.usage_limit ? f.usage_limit + ' in total' : 'Unlimited in total') +
        ', ' +
        (f.per_user_limit ? f.per_user_limit + ' per customer' : 'unlimited per customer'),
    ],
    ['Campaign', 3, f.campaign_id ? campaigns[f.campaign_id] || '…' : 'None'],
    ['Total discount limit', 3, f.max_total_discount ? money(f.max_total_discount) : 'No limit'],
  ].filter(Boolean) as any;
  return (
    <section className={s.summary} aria-label="Coupon summary">
      <header>
        <div>
          <code>{f.code || 'No code'}</code>
          {f.name && <p>{f.name}</p>}
        </div>
        <strong>{offer(f)} off</strong>
      </header>
      <dl>
        {rows.map(([k, step, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
            <button type="button" className={s.link} aria-label={'Edit ' + k} onClick={() => go(step)}>
              Edit
            </button>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Runs the real server rules for one customer and trip without saving or booking anything. */
function Trial({ settings, id, valid }: { settings: Row; id?: string; valid: boolean }) {
  const [t, set] = useState<Row>({}),
    [busy, wait] = useState(false),
    [answer, say] = useState<{ text: string; bad?: boolean } | null>(null);
  const change = (k: string, v: any) => {
    set({ ...t, [k]: v });
    say(null);
  };
  useEffect(() => say(null), [settings.code]);
  return (
    <details className={s.trial}>
      <summary>Try it with a real customer and trip</summary>
      <div className={s.grid}>
        {['customer', 'trip'].map((k) => (
          <Field key={k} label={k === 'trip' ? 'Trip' : 'Customer'}>
            {(p) => (
              <Picker
                {...p}
                single
                kind={k === 'trip' ? 'trips' : 'users'}
                ids={t[k] ? [t[k]] : []}
                onChange={(a) => change(k, a[0])}
              />
            )}
          </Field>
        ))}
        <Field label="Booking amount">
          {(p) => <NumberField {...p} prefix="₹" value={t.amount} onChange={(v) => change('amount', v)} />}
        </Field>
        <Field label="Departure" hint="Needed for recurring trips with departure rules.">
          {(p) => <DateField {...p} value={t.departure} onChange={(v) => change('departure', v)} />}
        </Field>
        <button
          type="button"
          className={cx(s.btn, s.wide)}
          disabled={busy || !valid || !t.customer || !t.trip || !(t.amount > 0)}
          onClick={async () => {
            wait(true);
            say(null);
            try {
              const r = await api('', { id, tab: 'coupons', settings: { ...settings, draft: false }, simulation: t });
              say({
                text: money(r.discount_amount) + ' off. ' + money(t.amount - r.discount_amount) + ' after the coupon.',
              });
            } catch (e: any) {
              say({ text: e.message, bad: true });
            } finally {
              wait(false);
            }
          }}
        >
          {busy && <Loader2 size={15} className={s.spin} />} Run Test
        </button>
        {answer && (
          <div className={s.wide}>
            <Alert tone={answer.bad ? 'bad' : 'info'}>{answer.text}</Alert>
          </div>
        )}
      </div>
    </details>
  );
}

export function CampaignForm({
  row,
  close,
  saved,
}: {
  row: Row;
  close: () => void;
  saved: (id: string) => void;
}) {
  const [f, set] = useState<Row>({
    name: row.name || '',
    description: row.description || '',
    budget: row.budget || '',
    start_date: row.start_date || '',
    expiry_date: row.expiry_date || '',
    is_active: row.is_active !== false,
  });
  const [dirty, mark] = useState(false),
    [tried, attempt] = useState(false),
    [ask, prompt] = useState(false),
    [busy, wait] = useState(false),
    [error, fail] = useState('');
  useLeaveWarning(dirty);
  const change = (k: string, v: any) => {
    set({ ...f, [k]: v });
    mark(true);
    fail('');
  };
  const spent = Number(row.spent || 0);
  const issues = {
    name: f.name.trim() ? '' : 'Enter a campaign name',
    budget:
      f.budget === ''
        ? ''
        : !(Number(f.budget) > 0)
          ? 'Enter an amount above zero'
          : Number(f.budget) < spent
            ? 'Must cover the ' + money(spent) + ' already used'
            : '',
    expiry_date:
      f.start_date && f.expiry_date && f.start_date > f.expiry_date
        ? 'Expiry must be on or after the start date'
        : '',
  };
  const cancel = () => !busy && (dirty ? prompt(true) : close());
  async function submit() {
    attempt(true);
    if (Object.values(issues).some(Boolean)) return;
    wait(true);
    fail('');
    try {
      const r = await api('', { id: row.id, tab: 'campaigns', settings: f });
      saved(r.id);
    } catch (e: any) {
      fail(e.message);
      wait(false);
    }
  }
  return (
    <Dialog
      title={row.id ? 'Edit campaign' : 'Create campaign'}
      subtitle="Group coupons under one budget and date range"
      close={cancel}
      footer={
        <>
          <button type="button" className={s.btn} disabled={busy} onClick={cancel}>
            Cancel
          </button>
          <button type="button" className={cx(s.btn, s.primary)} disabled={busy} onClick={submit}>
            {busy && <Loader2 size={15} className={s.spin} />}
            {row.id ? 'Save Changes' : 'Create Campaign'}
          </button>
        </>
      }
    >
      <div className={s.grid}>
        <Field label="Campaign name" error={tried ? issues.name : ''} wide>
          {(p) => (
            <input
              {...p}
              data-autofocus
              className={s.input}
              maxLength={100}
              value={f.name}
              onChange={(e) => change('name', e.target.value)}
            />
          )}
        </Field>
        <Field label="Description" wide>
          {(p) => (
            <textarea
              {...p}
              rows={2}
              className={s.input}
              value={f.description}
              onChange={(e) => change('description', e.target.value)}
            />
          )}
        </Field>
        <Field
          label="Campaign budget"
          error={issues.budget}
          note={
            spent
              ? money(spent) + ' used' + (f.budget ? ', ' + money(f.budget - spent) + ' remaining' : '')
              : 'Leave empty for no limit.'
          }
          wide
        >
          {(p) => (
            <NumberField
              {...p}
              prefix="₹"
              placeholder="Unlimited"
              value={f.budget}
              onChange={(v) => change('budget', v)}
            />
          )}
        </Field>
        <Field label="Start date">
          {(p) => <DateField {...p} value={f.start_date} onChange={(v) => change('start_date', v)} />}
        </Field>
        <Field label="Expiry date" error={issues.expiry_date}>
          {(p) => <DateField {...p} value={f.expiry_date} onChange={(v) => change('expiry_date', v)} />}
        </Field>
        <Switch
          label="Active"
          note="Pausing a campaign pauses all of its coupons."
          checked={f.is_active}
          onChange={(v) => change('is_active', v)}
        />
      </div>
      {error && <Alert>{error}</Alert>}
      {ask && (
        <Confirm title="Discard changes?" action="Discard" danger close={() => prompt(false)} confirm={close}>
          <p>Your changes to this campaign will be lost.</p>
        </Confirm>
      )}
    </Dialog>
  );
}
