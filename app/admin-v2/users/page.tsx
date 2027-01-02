'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { type CSSProperties, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Copy, ExternalLink, LayoutGrid, List, Mail, MessageCircle, Phone, RefreshCw, Search } from 'lucide-react';
import { type Booking, bookingStatus, departureDate, fmtDate, fmtMoney, statusLabel } from '@/lib/admin-bookings';
import { useAdminLive } from '@/components/admin/live/AdminLiveProvider';
import { toneOf, whatsapp } from '@/components/admin-v2/BookingActions';
import { V2 } from '@/components/admin-v2/nav';
import { EXPO, Avatar, Bones, Count, Land, LoadError, PageHead, Pager, Segmented, Sheet, Tag, num, plural } from '@/components/admin-v2/ui';

type Group = 'all' | 'booked' | 'none' | 'google';
type Sort = 'new' | 'old' | 'name' | 'bookings' | 'spent';
const SORTS: Record<Sort, string> = { new: 'Newest first', old: 'Oldest first', name: 'Name', bookings: 'Most bookings', spent: 'Highest spend' };
const JOINED: Record<string, string> = { all: 'Joined any time', '7': 'Joined in 7 days', '30': 'Joined in 30 days', '90': 'Joined in 90 days' };
const SIZE = 24;
const VIEW_KEY = 'gk_admin_v2_users_view';

interface Person { id: string; name: string; email: string; phone: string; photo: string | null; google: boolean; joined: number; verified: boolean; admin: boolean; complete: number; bookings: Booking[]; spent: number }

/** Money received from a booking. Same rule as the classic Users page, so the totals match. */
function spentOn(b: Booking): number {
  const n = (v: unknown) => parseFloat(String(v ?? 0)) || 0;
  const verified = (b.payment_transactions || []).filter((t: any) => t.payment_status === 'verified').reduce((s: number, t: any) => s + n(t.amount), 0);
  if (verified > 0) return verified;
  if (n(b.amount_paid) > 0) return n(b.amount_paid);
  return ['confirmed', 'completed'].includes(b.booking_status) || b.payment_status === 'paid' ? Math.max(0, n(b.final_amount || b.total_price)) : 0;
}

function toPerson(u: any, bookings: Booking[]): Person {
  const name = u.full_name?.trim() || [u.first_name, u.last_name].filter(Boolean).join(' ').trim();
  const phone = String(u.phone || u.phone_number || '').trim();
  const parts = [name, u.email, phone, u.email_verified];
  return {
    id: u.id, name: name || 'Unnamed user', email: u.email || '', phone, photo: u.avatar_url || null, google: !!u.google_linked, joined: Date.parse(u.created_at) || 0,
    verified: !!u.email_verified, admin: u.role === 'admin', complete: (parts.filter(Boolean).length / parts.length) * 100, bookings, spent: bookings.reduce((s, b) => s + spentOn(b), 0),
  };
}

