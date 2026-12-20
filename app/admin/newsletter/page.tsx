'use client';

import { ValuePlaceholder } from '@/components/admin/SkeletonParts';
import { NewsletterSkeleton } from '@/components/admin/PageSkeletons';
import { AdminPageReveal } from '@/components/admin/AdminPageReveal';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Mail, Search, Copy, Download, Check, Trash2, UserCheck } from 'lucide-react';

interface Subscriber {
  id: string;
  email: string;
  status: 'subscribed' | 'unsubscribed';
  source: string;
  user_id: string | null;
  subscribed_at: string;
  unsubscribed_at: string | null;
  created_at: string;
}

type Filter = 'subscribed' | 'unsubscribed' | 'all';

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

export default function AdminNewsletterPage() {
  const [subscribers, setSubscribers] = useState<Subscriber[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('subscribed');
  const [copied, setCopied] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/newsletter', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not load subscribers.');
      setSubscribers(data.subscribers || []);
      setError('');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(() => {
    const subscribed = subscribers.filter((s) => s.status === 'subscribed').length;
    return { all: subscribers.length, subscribed, unsubscribed: subscribers.length - subscribed };
  }, [subscribers]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subscribers.filter(
      (s) => (filter === 'all' || s.status === filter) && (!q || s.email.includes(q) || s.source.toLowerCase().includes(q)),
    );
  }, [subscribers, filter, search]);

  const copyEmails = async () => {
    await navigator.clipboard.writeText(visible.map((s) => s.email).join(', '));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const exportCsv = () => {
    const rows = [['email', 'status', 'source', 'signed_up', 'has_account']];
    visible.forEach((s) => rows.push([s.email, s.status, s.source, s.created_at, s.user_id ? 'yes' : 'no']));
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `newsletter-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const toggleStatus = async (s: Subscriber) => {
    setBusyId(s.id);
    const res = await fetch('/api/admin/newsletter', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: s.id, status: s.status === 'subscribed' ? 'unsubscribed' : 'subscribed' }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) setSubscribers((prev) => prev.map((x) => (x.id === s.id ? data.subscriber : x)));
    else alert(data.error || 'Could not update.');
    setBusyId(null);
  };

  const remove = async (s: Subscriber) => {
    if (!confirm(`Permanently remove ${s.email} from the list? This can't be undone.`)) return;
    setBusyId(s.id);
    const res = await fetch(`/api/admin/newsletter?id=${encodeURIComponent(s.id)}`, { method: 'DELETE' });
    if (res.ok) setSubscribers((prev) => prev.filter((x) => x.id !== s.id));
    else alert('Could not remove.');
    setBusyId(null);
  };


  const chip = (key: Filter, label: string) => (
    <button
      key={key}
      type="button"
      onClick={() => setFilter(key)}
      className={`h-9 rounded-full border px-3.5 text-sm font-medium transition ${
        filter === key ? 'border-[#8758F6] bg-[#F1EBFF] text-[#5B33C9]' : 'border-[#E7E8EE] bg-white text-[#17171C] hover:border-[#C9CBD3]'
      }`}
    >
      {label} <span className="ml-1 text-[#8A8C96]">{loading ? <ValuePlaceholder /> : counts[key]}</span>
    </button>
  );

  const btn =
    'inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#E7E8EE] bg-white px-3.5 text-sm font-semibold text-[#17171C] transition hover:border-[#C9CBD3] disabled:opacity-50';

  return (
    <div className="-m-4 sm:-m-6 min-h-[calc(100vh-4rem)] bg-[#F7F8FC] p-4 sm:p-8">
      {!loading && <AdminPageReveal />}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-[26px] sm:text-[30px] font-bold leading-tight tracking-tight text-[#17171C]">Newsletter</h1>
          <p className="mt-1 text-sm text-[#666873]">Emails from the homepage &ldquo;Don&apos;t miss the good ones&rdquo; form.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={copyEmails} disabled={!visible.length} className={btn}>
            {copied ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Copied' : 'Copy emails'}
          </button>
          <button type="button" onClick={exportCsv} disabled={!visible.length} className={btn}>
            <Download className="h-4 w-4" /> CSV
          </button>
        </div>
      </div>

      {error && <p className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      {!loading && subscribers.length === 0 && !error ? (
        <div className="rounded-2xl border border-dashed border-[#D6D7DE] bg-white px-6 py-16 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F1EBFF]">
            <Mail className="h-7 w-7 text-[#8758F6]" />
          </div>
          <p className="text-base font-semibold text-[#17171C]">No subscribers yet</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-[#666873]">Emails will show up here as soon as someone signs up on the homepage.</p>
        </div>
      ) : (
        <>
          <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative w-full lg:max-w-[380px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#666873]" />
              <input
                type="text"
                placeholder="Search email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E7E8EE] bg-white pl-10 pr-4 text-sm text-[#17171C] outline-none transition placeholder:text-[#8A8C96] focus:border-[#8758F6] focus:ring-4 focus:ring-[#8758F6]/10"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {chip('subscribed', 'Subscribed')}
              {chip('unsubscribed', 'Unsubscribed')}
              {chip('all', 'All')}
            </div>
          </div>

          {loading ? <NewsletterSkeleton dataOnly /> : visible.length === 0 ? (
            <div className="rounded-2xl border border-[#E7E8EE] bg-white px-6 py-14 text-center text-sm text-[#666873]">
              No emails match these filters
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-[#E7E8EE] bg-white">
              <ul className="divide-y divide-[#EFF0F4]">
                {visible.map((s) => (
                  <li key={s.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <a href={`mailto:${s.email}`} className="truncate text-sm font-semibold text-[#17171C] hover:text-[#8758F6]">
                          {s.email}
                        </a>
                        {s.user_id && (
                          <span title="Has an account" className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF3] px-2 py-0.5 text-[11px] font-medium text-[#067647]">
                            <UserCheck className="h-3 w-3" /> Account
                          </span>
                        )}
                        {s.status === 'unsubscribed' && (
                          <span className="rounded-full bg-[#F2F4F7] px-2 py-0.5 text-[11px] font-medium text-[#475467]">Unsubscribed</span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[#8A8C96]">
                        {fmtDate(s.created_at)} · {s.source}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <button
                        type="button"
                        onClick={() => toggleStatus(s)}
                        disabled={busyId === s.id}
                        className="h-8 rounded-lg border border-[#E7E8EE] px-3 text-xs font-semibold text-[#17171C] transition hover:border-[#C9CBD3] disabled:opacity-50"
                      >
                        {s.status === 'subscribed' ? 'Unsubscribe' : 'Resubscribe'}
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(s)}
                        disabled={busyId === s.id}
                        aria-label={`Remove ${s.email}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E7E8EE] text-[#B42318] transition hover:border-[#FDA29B] hover:bg-[#FEF3F2] disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
