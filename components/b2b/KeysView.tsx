'use client';

import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { ApiKey } from '@/lib/b2b/keys';
import { day } from '@/lib/b2b/money';
import Ask from './Ask';
import CopyButton from './CopyButton';
import { useSave } from './useSave';
import s from './b2b.module.css';

export default function KeysView({ initial, max }: { initial: ApiKey[]; max: number }) {
  const [keys, setKeys] = useState(initial);
  const [name, setName] = useState('');
  const [fresh, setFresh] = useState<{ id: string; name: string; key: string } | null>(null);
  const [asked, setAsked] = useState<ApiKey | null>(null);
  const { busy, error, save } = useSave();

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const data = await save('new', 'POST', '/api/b2b/keys', { name });
    if (!data) return;
    setFresh({ id: data.row.id, name: data.row.name, key: data.key });
    setKeys((k) => [data.row, ...k]);
    setName('');
  };

  const remove = async (key: ApiKey) => {
    if (!(await save(key.id, 'DELETE', `/api/b2b/keys?id=${key.id}`))) return;
    setAsked(null);
    setKeys((all) => all.filter((k) => k.id !== key.id));
    if (fresh?.id === key.id) setFresh(null);
  };

  return (
    <div className={`${s.card} ${s.keys}`}>
      {fresh && (
        <div className={s.newkey} role="status">
          <b>Your key “{fresh.name}” is ready</b>
          <p>Copy it now and keep it on your server. We can’t show it again.</p>
          <div><code>{fresh.key}</code><CopyButton text={fresh.key} label="Copy key" className="btn btn-secondary" /></div>
        </div>
      )}

      {keys.length > 0 && (
        <ul>
          {keys.map((k) => (
            <li key={k.id}>
              <div>
                <b>{k.name}</b>
                <small>Made {day(k.created_at)}</small>
              </div>
              <code aria-label={`Ends in ${k.last4}`}>gk_live_<i aria-hidden>••••••</i>{k.last4}</code>
              <span className={`${s.status} ${k.last_used_at ? s.confirmed : ''}`}>{k.last_used_at ? `Used ${day(k.last_used_at)}` : 'Not used yet'}</span>
              <button type="button" onClick={() => setAsked(k)} disabled={!!busy} className="btn btn-danger btn-icon" aria-label={`Delete ${k.name}`} title="Delete"><Trash2 aria-hidden /></button>
            </li>
          ))}
        </ul>
      )}

      {keys.length < max ? (
        <form onSubmit={create}>
          <label className="field-label" htmlFor="key-name">{keys.length ? 'Name of a new key' : 'Name of your first key'}</label>
          <div>
            <input id="key-name" className="field" value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} autoComplete="off" placeholder="Such as Website" />
            <button type="submit" disabled={!!busy} className="btn btn-primary">{busy === 'new' ? 'Creating…' : 'Create key'}</button>
          </div>
          {error && !asked && <p role="alert" className={s.problem}>{error}</p>}
        </form>
      ) : <p className={s.limit}>You have {max} keys, which is the most. Delete one to make another.</p>}

      {asked && (
        <Ask title={`Delete “${asked.name}”?`} text="Any website or app that uses this key stops working at once. This can’t be undone."
          yes="Delete key" wait="Deleting…" busy={!!busy} error={error} onYes={() => remove(asked)} onNo={() => setAsked(null)} />
      )}
    </div>
  );
}
