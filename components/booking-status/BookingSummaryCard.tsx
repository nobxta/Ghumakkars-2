'use client';

import { MapPin, Calendar, Users, BadgeCheck, CreditCard, CalendarClock, XCircle, Info, Copy } from 'lucide-react';
import type { StatusConfig } from './statusConfig';
import NextSteps from './NextSteps';

export interface PaymentData {
  paidAmount: number;
  remainingAmount: number;
  fullCost: number;
  submittedPending: number;
  dueNow?: number;
  remainingAfterDueNow?: number;
  pendingCash?: boolean;
  couponCode?: string | null;
  couponDiscount: number;
  paymentDueBy?: string | null;
  refundedAmount?: number;
}

interface Props {
  config: StatusConfig;
  shortId: string;
  guests: number;
  tripTitle?: string;
  destination?: string;
  dateRange?: string | null;
  payment: PaymentData;
  onCopied?: () => void;
}

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

/**
 * The single glass card: Mini Booking Summary + Compact Payment Summary
 * (+ the What-Happens-Next tracker for verification states). One layout, the
 * payment block swaps on `config.paymentVariant`.
 */
export default function BookingSummaryCard({ config, shortId, guests, tripTitle, destination, dateRange, payment, onCopied }: Props) {
  const { accent } = config;

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(shortId);
      onCopied?.();
    } catch { /* clipboard blocked */ }
  };

  return (
    <div
      className="bs-fade-up w-full overflow-hidden rounded-[24px] border border-[#ECE9F6] bg-white text-left"
      style={{ boxShadow: '0 18px 40px -12px rgba(15,23,42,0.16)' }}
    >
      {/* Ticket header: Booking ID / Guests */}
      <div className="flex items-center justify-between gap-3 px-5 pb-4 pt-5 sm:px-7 sm:pt-6">
        <div className="min-w-0 flex-1">
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#727785] sm:text-[11px]">Booking ID</p>
          <button
            type="button"
            onClick={copyId}
            aria-label={`Copy booking ID ${shortId}`}
            className="no-min-touch -ml-1.5 inline-flex max-w-full items-center gap-1.5 rounded-lg px-1.5 py-0.5 transition-colors hover:bg-[#F6F5FB] active:bg-[#ECE9F6]"
          >
            <span className="truncate font-mono text-[17px] font-bold text-[#191b23] sm:text-lg">{shortId}</span>
            <Copy className="h-3.5 w-3.5 shrink-0 text-[#9AA0AE]" />
          </button>
        </div>
        <div className="shrink-0 text-right">
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#727785] sm:text-[11px]">Guests</p>
          <p className="flex items-center justify-end gap-1.5 text-[17px] font-bold text-[#191b23] sm:text-lg">
            <Users className="h-4 w-4 text-[#727785]" />
            {guests}
          </p>
        </div>
      </div>

      {/* Perforation */}
      <div className="relative h-5" aria-hidden>
        <span className="absolute -left-2.5 top-0 h-5 w-5 rounded-full bg-[#F6F5FB] shadow-[inset_-1px_0_0_#ECE9F6]" />
        <span className="absolute -right-2.5 top-0 h-5 w-5 rounded-full bg-[#F6F5FB] shadow-[inset_1px_0_0_#ECE9F6]" />
        <div className="absolute inset-x-5 top-1/2 border-t-2 border-dashed border-[#ECE9F6]" />
      </div>

      {/* Body */}
      <div className="space-y-5 px-5 pb-5 pt-3 sm:space-y-6 sm:px-7 sm:pb-7">
        {/* Trip block */}
        {tripTitle && (
          <div>
            <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.12em] sm:text-[11px]" style={{ color: accent }}>Trip</p>
            <h3 className="text-[18px] font-bold leading-snug text-[#191b23] sm:text-xl">{tripTitle}</h3>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">
              {destination && (
                <span className="flex min-w-0 items-center gap-1.5 text-[13px] text-[#414754] sm:text-sm">
                  <MapPin className="h-4 w-4 shrink-0 text-[#727785]" /> <span className="truncate">{destination}</span>
                </span>
              )}
              {dateRange && (
                <span className="flex items-center gap-1.5 text-[13px] text-[#414754] sm:text-sm">
                  <Calendar className="h-4 w-4 shrink-0 text-[#727785]" /> {dateRange}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Compact Payment Summary */}
        <PaymentSummary config={config} payment={payment} accent={accent} />

        {/* What happens next */}
        {config.showNextSteps && <NextSteps accent={accent} />}
      </div>
    </div>
  );
}

function Row({ label, value, valueColor, strong }: { label: string; value: string; valueColor?: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <span className="min-w-0 text-sm text-[#414754]">{label}</span>
      <span className={`shrink-0 pl-3 ${strong ? 'text-lg font-extrabold' : 'text-sm font-bold'}`} style={{ color: valueColor || '#191b23' }}>
        {value}
      </span>
    </div>
  );
}

function PaymentSummary({ config, payment, accent }: { config: StatusConfig; payment: PaymentData; accent: string }) {
  const { paymentVariant } = config;
  const { paidAmount, remainingAmount, fullCost, submittedPending, dueNow = 0, remainingAfterDueNow = 0, pendingCash, couponCode, couponDiscount, paymentDueBy, refundedAmount } = payment;

  // Verification pending (pending-with-submission + remaining_submitted)
  if (paymentVariant === 'verifying') {
    return (
      <div className="rounded-2xl p-4 sm:p-5" style={{ background: `${accent}0D`, border: `1px solid ${accent}1F` }}>
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2">
            <BadgeCheck className="h-5 w-5" style={{ color: accent }} />
            <div>
              <p className="text-[13px] font-bold" style={{ color: accent }}>Payment Submitted</p>
              <span className="text-[11px] font-semibold uppercase tracking-wide text-[#727785]">Verifying</span>
            </div>
          </div>
          <span className="text-xl font-extrabold" style={{ color: accent }}>{inr(submittedPending)}</span>
        </div>
        <div className="mt-3 flex items-start gap-2 border-t border-black/[0.06] pt-3">
          <Info className="mt-0.5 h-4 w-4 flex-shrink-0" style={{ color: accent }} />
          <p className="text-xs leading-relaxed text-[#414754]">
            We&apos;ve received your payment details. Your seat is held while our team verifies it — you&apos;ll get a confirmation shortly.
          </p>
        </div>
      </div>
    );
  }

  // Seat locked — paid deposit + remaining + deadline
  if (paymentVariant === 'seat_locked') {
    return (
      <div className="space-y-3 rounded-2xl bg-black/[0.02] p-5">
        <Row label="Amount Paid" value={inr(paidAmount)} valueColor="#059669" strong />
        <div className="border-t border-black/[0.06]" />
        <div className="flex items-center justify-between">
          <span className="text-sm text-[#414754]">Remaining Amount</span>
          <span className="text-2xl font-extrabold" style={{ color: accent }}>{inr(remainingAmount)}</span>
        </div>
        {paymentDueBy && (
          <div className="mt-1 flex items-center gap-3 rounded-xl px-4 py-3" style={{ background: `${accent}0D`, border: `1px solid ${accent}1F` }}>
            <CalendarClock className="h-5 w-5 flex-shrink-0" style={{ color: accent }} />
            <div className="flex flex-1 items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-[#727785]">Payment Due By</span>
              <span className="whitespace-nowrap pl-2 text-sm font-bold text-[#191b23]">{paymentDueBy}</span>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Confirmed. Paid-in-full OR confirmed-with-an-offline-balance (Payment Status stays
  // Partial; we never force it to Paid just because the booking is confirmed).
  if (paymentVariant === 'paid') {
    const hasBalance = remainingAmount > 1;
    return (
      <div className="space-y-3 border-t border-black/[0.06] pt-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full" style={{ background: `${accent}1A` }}>
              <CreditCard className="h-5 w-5" style={{ color: accent }} />
            </div>
            <div>
              <span className="block font-bold text-[#191b23]">{hasBalance ? 'Paid so far' : 'Paid in Full'}</span>
              <span className="block text-xs text-[#727785]">{hasBalance ? 'Balance collected offline' : 'Transaction verified'}</span>
            </div>
          </div>
          <span className="text-2xl font-extrabold" style={{ color: accent }}>{inr(paidAmount || fullCost)}</span>
        </div>
        {hasBalance && (
          <div className="flex items-center justify-between rounded-xl px-4 py-3" style={{ background: '#FFF7ED', border: '1px solid #FED7AA' }}>
            <span className="text-sm font-semibold text-[#9A3412]">Remaining offline balance</span>
            <span className="text-base font-extrabold text-[#EA580C]">{inr(remainingAmount)}</span>
          </div>
        )}
        {couponDiscount > 0 && couponCode && (
          <div className="flex items-center justify-between border-t border-black/[0.06] pt-3 text-xs">
            <span className="font-semibold text-[#059669]">Saved with {couponCode}</span>
            <span className="font-bold text-[#059669]">−{inr(couponDiscount)}</span>
          </div>
        )}
      </div>
    );
  }

  // Payment verification failed (rejected)
  if (paymentVariant === 'failed') {
    return (
      <div className="space-y-3 rounded-2xl bg-black/[0.02] p-5">
        <div className="flex items-center justify-between">
          <span className="text-sm text-[#414754]">Payment Status</span>
          <span className="flex items-center gap-1.5 text-sm font-bold" style={{ color: accent }}>
            <XCircle className="h-4 w-4" /> Failed
          </span>
        </div>
        <div className="border-t border-black/[0.06]" />
        <Row label="Total Amount" value={inr(fullCost || paidAmount)} strong />
      </div>
    );
  }

  // Cancelled
  if (paymentVariant === 'cancelled') {
    return (
      <div className="space-y-3 rounded-2xl bg-black/[0.02] p-5">
        <Row label="Status" value="Cancelled" valueColor={accent} />
        <div className="border-t border-black/[0.06]" />
        <Row label="Amount Refunded" value={inr(refundedAmount || 0)} strong />
      </div>
    );
  }

  // Awaiting payment (pending, nothing submitted yet)
  if (pendingCash) {
    return (
      <div className="space-y-3 rounded-2xl bg-black/[0.02] p-5">
        <Row label="Payment due in person" value={inr(dueNow)} valueColor={accent} strong />
        <div className="border-t border-black/[0.06]" />
        <Row label="Balance after this payment" value={inr(remainingAfterDueNow)} />
        <Row label="Grand total" value={inr(fullCost)} />
        <div className="mt-1 flex items-start gap-2 border-t border-black/[0.06] pt-3">
          <Info className="mt-0.5 h-4 w-4 flex-shrink-0" style={{ color: accent }} />
          <p className="text-xs leading-relaxed text-[#414754]">Our team will contact you shortly to collect this payment in person and confirm your trip.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-2xl bg-black/[0.02] p-5">
      <Row label="Amount Paid" value={inr(paidAmount)} strong />
      {remainingAmount > 0 && (
        <>
          <div className="border-t border-black/[0.06]" />
          <Row label="Remaining" value={inr(remainingAmount)} valueColor={accent} />
        </>
      )}
      <div className="mt-1 flex items-start gap-2 border-t border-black/[0.06] pt-3">
        <Info className="mt-0.5 h-4 w-4 flex-shrink-0" style={{ color: accent }} />
        <p className="text-xs leading-relaxed text-[#414754]">Our team will contact you shortly to collect payment and confirm your trip.</p>
      </div>
    </div>
  );
}
