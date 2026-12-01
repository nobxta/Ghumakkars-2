'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Copy, ExternalLink, Link2, MessageCircle, Mail, Plus, RefreshCcw, Search, Send, XCircle, CheckCircle2, MoreVertical } from 'lucide-react';
import { Bone } from '@/components/ui/Skeleton';
import { ui, Badge, CardTitle, CardState, Modal, Segmented, Field, fmtINR, fmtUnix, type Tone } from './ui';
import LinkDetailsModal from './LinkDetailsModal';

interface PLink {
  id: string;
  short_url: string;
  amount: number;
  amount_paid: number;
  status: string;
  description: string | null;
  customer: { name?: string; email?: string; contact?: string };
  created_at: number;
  expire_by: number | null;
  booking_id: string | null;
  booking_trip: string | null;
  ours: boolean;
}

interface Candidate {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  trip: string | null;
  departure: string | null;
  status: string;
  remaining: number;
}

type View = 'all' | 'unpaid' | 'paid' | 'closed';

const STATUS: Record<string, { label: string; tone: Tone }> = {
  created: { label: 'Unpaid', tone: 'amber' },
  issued: { label: 'Unpaid', tone: 'amber' },
  partially_paid: { label: 'Part paid', tone: 'blue' },
  paid: { label: 'Paid', tone: 'green' },
  cancelled: { label: 'Cancelled', tone: 'gray' },
  expired: { label: 'Expired', tone: 'gray' },
};
const statusOf = (s: string) => STATUS[s] || { label: s, tone: 'gray' as Tone };
const who = (l: PLink) => l.customer?.name || l.customer?.contact || l.customer?.email || 'Made in Razorpay';
const isOpen = (s: string) => ['created', 'issued', 'partially_paid'].includes(s);