export default function UsersV2() {
  const params = useSearchParams();
  const { toast } = useAdminLive();
  const [people, setPeople] = useState<Person[] | null>(null);
  const [partial, setPartial] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [group, setGroup] = useState<Group>('all');
  const [joined, setJoined] = useState('all');
  const [sort, setSort] = useState<Sort>('new');
  const [view, setView] = useState<'cards' | 'list'>('cards');
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [users, bookings] = await Promise.all([
        fetch('/api/admin/users', { cache: 'no-store' }).then((r) => { if (!r.ok) throw new Error(); return r.json(); }),
        fetch('/api/admin/bookings', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);
      const mine = new Map<string, Booking[]>();
      for (const b of bookings?.bookings || []) if (b.user_id) mine.set(b.user_id, [...(mine.get(b.user_id) || []), b]);
      setPeople((users.users || []).map((u: any) => toPerson(u, mine.get(u.id) || [])));
      setPartial(!bookings); setError('');
    } catch { setError('Users could not be loaded.'); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { try { if (localStorage.getItem(VIEW_KEY) === 'list') setView('list'); } catch { /* storage blocked */ } }, []);
  const linked = params.get('open');
  useEffect(() => setOpenId(linked), [linked]);
  const open = (id: string | null) => { setOpenId(id); window.history.replaceState(null, '', location.pathname + (id ? '?open=' + id : '')); };

  const all = useMemo(() => people || [], [people]);
  const facts = useMemo(() => {
    const month = Date.now() - 30 * 86_400_000;
    const booked = all.filter((p) => p.bookings.length).length, google = all.filter((p) => p.google).length;
    return {
      booked, none: all.length - booked, google, other: all.length - google, week: all.filter((p) => p.joined >= Date.now() - 7 * 86_400_000).length,
      idle: all.filter((p) => p.joined >= month && !p.bookings.length).length, spent: all.reduce((s, p) => s + p.spent, 0),
      top: all.filter((p) => p.spent > 0).sort((a, b) => b.spent - a.spent).slice(0, 5),
    };
  }, [all]);
  const rows = useMemo(() => {
    const text = q.trim().toLowerCase(), digits = /^[+()\d .-]+$/.test(text) ? text.replace(/\D/g, '') : '';
    const since = joined === 'all' ? 0 : Date.now() - Number(joined) * 86_400_000;
    const order: Record<Sort, (a: Person, b: Person) => number> = { new: (a, b) => b.joined - a.joined, old: (a, b) => a.joined - b.joined, name: (a, b) => a.name.localeCompare(b.name), bookings: (a, b) => b.bookings.length - a.bookings.length, spent: (a, b) => b.spent - a.spent };
    return all.filter((p) =>
      (group === 'all' || (group === 'booked' ? p.bookings.length > 0 : group === 'none' ? !p.bookings.length : p.google)) && p.joined >= since &&
      (!text || p.name.toLowerCase().includes(text) || p.email.toLowerCase().includes(text) || (!!digits && p.phone.replace(/\D/g, '').includes(digits))),
    ).sort(order[sort]);
  }, [all, q, group, joined, sort]);
  useEffect(() => setPage(1), [q, group, joined, sort]);
  const at = Math.min(page, Math.max(1, Math.ceil(rows.length / SIZE)));
  const shown = rows.slice((at - 1) * SIZE, at * SIZE);
  const person = all.find((p) => p.id === openId) || null;
  const missing = !!openId && !!people && !loading && !person;
  useEffect(() => { if (missing) toast('That user was not found', 'error'); }, [missing, toast]);
  const reset = () => { setQ(''); setGroup('all'); setJoined('all'); };

  return (
    <>
      <PageHead title="Users" sub={people && <span>{plural(all.length, 'account')}, {num(facts.week)} new this week</span>}>
        <button type="button" className="v2-btn icon" onClick={load} disabled={loading} aria-label="Refresh" title="Refresh"><RefreshCw size={16} className={loading ? 'v2-spin' : ''} /></button>
      </PageHead>
      {error && <LoadError message={error} retry={load} />}
      {partial && <LoadError message="Bookings could not be loaded, so booking counts and spend are missing." retry={load} />}

      {!people ? !error && <Bones rows={8} h={70} /> : (
        <div className="v2-cq"><div className="v2-grid items-start">
          <div className="c8 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="v2-xscroll max-w-full"><Segmented<Group> label="Users" value={group} onChange={setGroup} items={[{ id: 'all', label: 'All', count: all.length }, { id: 'booked', label: 'Booked', count: facts.booked }, { id: 'none', label: 'No booking', count: facts.none }, { id: 'google', label: 'Google', count: facts.google }]} /></div>
              <div className="ml-auto flex gap-1 max-sm:hidden" role="group" aria-label="View">
                {([['cards', 'Cards', LayoutGrid], ['list', 'List', List]] as const).map(([v, l, Icon]) => <button key={v} type="button" className={`v2-btn icon sm ${view === v ? 'ink' : 'ghost'}`} aria-label={l} title={l} aria-pressed={view === v} onClick={() => { setView(v); try { localStorage.setItem(VIEW_KEY, v); } catch { /* ignore */ } }}><Icon size={16} /></button>)}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <label className="v2-search"><span className="sr-only">Search users</span><Search size={16} /><input type="search" className="v2-input" placeholder="Name, email or phone" value={q} onChange={(e) => setQ(e.target.value)} /></label>
              <select aria-label="Joined" className="v2-input v2-round !w-auto max-sm:flex-1" value={joined} onChange={(e) => setJoined(e.target.value)}>{Object.entries(JOINED).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              <select aria-label="Sort" className="v2-input v2-round !w-auto max-sm:flex-1" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>{Object.entries(SORTS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </div>

            <Land className="v2-pane overflow-hidden" label="Users">
              {!rows.length ? <div className="v2-empty"><b>No users found</b><span>Nothing matches your search or filters.</span><button type="button" className="v2-link" onClick={reset}>Clear them</button></div>
                : view === 'cards' ? <ul className="v2-users-grid p-4 max-sm:p-3">{shown.map((p, i) => <li key={p.id} className="grid"><Card p={p} i={i} on={p.id === openId} open={() => open(p.id)} /></li>)}</ul> : (
                  <div className="v2-scroll"><table className="v2-table">
                    <thead><tr><th scope="col">User</th><th scope="col">Phone</th><th scope="col">Joined</th><th scope="col" className="r">Bookings</th><th scope="col" className="r">Spent</th></tr></thead>
                    <tbody>{shown.map((p) => (
                      <tr key={p.id} tabIndex={0} aria-label={p.name} onClick={() => open(p.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(p.id); } }}>
                        <td><span className="flex items-center gap-2.5"><Avatar name={p.name} src={p.photo} /><span><b className="block max-w-[220px] truncate font-semibold">{p.name}</b><small className="v2-faint block max-w-[240px] truncate text-[12px]">{p.email}</small></span></span></td>
                        <td>{p.phone || <span className="v2-faint">None</span>}</td><td className="v2-muted">{fmtDate(p.joined ? new Date(p.joined).toISOString() : null)}</td><td className="r">{num(p.bookings.length)}</td><td className="r font-semibold">{fmtMoney(p.spent)}</td>
                      </tr>
                    ))}</tbody>
                  </table></div>
                )}
              <Pager page={at} size={SIZE} total={rows.length} noun="users" onPage={(n) => { setPage(n); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
            </Land>
          </div>

          <aside className="c4 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
            <Land i={1} className="v2-ocean v2-pad" label="Total spend"><h2 className="v2-h">Received from users</h2><p className="mt-3 text-[34px] font-semibold leading-none tracking-[-.035em]"><Count value={facts.spent} format={fmtMoney} /></p><p className="v2-faint mt-2.5 text-[13px]">{facts.booked ? `${fmtMoney(facts.spent / facts.booked)} for each user who booked` : 'No bookings yet'}</p></Land>
            <Land i={2} className="v2-pane v2-pad" label="Who has booked">
              <h2 className="v2-h mb-4">Who has booked</h2>
              <Split parts={[{ label: 'Booked a trip', n: facts.booked, style: { background: 'var(--v-c1)' }, click: () => setGroup('booked') }, { label: 'Not yet', n: facts.none, cls: 'v2-hatch', click: () => setGroup('none') }]} />
              {facts.idle > 0 && <p className="v2-well mt-4 rounded-[14px] p-3.5 text-[13px]">{plural(facts.idle, 'person', 'people')} joined in the last 30 days and {facts.idle === 1 ? 'has' : 'have'} not booked. <button type="button" className="v2-link !text-[13px]" onClick={() => { setQ(''); setGroup('none'); setJoined('30'); }}>Show them</button></p>}
            </Land>
            <Land i={3} className="v2-pane v2-pad" label="How they sign in">
              <h2 className="v2-h mb-4">How they sign in</h2>
              <Split parts={[{ label: 'Google', n: facts.google, style: { background: 'var(--v-c1)' }, click: () => setGroup('google') }, { label: 'Email only', n: facts.other, style: { background: 'var(--v-c2)' } }]} />
            </Land>
            {facts.top.length > 0 && (
              <Land i={4} className="v2-pane v2-pad" label="Highest spend">
                <h2 className="v2-h mb-1">Highest spend</h2>
                <ol className="v2-list">{facts.top.map((p) => <li key={p.id}><button type="button" className="flex w-full items-center gap-3 py-2.5 text-left" onClick={() => open(p.id)}><Avatar name={p.name} src={p.photo} /><span className="min-w-0 flex-1"><b className="block truncate font-semibold">{p.name}</b><span className="v2-faint block text-[12.5px]">{plural(p.bookings.length, 'booking')}</span></span><b className="font-semibold">{fmtMoney(p.spent)}</b></button></li>)}</ol>
              </Land>
            )}
          </aside>
        </div></div>
      )}
      <Profile p={person} onClose={() => open(null)} />
    </>
  );
}

/** Photo inside a ring that shows how much of the profile is filled in. */
function Ring({ p, size }: { p: Person; size: number }) {
  return (
    <span className="relative grid place-items-center" style={{ width: size, height: size }} title={`Profile ${p.complete}% complete`}>
      <svg viewBox="0 0 60 60" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="30" cy="30" r="28" fill="none" stroke="var(--v-well)" strokeWidth={2.6} />
        <motion.circle cx="30" cy="30" r="28" fill="none" stroke="var(--v-c1)" strokeWidth={2.6} strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: p.complete / 100 }} transition={{ duration: 0.9, ease: EXPO, delay: 0.15 }} />
      </svg>
      <Avatar name={p.name} src={p.photo} size={size * 0.82} />
    </span>
  );
}

function Card({ p, i, on, open }: { p: Person; i: number; on: boolean; open: () => void }) {
  return (
    <motion.button type="button" className="v2-user" data-on={on} onClick={open} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4, delay: Math.min(i, 12) * 0.025 }}>
      <span className="mx-auto"><Ring p={p} size={62} /></span>
      <b className="mt-2.5 block truncate text-[14px] font-semibold">{p.name}</b>
      <span className="v2-faint mt-0.5 block truncate text-[12px]">{p.email || p.phone || 'No contact'}</span>
      <span className="mt-3.5 grid grid-cols-3 gap-1 border-t pt-2.5" style={{ borderColor: 'var(--v-line)' }}>
        {([['Joined', p.joined ? new Date(p.joined).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '–'], ['Bookings', num(p.bookings.length)], ['Spent', p.spent ? fmtShort(p.spent) : '–']] as const).map(([k, v]) => <span key={k} className="min-w-0"><span className="v2-faint block text-[11px]">{k}</span><b className="block truncate text-[12.5px] font-semibold">{v}</b></span>)}
      </span>
    </motion.button>
  );
}
const fmtShort = (n: number) => (n >= 100000 ? `₹${+(n / 100000).toFixed(1)}L` : n >= 1000 ? `₹${+(n / 1000).toFixed(1)}K` : fmtMoney(n));

/** Two shares of one total: a bar with each count under its own start. */
function Split({ parts }: { parts: { label: string; n: number; cls?: string; style?: CSSProperties; click?: () => void }[] }) {
  const total = Math.max(1, parts.reduce((s, p) => s + p.n, 0));
  return (
    <>
      <div className="flex h-9 gap-[3px]" aria-hidden="true">{parts.filter((p) => p.n).map((p) => <motion.span key={p.label} className={`rounded-[11px] ${p.cls || ''}`} style={{ ...p.style, minWidth: 8 }} initial={{ flexGrow: 0.001 }} animate={{ flexGrow: p.n / total }} transition={{ duration: 0.8, ease: EXPO, delay: 0.2 }} />)}</div>
      <div className="mt-3 flex justify-between gap-4">
        {parts.map((p, i) => {
          const body: ReactNode = <><b className="block text-[19px] font-semibold leading-tight">{num(p.n)}</b><span className="v2-muted flex items-center gap-1.5 text-[12.5px]"><i className={`h-2.5 w-2.5 rounded-[3px] ${p.cls || ''}`} style={p.style} />{p.label} · {Math.round((p.n / total) * 100)}%</span></>;
          return p.click ? <button key={p.label} type="button" className={`hover:underline ${i ? 'text-right' : 'text-left'}`} onClick={p.click}>{body}</button> : <div key={p.label} className={i ? 'text-right' : ''}>{body}</div>;
        })}
      </div>
    </>
  );
}

function Profile({ p, onClose }: { p: Person | null; onClose: () => void }) {
  const { toast } = useAdminLive();
  if (!p) return <Sheet open={false} onClose={onClose} title="">{null}</Sheet>;
  const copy = (text: string, what: string) => navigator.clipboard.writeText(text).then(() => toast(what + ' copied'), () => toast('Could not copy', 'error'));
  const line = (label: string, value: string, link: ReactNode) => (
    <li className="flex items-center gap-2 py-2"><span className="min-w-0 flex-1"><span className="v2-faint block text-[12px]">{label}</span><span className="block truncate font-semibold">{value || 'Not added'}</span></span>{value && <>{link}<button type="button" className="v2-btn ghost icon sm" aria-label={`Copy ${label.toLowerCase()}`} title="Copy" onClick={() => copy(value, label)}><Copy size={15} /></button></>}</li>
  );
  const trips = [...p.bookings].sort((a, b) => Date.parse(b.created_at || 0) - Date.parse(a.created_at || 0));
  return (
    <Sheet open onClose={onClose} title={p.name} sub={p.joined ? 'Joined ' + fmtDate(new Date(p.joined).toISOString()) : undefined} footer={<Link href={'/admin/users/' + p.id} className="v2-btn ink">Full profile<ExternalLink size={15} /></Link>}>
      <div className="flex items-center gap-4">
        <Ring p={p} size={78} />
        <div className="flex flex-wrap gap-1.5">{p.admin && <Tag tone="info">Admin</Tag>}{p.google && <Tag>Google sign-in</Tag>}<Tag tone={p.verified ? 'good' : 'warn'}>{p.verified ? 'Email verified' : 'Email not verified'}</Tag></div>
      </div>
      <div className="v2-well grid grid-cols-2 rounded-[16px] p-4"><div><span className="v2-muted block text-[12px] font-semibold">Bookings</span><b className="text-[20px] font-semibold">{num(p.bookings.length)}</b></div><div><span className="v2-muted block text-[12px] font-semibold">Spent</span><b className="text-[20px] font-semibold">{fmtMoney(p.spent)}</b></div></div>
      <ul className="v2-list">
        {line('Phone', p.phone, <><a className="v2-btn icon sm" href={'tel:' + p.phone} aria-label="Call" title="Call"><Phone size={15} /></a><a className="v2-btn icon sm" href={whatsapp(p.phone)} target="_blank" rel="noreferrer" aria-label="WhatsApp" title="WhatsApp"><MessageCircle size={15} /></a></>)}
        {line('Email', p.email, <a className="v2-btn icon sm" href={'mailto:' + p.email} aria-label="Email" title="Email"><Mail size={15} /></a>)}
      </ul>
      <section><h3 className="v2-h mb-1">Bookings</h3>
        {!trips.length && <p className="v2-muted text-[13px]">No bookings yet.</p>}
        <ul className="v2-list">{trips.map((b) => { const s = bookingStatus(b); return <li key={b.id}><Link href={`${V2}/bookings?open=${b.id}`} className="flex items-center gap-3 py-2.5 hover:underline"><span className="min-w-0 flex-1"><b className="block truncate font-semibold">{b.trips?.title || 'Trip'}</b><span className="v2-faint block text-[12.5px]">{fmtDate(departureDate(b))} · {fmtMoney(spentOn(b))}</span></span><Tag tone={toneOf(s)}>{statusLabel(s, 'booking')}</Tag></Link></li>; })}</ul>
      </section>
    </Sheet>
  );
}
