'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Copy, ExternalLink, Link2, MessageCircle, XCircle } from 'lucide-react';
import { Bone } from '@/components/ui/Skeleton';
import { ui, Badge, CardState, Modal, fmtINR, fmtUnix, type Tone } from './ui';

/** Full details of one Razorpay payment link: customer, link, booking and its payments. */

export interface LinkSummary {
  id: string;
  short_url: string;
  amount: number;
  amount_paid: number;
  status: string;
  description: string | null;
  customer: { name?: string; email?: string; contact?: string };
  booking_trip?: string | null;
}

interface LinkDetail {
  link: LinkSummary & { created_at: number; expire_by: number | null; cancelled_at: number | null; reference_id: string | null };
  booking: { id: string; trip: string | null; status: string } | null;
  payments: {
    id: string;
    amount: number;
    method: string | null;
    status: string;
    created_at: number;
    recorded: { id: string; booking_id: string | null; customer: string | null; trip: string | null } | null;
  }[];
}

const LINK_STATUS: Record<string, { label: string; tone: Tone }> = {
  created: { label: 'Unpaid', tone: 'amber' },
  issued: { label: 'Unpaid', tone: 'amber' },
  partially_paid: { label: 'Part paid', tone: 'blue' },
  paid: { label: 'Paid', tone: 'green' },
  cancelled: { label: 'Cancelled', tone: 'gray' },
  expired: { label: 'Expired', tone: 'gray' },
};
const PAY_STATUS: Record<string, { label: string; tone: Tone }> = {
  captured: { label: 'Paid', tone: 'green' },
  authorized: { label: 'Authorized', tone: 'blue' },
  refunded: { label: 'Refunded', tone: 'purple' },
  failed: { label: 'Failed', tone: 'red' },
};
const METHOD: Record<string, string> = { upi: 'UPI', card: 'Card', netbanking: 'Net banking', wallet: 'Wallet', emi: 'EMI', paylater: 'Pay later' };
const isOpen = (s: string) => ['created', 'issued', 'partially_paid'].includes(s);
const isPaid = (s: string) => ['captured', 'authorized'].includes(s);

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <dt className="flex-shrink-0 text-sm text-gray-500">{label}</dt>
      <dd className="min-w-0 text-right text-sm text-gray-900">{children}</dd>
    </div>
  );
}

const H = ({ children }: { children: ReactNode }) => (
  <h3 className="text-[11px] font-semibold uppercase tracking-[0.06em] text-gray-500">{children}</h3>
);