const waHref = (contact: string | undefined, text: string) => {
  const d = String(contact || '').replace(/\D/g, '');
  const num = d.length === 10 ? `91${d}` : d;
  return `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
};
const waText = (l: { short_url: string; amount: number; amount_paid?: number; booking_trip?: string | null; customer?: { name?: string } }) =>
  `Hi${l.customer?.name ? ` ${l.customer.name.split(' ')[0]}` : ''}, here is the link to pay the balance of ${fmtINR(l.amount - (l.amount_paid || 0))}${l.booking_trip ? ` for ${l.booking_trip}` : ''}: ${l.short_url}`;

export default function PaymentLinksPanel() {
  const [links, setLinks] = useState<PLink[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [view, setView] = useState<View>('all');
  const [q, setQ] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [menu, setMenu] = useState<string | null>(null);
  const [menuUp, setMenuUp] = useState(false);
  const [cancelling, setCancelling] = useState<PLink | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const r = await fetch('/api/admin/razorpay/payment-links', { cache: 'no-store' });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Could not load payment links');
      setLinks(j.links || []);
      setCandidates(j.candidates || []);
      if (j.recorded > 0) setToast({ type: 'success', msg: `${j.recorded} paid link${j.recorded > 1 ? 's' : ''} recorded on the booking` });
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  // Close the row menu on any outside click.
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [menu]);

  const counts = useMemo(() => ({
    all: links.length,
    unpaid: links.filter((l) => isOpen(l.status)).length,
    paid: links.filter((l) => l.status === 'paid').length,
    closed: links.filter((l) => ['cancelled', 'expired'].includes(l.status)).length,
  }), [links]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return links.filter((l) => {
      if (view === 'unpaid' && !isOpen(l.status)) return false;
      if (view === 'paid' && l.status !== 'paid') return false;
      if (view === 'closed' && !['cancelled', 'expired'].includes(l.status)) return false;
      if (!s) return true;
      return [l.customer?.name, l.customer?.email, l.customer?.contact, l.booking_trip, l.id, l.description]
        .some((v) => String(v || '').toLowerCase().includes(s));
    });
  }, [links, view, q]);

  const outstanding = links.filter((l) => isOpen(l.status)).reduce((s, l) => s + (l.amount - l.amount_paid), 0);
  const collected = links.reduce((s, l) => s + l.amount_paid, 0);

  const copy = (url: string) => {
    navigator.clipboard?.writeText(url);
    setToast({ type: 'success', msg: 'Link copied' });
  };

  const act = async (l: PLink, body: Record<string, string>) => {
    setBusy(true);
    try {
      const r = await fetch(`/api/admin/razorpay/payment-links/${l.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Failed');
      setToast({ type: 'success', msg: j.message || 'Done' });
      if (body.action === 'cancel') { setCancelling(null); load(); }
    } catch (e: any) {
      setToast({ type: 'error', msg: e.message });
    } finally {
      setBusy(false);
    }
  };

  const RowMenu = ({ l }: { l: PLink }) => (
    <div className="relative" onClick={(e) => e.stopPropagation()}>
      <button
        onClick={(e) => {
          // Open upward when the row is near the bottom of the screen.
          setMenuUp(window.innerHeight - e.currentTarget.getBoundingClientRect().bottom < 260);
          setMenu(menu === l.id ? null : l.id);
        }}
        className="rounded-md p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
        aria-label="More actions" aria-expanded={menu === l.id}
      >
        <MoreVertical className="h-4 w-4" />
      </button>
      {menu === l.id && (
        <div className={`absolute right-0 z-20 w-52 ${menuUp ? 'bottom-full mb-1' : 'top-full mt-1'} overflow-hidden rounded-lg border border-gray-200 bg-white py-1 text-sm shadow-lg`}>
          <a href={l.short_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 px-3 py-2 text-gray-700 hover:bg-gray-50">
            <ExternalLink className="h-4 w-4" /> Open link
          </a>
          <a href={`https://dashboard.razorpay.com/app/paymentlinks/${l.id}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 px-3 py-2 text-gray-700 hover:bg-gray-50">
            <ExternalLink className="h-4 w-4" /> View in Razorpay
          </a>
          {l.booking_id && (
            <Link href={`/admin/bookings/${l.booking_id}`} className="flex items-center gap-2 px-3 py-2 text-gray-700 hover:bg-gray-50">
              <Link2 className="h-4 w-4" /> Open booking
            </Link>
          )}
          {isOpen(l.status) && (
            <>
              {l.customer?.contact && (
                <button disabled={busy} onClick={() => { setMenu(null); act(l, { action: 'notify', medium: 'sms' }); }} className="flex w-full items-center gap-2 px-3 py-2 text-left text-gray-700 hover:bg-gray-50">
                  <Send className="h-4 w-4" /> Resend by SMS
                </button>
              )}
              {l.customer?.email && (
                <button disabled={busy} onClick={() => { setMenu(null); act(l, { action: 'notify', medium: 'email' }); }} className="flex w-full items-center gap-2 px-3 py-2 text-left text-gray-700 hover:bg-gray-50">
                  <Mail className="h-4 w-4" /> Resend by email
                </button>
              )}
              <div className="my-1 border-t border-gray-100" />
              <button onClick={() => { setMenu(null); setCancelling(l); }} className="flex w-full items-center gap-2 px-3 py-2 text-left text-red-600 hover:bg-red-50">
                <XCircle className="h-4 w-4" /> Cancel link
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );

  const QuickActions = ({ l }: { l: PLink }) => (
    <div className="flex items-center justify-end gap-1">
      {isOpen(l.status) && (
        <>
          <button onClick={(e) => { e.stopPropagation(); copy(l.short_url); }} className="rounded-md p-1.5 text-gray-500 hover:bg-purple-50 hover:text-purple-700" aria-label="Copy link" title="Copy link">
            <Copy className="h-4 w-4" />
          </button>
          {l.customer?.contact && (
            <a href={waHref(l.customer.contact, waText(l))} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}
               className="rounded-md p-1.5 text-gray-500 hover:bg-emerald-50 hover:text-emerald-700" aria-label="Send on WhatsApp" title="Send on WhatsApp">
              <MessageCircle className="h-4 w-4" />
            </a>
          )}
        </>
      )}
      <RowMenu l={l} />
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Headline numbers */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {([
          { k: 'Waiting to be paid', to: 'unpaid', v: fmtINR(outstanding), n: `${counts.unpaid} open link${counts.unpaid === 1 ? '' : 's'}` },
          { k: 'Collected by links', to: 'paid', v: fmtINR(collected), n: `${counts.paid} paid` },
          { k: 'Balance due', to: null, v: `${candidates.length} booking${candidates.length === 1 ? '' : 's'}`, n: `${fmtINR(candidates.reduce((s, c) => s + c.remaining, 0))} to collect` },
          { k: 'Expired / cancelled', to: 'closed', v: String(counts.closed), n: 'Not paid' },
        ] as { k: string; to: View | null; v: string; n: string }[]).map((c) => {
          const body = (
            <>
              <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-gray-500 truncate">{c.k}</p>
              <p className="mt-1 text-lg sm:text-xl font-semibold tabular-nums text-gray-900 truncate">{loading ? '—' : c.v}</p>
              <p className="mt-0.5 text-xs text-gray-500 truncate">{loading ? ' ' : c.n}</p>
            </>
          );
          // Cards that match a filter work as shortcuts to it.
          return c.to ? (
            <button
              key={c.k} type="button" aria-pressed={view === c.to}
              onClick={() => setView(view === c.to ? 'all' : (c.to as View))}
              className={`${ui.card} px-4 py-3.5 min-w-0 text-left transition hover:border-purple-300 hover:shadow-sm focus:outline-none focus-visible:ring-4 focus-visible:ring-purple-500/15 ${view === c.to ? 'border-purple-400 ring-1 ring-purple-400' : ''}`}
            >
              {body}
            </button>
          ) : (
            <div key={c.k} className={`${ui.card} px-4 py-3.5 min-w-0`}>{body}</div>
          );
        })}
      </div>

      <div className={`${ui.card} overflow-visible`}>
        <div className={ui.cardHeader}>
          <CardTitle title="Payment links" count={links.length} sub="Send a link to collect a booking's balance. Paid links update the booking automatically." />
          <div className="flex w-full sm:w-auto gap-2">
            <button onClick={load} className={`${ui.btn} flex-1 sm:flex-none`} disabled={loading}>
              <RefreshCcw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
            <button onClick={() => setCreateOpen(true)} className={`${ui.btnPrimary} flex-1 sm:flex-none`}>
              <Plus className="h-4 w-4" /> Create link
            </button>
          </div>
        </div>

        <div className={ui.toolbar}>
          <Field label="Search" grow>
            <div className="relative">
              <Search className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, phone, trip, link id" className={`${ui.input} w-full pl-9`} />
            </div>
          </Field>
          <div className="w-full sm:w-auto">
            <Segmented<View> value={view} onChange={setView} items={[
              { value: 'all', label: 'All', count: counts.all },
              { value: 'unpaid', label: 'Unpaid', count: counts.unpaid },
              { value: 'paid', label: 'Paid', count: counts.paid },
              { value: 'closed', label: 'Closed', count: counts.closed },
            ]} />
          </div>
        </div>

        {loading ? (
          <div className="divide-y divide-gray-100">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center justify-between gap-4 px-4 py-4">
                <div className="space-y-2"><Bone className="h-3.5 w-40" /><Bone className="h-3 w-28" tone="soft" /></div>
                <Bone className="h-5 w-16 rounded-full" tone="soft" />
              </div>
            ))}
          </div>
        ) : error ? (
          <CardState icon={<XCircle className="h-5 w-5" />} title="Couldn't load payment links" sub={error} action={<button onClick={load} className={ui.btn}>Try again</button>} />
        ) : shown.length === 0 ? (
          <CardState
            icon={<Link2 className="h-5 w-5" />}
            title={links.length === 0 ? 'No payment links yet' : 'Nothing matches'}
            sub={links.length === 0 ? 'Create a link for a seat-locked booking and send it on WhatsApp, SMS or email.' : 'Try another filter or search.'}
            action={links.length === 0 ? <button onClick={() => setCreateOpen(true)} className={ui.btnPrimary}><Plus className="h-4 w-4" /> Create link</button> : undefined}
          />
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden lg:block">
              <table className={ui.table}>
                <thead className={ui.thead}>
                  <tr>
                    <th className={ui.th}>Customer</th>
                    <th className={`${ui.th} text-right`}>Amount</th>
                    <th className={ui.th}>Status</th>
                    <th className={`${ui.th} hidden xl:table-cell`}>Created</th>
                    <th className={ui.th}>Expires</th>
                    <th className={ui.th}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((l) => {
                    const st = statusOf(l.status);
                    return (
                      <tr key={l.id} className={`${ui.tr} cursor-pointer`} onClick={() => setViewing(l.id)}>
                        <td className={ui.td}>
                          <p className="font-medium text-gray-900 truncate max-w-[16rem]">{who(l)}</p>
                          <p className="text-xs text-gray-500 truncate max-w-[16rem]">{l.booking_trip || l.description || l.customer?.contact || '—'}</p>
                        </td>
                        <td className={ui.num}>
                          <span className="font-semibold text-gray-900">{fmtINR(l.amount)}</span>
                          {l.status === 'partially_paid' && <span className="block text-xs text-gray-500">{fmtINR(l.amount_paid)} paid</span>}
                        </td>
                        <td className={ui.td}><Badge tone={st.tone}>{st.label}</Badge></td>
                        <td className={`${ui.td} hidden xl:table-cell whitespace-nowrap text-gray-600`}>{fmtUnix(l.created_at)}</td>
                        <td className={`${ui.td} whitespace-nowrap text-gray-600`}>{isOpen(l.status) ? fmtUnix(l.expire_by, false) : '—'}</td>
                        <td className={`${ui.td} w-px`}><QuickActions l={l} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Phone / small tablet list */}
            <ul className="lg:hidden divide-y divide-gray-100">
              {shown.map((l) => {
                const st = statusOf(l.status);
                return (
                  <li key={l.id} className="cursor-pointer px-4 py-3.5 hover:bg-purple-50/40" onClick={() => setViewing(l.id)}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-gray-900">{who(l)}</p>
                        <p className="truncate text-xs text-gray-500">{l.booking_trip || l.description || '—'}</p>
                      </div>
                      <p className="flex-shrink-0 text-sm font-semibold tabular-nums text-gray-900">{fmtINR(l.amount)}</p>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <Badge tone={st.tone}>{st.label}</Badge>
                        <span className="truncate text-xs text-gray-500">{fmtUnix(l.created_at, false)}</span>
                      </div>
                      <QuickActions l={l} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>

      <LinkDetailsModal
        id={viewing}
        onClose={() => setViewing(null)}
        onCopy={copy}
        onCancel={(l) => { setViewing(null); setCancelling(links.find((x) => x.id === l.id) || null); }}
        whatsappHref={(l) => (l.customer?.contact ? waHref(l.customer.contact, waText(l)) : null)}
      />

      <CreateLinkModal
        open={createOpen}
        candidates={candidates}
        onClose={() => setCreateOpen(false)}
        onCreated={() => load()}
        onToast={setToast}
      />

      <Modal
        open={!!cancelling}
        onClose={() => setCancelling(null)}
        size="sm"
        title="Cancel this payment link?"
        sub="The customer won't be able to pay with it any more. This can't be undone."
        footer={
          <>
            <button onClick={() => setCancelling(null)} className={ui.btn}>Keep link</button>
            <button disabled={busy} onClick={() => cancelling && act(cancelling, { action: 'cancel' })}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60">
              {busy ? 'Cancelling…' : 'Cancel link'}
            </button>
          </>
        }
      >
        {cancelling && (
          <div className="rounded-lg bg-gray-50 px-3 py-2.5 text-sm">
            <p className="font-medium text-gray-900">{who(cancelling)} · {fmtINR(cancelling.amount)}</p>
            <p className="mt-0.5 break-all text-xs text-gray-500">{cancelling.short_url}</p>
          </div>
        )}
      </Modal>

      {toast && (
        <div role="status" className={`fixed left-1/2 top-20 z-[70] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-xl px-4 py-3 text-sm font-semibold shadow-lg ${toast.type === 'success' ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'}`}>
          {toast.msg}
        </div>
      )}
    </div>
  );
}

type Mode = 'booking' | 'custom';
const label = 'text-[11px] font-medium uppercase tracking-[0.06em] text-gray-500';
const isPhone = (v: string) => /^[6-9]\d{9}$/.test(v.replace(/\D/g, '').slice(-10)) && v.replace(/\D/g, '').length >= 10;
const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

function CreateLinkModal({ open, candidates, onClose, onCreated, onToast }: {
  open: boolean;
  candidates: Candidate[];
  onClose: () => void;
  onCreated: () => void;
  onToast: (t: { type: 'success' | 'error'; msg: string }) => void;
}) {
  const [mode, setMode] = useState<Mode>('booking');
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<Candidate | null>(null);
  // Custom link fields
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cFor, setCFor] = useState('');

  const [amount, setAmount] = useState('');
  const [expiry, setExpiry] = useState('7');
  const [sms, setSms] = useState(true);
  const [email, setEmail] = useState(true);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{ short_url: string; amount: number; name: string; phone: string | null; trip: string | null } | null>(null);

  useEffect(() => {
    if (!open) return;
    setMode('booking'); setSearch(''); setPicked(null);
    setCName(''); setCPhone(''); setCEmail(''); setCFor('');
    setAmount(''); setExpiry('7'); setSms(true); setEmail(true); setCreated(null);
  }, [open]);

  const switchMode = (m: Mode) => { setMode(m); setAmount(m === 'booking' && picked ? String(picked.remaining) : ''); };

  const list = useMemo(() => {
    const s = search.trim().toLowerCase();
    return candidates
      .filter((c) => !s || [c.name, c.phone, c.email, c.trip].some((v) => String(v || '').toLowerCase().includes(s)))
      .slice(0, 50);
  }, [candidates, search]);

  const pick = (c: Candidate) => { setPicked(c); setAmount(String(c.remaining)); };
  const amt = Number(amount);
  const amountOk = Number.isFinite(amt) && amt >= 1;

  // Custom link checks (shown as the admin types)
  const phoneOk = !cPhone.trim() || isPhone(cPhone);
  const emailOk = !cEmail.trim() || isEmail(cEmail);
  const hasContact = (!!cPhone.trim() && phoneOk) || (!!cEmail.trim() && emailOk);
  const customValid = !!cName.trim() && phoneOk && emailOk && hasContact && cFor.trim().length >= 3 && amountOk && amt <= 500000;

  const valid = mode === 'booking' ? !!picked && amountOk && amt <= picked.remaining : customValid;
  const smsTo = mode === 'booking' ? picked?.phone || '' : (phoneOk ? cPhone.trim() : '');
  const emailTo = mode === 'booking' ? picked?.email || '' : (emailOk ? cEmail.trim() : '');

  const submit = async () => {
    if (!valid) return;
    setBusy(true);
    try {
      const payload = mode === 'booking'
        ? { bookingId: picked!.id, amount: amt, expiryDays: Number(expiry), sms, email }
        : { custom: true, name: cName.trim(), phone: cPhone.trim(), emailAddress: cEmail.trim(), description: cFor.trim(), amount: amt, expiryDays: Number(expiry), sms, email };
      const r = await fetch('/api/admin/razorpay/payment-links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Could not create the link');
      setCreated({
        short_url: j.link.short_url,
        amount: j.link.amount,
        name: mode === 'booking' ? picked!.name || 'the customer' : cName.trim(),
        phone: smsTo || null,
        trip: mode === 'booking' ? picked!.trip : null,
      });
      onCreated();
    } catch (e: any) {
      onToast({ type: 'error', msg: e.message });
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    const text = mode === 'custom'
      ? `Hi ${created.name.split(' ')[0]}, here is the link to pay ${fmtINR(created.amount)} for ${cFor.trim()}: ${created.short_url}`
      : waText({ short_url: created.short_url, amount: created.amount, booking_trip: created.trip, customer: { name: created.name } });
    const sent = (sms && !!smsTo) || (email && !!emailTo);
    return (
      <Modal open={open} onClose={onClose} size="sm" title="Payment link created"
        footer={<button onClick={onClose} className={ui.btnPrimary}>Done</button>}>
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-xl bg-emerald-50 px-3 py-3 text-emerald-800">
            <CheckCircle2 className="h-5 w-5 flex-shrink-0" />
            <p className="text-sm"><strong>{fmtINR(created.amount)}</strong> for {created.name}{sent ? '. Razorpay is sending it to them too.' : '.'}</p>
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2">
            <span className="min-w-0 flex-1 truncate font-mono text-xs text-gray-700">{created.short_url}</span>
            <button onClick={() => { navigator.clipboard?.writeText(created.short_url); onToast({ type: 'success', msg: 'Link copied' }); }} className={ui.btn}>
              <Copy className="h-4 w-4" /> Copy
            </button>
          </div>
          {created.phone && (
            <a href={waHref(created.phone, text)} target="_blank" rel="noopener noreferrer"
               className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 text-sm font-medium text-white hover:bg-emerald-700">
              <MessageCircle className="h-4 w-4" /> Send on WhatsApp
            </a>
          )}
          {mode === 'custom' && (
            <p className="text-xs text-gray-500">This link isn't tied to a booking. When it's paid, add the money to a booking yourself if it belongs to one.</p>
          )}
        </div>
      </Modal>
    );
  }

  const showForm = mode === 'custom' || !!picked;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create payment link"
      sub={mode === 'booking'
        ? "Collect a booking's balance online. The booking updates itself when it's paid."
        : 'Any amount, for anyone. Not tied to a booking.'}
      footer={
        <>
          <button onClick={onClose} className={ui.btn}>Cancel</button>
          <button onClick={submit} disabled={!valid || busy} className={ui.btnPrimary}>
            {busy ? 'Creating…' : `Create link${valid ? ` for ${fmtINR(amt)}` : ''}`}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Segmented<Mode> value={mode} onChange={switchMode} items={[
          { value: 'booking', label: 'Booking balance' },
          { value: 'custom', label: 'Custom link' },
        ]} />

        {mode === 'booking' && !picked && (
          <div className="space-y-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, phone or trip" className={`${ui.input} w-full pl-9`} />
            </div>
            {candidates.length === 0 ? (
              <div className="py-6 text-center text-sm text-gray-500">
                <p>No bookings have a balance left to pay.</p>
                <button onClick={() => switchMode('custom')} className={`${ui.link} mt-1`}>Create a custom link instead</button>
              </div>
            ) : list.length === 0 ? (
              <p className="py-6 text-center text-sm text-gray-500">No booking matches “{search}”.</p>
            ) : (
              <ul className="max-h-[45dvh] divide-y divide-gray-100 overflow-y-auto rounded-lg border border-gray-200">
                {list.map((c) => (
                  <li key={c.id}>
                    <button onClick={() => pick(c)} className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-purple-50/50">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-gray-900">{c.name || '—'}</p>
                        <p className="truncate text-xs text-gray-500">{c.trip || '—'}{c.departure ? ` · ${new Date(c.departure).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : ''}</p>
                      </div>
                      <span className="flex-shrink-0 text-sm font-semibold tabular-nums text-gray-900">{fmtINR(c.remaining)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {mode === 'booking' && picked && (
          <div className="flex items-start justify-between gap-3 rounded-xl border border-purple-200 bg-purple-50/60 px-3 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-gray-900">{picked.name || '—'}</p>
              <p className="truncate text-xs text-gray-600">{picked.trip || '—'}</p>
              <p className="mt-1 text-xs text-gray-600">Balance due <strong className="tabular-nums text-gray-900">{fmtINR(picked.remaining)}</strong></p>
            </div>
            <button onClick={() => setPicked(null)} className={`${ui.link} flex-shrink-0 text-sm`}>Change</button>
          </div>
        )}

        {mode === 'custom' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className={label}>Customer name *</span>
              <input value={cName} onChange={(e) => setCName(e.target.value)} maxLength={100} placeholder="Full name" className={`${ui.input} mt-1 w-full`} />
            </label>
            <label className="block">
              <span className={label}>Mobile</span>
              <input type="tel" inputMode="tel" value={cPhone} onChange={(e) => setCPhone(e.target.value)} placeholder="10-digit number" className={`${ui.input} mt-1 w-full ${!phoneOk ? 'border-red-400' : ''}`} />
              {!phoneOk && <span className="mt-1 block text-xs text-red-600">Enter a valid 10-digit mobile number.</span>}
            </label>
            <label className="block">
              <span className={label}>Email</span>
              <input type="email" inputMode="email" value={cEmail} onChange={(e) => setCEmail(e.target.value)} placeholder="name@example.com" className={`${ui.input} mt-1 w-full ${!emailOk ? 'border-red-400' : ''}`} />
              {!emailOk && <span className="mt-1 block text-xs text-red-600">Enter a valid email.</span>}
            </label>
            {!hasContact && phoneOk && emailOk && (cName || cFor) && (
              <p className="text-xs text-amber-700 sm:col-span-2">Add a mobile number or an email.</p>
            )}
            <label className="block sm:col-span-2">
              <span className={label}>What is it for? *</span>
              <textarea rows={2} value={cFor} onChange={(e) => setCFor(e.target.value)} maxLength={500} placeholder="e.g. Extra room for Manali trip, 4 Dec" className={`${ui.input} mt-1 h-auto w-full py-2`} />
              <span className="mt-1 block text-xs text-gray-500">The customer sees this on the payment page.</span>
            </label>
          </div>
        )}

        {showForm && (
          <>
            <label className="block">
              <span className={label}>Amount (₹){mode === 'custom' ? ' *' : ''}</span>
              <div className="mt-1 flex gap-2">
                <input type="number" inputMode="decimal" min={1} max={mode === 'booking' ? picked?.remaining : 500000} value={amount}
                       onChange={(e) => setAmount(e.target.value)} placeholder="0" className={`${ui.input} w-full`} />
                {mode === 'booking' && picked && (
                  <button type="button" onClick={() => setAmount(String(picked.remaining))} className={`${ui.btn} flex-shrink-0`}>Full balance</button>
                )}
              </div>
              {amount !== '' && mode === 'booking' && picked && !(amountOk && amt <= picked.remaining) && (
                <span className="mt-1 block text-xs text-red-600">Enter ₹1 to {fmtINR(picked.remaining)}.</span>
              )}
              {amount !== '' && mode === 'custom' && !(amountOk && amt <= 500000) && (
                <span className="mt-1 block text-xs text-red-600">Enter ₹1 to ₹5,00,000.</span>
              )}
            </label>

            <label className="block">
              <span className={label}>Link expires in</span>
              <select value={expiry} onChange={(e) => setExpiry(e.target.value)} className={`${ui.input} mt-1 w-full`}>
                {[1, 3, 7, 15, 30].map((d) => <option key={d} value={d}>{d} day{d > 1 ? 's' : ''}</option>)}
              </select>
            </label>

            <fieldset>
              <legend className={label}>Razorpay also sends it by</legend>
              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
                <label className={`flex min-w-0 items-center gap-2 text-sm ${smsTo ? 'text-gray-700' : 'text-gray-400'}`}>
                  <input type="checkbox" checked={sms && !!smsTo} disabled={!smsTo} onChange={(e) => setSms(e.target.checked)} className="h-4 w-4 flex-shrink-0 accent-purple-700" />
                  <span className="min-w-0 truncate">SMS{smsTo ? ` (${smsTo})` : ' (no mobile)'}</span>
                </label>
                <label className={`flex min-w-0 items-center gap-2 text-sm ${emailTo ? 'text-gray-700' : 'text-gray-400'}`}>
                  <input type="checkbox" checked={email && !!emailTo} disabled={!emailTo} onChange={(e) => setEmail(e.target.checked)} className="h-4 w-4 flex-shrink-0 accent-purple-700" />
                  <span className="min-w-0 truncate">Email{emailTo ? ` (${emailTo})` : ' (no email)'}</span>
                </label>
              </div>
              <p className="mt-2 text-xs text-gray-500">You can also copy it or send it on WhatsApp after it's created.</p>
            </fieldset>
          </>
        )}
      </div>
    </Modal>
  );
}
