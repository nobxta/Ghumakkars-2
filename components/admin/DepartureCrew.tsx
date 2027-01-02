'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Bus, Pencil, Phone, Plus } from 'lucide-react';
import { Field } from '@/components/admin/trip/Fields';
import { Panel } from '@/components/admin/trip/Panel';
import { shortDate } from '@/components/admin/trip/booking';
import s from '@/components/admin/trip/trip.module.css';
import type { TripCrew } from '@/lib/trip-crew';

const FIELDS = [
  { key: 'leader_name', label: 'Leader’s name', max: 80, type: 'text', hint: 'Who travels with the group' },
  { key: 'leader_phone', label: 'Leader’s phone', max: 20, type: 'tel', hint: '10 digits' },
  { key: 'bus_number', label: 'Bus number', max: 40, type: 'text', hint: 'HP 01 A 1234' },
  { key: 'bus_note', label: 'Note', max: 300, type: 'text', hint: 'Driver, hire cost, vendor' },
] as const;
type Form = Record<(typeof FIELDS)[number]['key'], string>;

interface Props { tripId: string; date: string; onDone: (message: string) => void }

/** Trip leader and bus of one departure. The admin's own record: travellers never see it. */
export default function DepartureCrew({ tripId, date, onDone }: Props) {
  const [crew, setCrew] = useState<TripCrew | null>();
  const [failed, setFailed] = useState(false);
  const [form, setForm] = useState<Form>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const url = `/api/admin/trips/${tripId}/crew`;

  const load = useCallback(() => {
    let left = false;
    setCrew(undefined);
    setFailed(false);
    fetch(`${url}?date=${date}`, { cache: 'no-store' })
      .then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d.error); return d; })
      .then((d) => { if (!left) setCrew(d.crew); })
      .catch(() => { if (!left) setFailed(true); });
    return () => { left = true; };
  }, [url, date]);
  useEffect(() => load(), [load]);

  const edit = () => {
    setError('');
    setForm(Object.fromEntries(FIELDS.map((f) => [f.key, crew?.[f.key] || ''])) as Form);
  };
  const save = async (e: FormEvent, close: () => void) => {
    e.preventDefault();
    const digits = form!.leader_phone.replace(/\D/g, '');
    if (digits && (digits.length < 10 || digits.length > 13)) return setError('The leader’s phone should have 10 digits.');
    setSaving(true);
    setError('');
    try {
      const r = await fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ date, ...form }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error);
      setCrew(d.crew);
      onDone(d.crew ? 'Leader and bus saved' : 'Leader and bus removed');
      close();
    } catch (err: any) {
      setError(err.message && err.message !== 'Failed to fetch' ? err.message : 'Not saved. Check your internet and try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className={s.crew} aria-label="Trip leader and bus">
      <span className={s.mark} data-tint="blue"><Bus aria-hidden /></span>
      <div>
        <h2>{crew ? crew.leader_name || crew.leader_phone || crew.bus_number || 'Bus' : 'Leader and bus'}</h2>
        {failed ? <p role="alert">This did not load</p>
          : <p>{crew === undefined ? <span className={s.wait} role="img" aria-label="Loading" /> : crew ? [crew.leader_name && crew.leader_phone, (crew.leader_name || crew.leader_phone) && crew.bus_number, crew.bus_note].filter(Boolean).join(', ') || 'Trip leader' : 'Not added yet, only admins see it'}</p>}
      </div>
      {crew?.leader_phone && <a className={s.icon} href={`tel:${crew.leader_phone}`} aria-label={`Call ${crew.leader_name || 'the leader'}`}><Phone aria-hidden /></a>}
      {failed ? <button type="button" className={`no-min-touch ${s.button}`} onClick={load}>Try again</button>
        : crew !== undefined && <button type="button" className={`no-min-touch ${s.button}`} onClick={edit}>{crew ? <><Pencil aria-hidden />Edit</> : <><Plus aria-hidden />Add</>}</button>}

      {form && (
        <Panel title="Leader and bus" sub={`${shortDate(date)}. Travellers never see this.`} onClose={() => setForm(undefined)}>
          {(close) => (
            <form onSubmit={(e) => save(e, close)} noValidate>
              <div className={s.fields}>
                {FIELDS.map((f) => (
                  <Field key={f.key} label={f.label} type={f.type} maxLength={f.max} value={form[f.key]} hint={f.hint}
                    wrong={f.key === 'leader_phone' && error.includes('phone') ? error : undefined}
                    onChange={(e) => { setForm({ ...form, [f.key]: e.target.value }); setError(''); }} />
                ))}
              </div>
              {error && !error.includes('phone') && <p className={s.problem} role="alert">{error}</p>}
              <div className={s.end}>
                <button type="button" className={s.button} onClick={close} disabled={saving}>Cancel</button>
                <button type="submit" className={`${s.button} ${s.main}`} disabled={saving} aria-busy={saving}>{saving ? 'Saving…' : 'Save'}</button>
              </div>
            </form>
          )}
        </Panel>
      )}
    </section>
  );
}