export default function LinkDetailsModal({ id, onClose, onCopy, onCancel, whatsappHref }: {
  id: string | null;
  onClose: () => void;
  onCopy: (url: string) => void;
  onCancel: (l: LinkSummary) => void;
  whatsappHref: (l: LinkSummary) => string | null;
}) {
  const [d, setD] = useState<LinkDetail | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!id) return;
    let live = true;
    setD(null);
    setErr('');
    fetch(`/api/admin/razorpay/payment-links/${id}`, { cache: 'no-store' })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || 'Could not load this link');
        return j as LinkDetail;
      })
      .then((j) => { if (live) setD(j); })
      .catch((e) => { if (live) setErr(e.message); });
    return () => { live = false; };
  }, [id]);

  const l = d?.link;
  const st = l ? LINK_STATUS[l.status] || { label: l.status, tone: 'gray' as Tone } : null;
  const unrecorded = (d?.payments || []).filter((p) => isPaid(p.status) && !p.recorded);
  const wa = l && isOpen(l.status) ? whatsappHref({ ...l, booking_trip: d?.booking?.trip || null }) : null;

  return (
    <Modal
      open={!!id}
      onClose={onClose}
      size="lg"
      title="Payment link"
      sub={id || undefined}
      footer={
        <>
          <button onClick={onClose} className={ui.btn}>Close</button>
          {l && (
            <a href={`https://dashboard.razorpay.com/app/paymentlinks/${l.id}`} target="_blank" rel="noopener noreferrer" className={ui.btn}>
              <ExternalLink className="h-4 w-4" /> View in Razorpay
            </a>
          )}
          {wa && (
            <a href={wa} target="_blank" rel="noopener noreferrer"
               className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-sm font-medium text-white hover:bg-emerald-700">
              <MessageCircle className="h-4 w-4" /> WhatsApp
            </a>
          )}
        </>
      }
    >
      {err ? (
        <CardState icon={<XCircle className="h-5 w-5" />} title="Couldn't load this link" sub={err} />
      ) : !l || !d ? (
        <div className="space-y-4" aria-busy="true">
          <Bone className="h-20 w-full rounded-xl" tone="soft" />
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex justify-between gap-4"><Bone className="h-3.5 w-1/4" tone="soft" /><Bone className="h-3.5 w-1/3" /></div>
          ))}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Amount + status */}
          <div className="rounded-xl border border-purple-200 bg-gradient-to-br from-purple-50 to-fuchsia-50 px-4 py-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-2xl sm:text-3xl font-semibold tabular-nums text-gray-900">{fmtINR(l.amount)}</p>
              {st && <Badge tone={st.tone}>{st.label}</Badge>}
            </div>
            <p className="mt-1 text-sm text-gray-600">
              {l.amount_paid >= l.amount
                ? 'Fully paid'
                : l.amount_paid > 0
                  ? `${fmtINR(l.amount_paid)} paid · ${fmtINR(l.amount - l.amount_paid)} left`
                  : 'Nothing paid yet'}
            </p>
          </div>

          {unrecorded.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
              {d.booking
                ? 'This payment is not on the booking yet. Refresh the Payment Links tab to record it.'
                : "This money isn't recorded on any booking: the link was made in Razorpay, not from a booking. If it was for a booking, add it to that booking as a payment."}
            </div>
          )}

          {/* The link itself */}
          <div className="flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2">
            <span className="min-w-0 flex-1 truncate font-mono text-xs text-gray-700">{l.short_url}</span>
            <button onClick={() => onCopy(l.short_url)} className={`${ui.btn} h-8 flex-shrink-0`} aria-label="Copy link">
              <Copy className="h-4 w-4" /><span className="hidden sm:inline">Copy</span>
            </button>
            <a href={l.short_url} target="_blank" rel="noopener noreferrer" className={`${ui.btn} h-8 flex-shrink-0`} aria-label="Open link">
              <ExternalLink className="h-4 w-4" />
            </a>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <section>
              <H>Customer</H>
              <dl className="mt-1 divide-y divide-gray-100">
                <Row label="Name">{l.customer?.name || '—'}</Row>
                <Row label="Phone">{l.customer?.contact ? <a href={`tel:${l.customer.contact}`} className={ui.link}>{l.customer.contact}</a> : '—'}</Row>
                <Row label="Email">{l.customer?.email ? <a href={`mailto:${l.customer.email}`} className={`${ui.link} break-all`}>{l.customer.email}</a> : '—'}</Row>
              </dl>
            </section>
            <section>
              <H>Dates</H>
              <dl className="mt-1 divide-y divide-gray-100">
                <Row label="Created">{fmtUnix(l.created_at)}</Row>
                <Row label={l.status === 'expired' ? 'Expired' : 'Expires'}>{l.expire_by ? fmtUnix(l.expire_by) : 'Never'}</Row>
                {l.cancelled_at ? <Row label="Cancelled">{fmtUnix(l.cancelled_at)}</Row> : null}
                {l.reference_id && <Row label="Reference"><span className="break-all font-mono text-xs">{l.reference_id}</span></Row>}
              </dl>
            </section>
          </div>

          {l.description && (
            <section>
              <H>Description</H>
              <p className="mt-1.5 whitespace-pre-wrap break-words rounded-lg bg-gray-50 px-3 py-2.5 text-sm text-gray-700">{l.description}</p>
            </section>
          )}

          <section>
            <H>Booking</H>
            {d.booking ? (
              <div className="mt-1.5 flex items-center justify-between gap-3 rounded-lg border border-gray-200 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-gray-900">{d.booking.trip || 'Booking'}</p>
                  <p className="text-xs capitalize text-gray-500">{d.booking.status.replace(/_/g, ' ')}</p>
                </div>
                <Link href={`/admin/bookings/${d.booking.id}`} className={`${ui.btn} flex-shrink-0`}><Link2 className="h-4 w-4" /> Open booking</Link>
              </div>
            ) : (
              <p className="mt-1.5 text-sm text-gray-500">Not linked to a booking (made in Razorpay).</p>
            )}
          </section>

          <section>
            <H>Payments on this link</H>
            {d.payments.length === 0 ? (
              <p className="mt-1.5 text-sm text-gray-500">No payments yet.</p>
            ) : (
              <ul className="mt-1.5 divide-y divide-gray-100 rounded-lg border border-gray-200">
                {d.payments.map((p) => {
                  const ps = PAY_STATUS[p.status] || { label: p.status, tone: 'gray' as Tone };
                  return (
                    <li key={p.id} className="px-3 py-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold tabular-nums text-gray-900">
                            {fmtINR(p.amount)} <span className="font-normal text-gray-500">· {METHOD[p.method || ''] || p.method || '—'}</span>
                          </p>
                          <p className="truncate font-mono text-xs text-gray-500">{p.id}</p>
                          <p className="text-xs text-gray-500">{fmtUnix(p.created_at)}</p>
                        </div>
                        <div className="flex flex-shrink-0 flex-col items-end gap-1.5">
                          <Badge tone={ps.tone}>{ps.label}</Badge>
                          <a href={`https://dashboard.razorpay.com/app/payments/${p.id}`} target="_blank" rel="noopener noreferrer" className={`${ui.link} text-xs`}>Razorpay ↗</a>
                        </div>
                      </div>
                      {isPaid(p.status) && (
                        <p className={`mt-1.5 text-xs ${p.recorded ? 'text-emerald-700' : 'text-amber-700'}`}>
                          {p.recorded ? (
                            <>
                              On booking{p.recorded.customer ? ` of ${p.recorded.customer}` : ''}
                              {p.recorded.booking_id && <> · <Link href={`/admin/bookings/${p.recorded.booking_id}`} className={ui.link}>open</Link></>}
                            </>
                          ) : 'Not recorded on any booking'}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {isOpen(l.status) && (
            <button onClick={() => onCancel(l)} className="text-sm font-medium text-red-600 hover:text-red-700 hover:underline">
              Cancel this link
            </button>
          )}
        </div>
      )}
    </Modal>
  );
}
