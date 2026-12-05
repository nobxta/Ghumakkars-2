'use client';

import Link from 'next/link';
import BrandWordmark from '@/components/BrandWordmark';
import { useEffect, useState } from 'react';
import localFont from 'next/font/local';
import { X, Share2, Check } from 'lucide-react';
import { getStatusConfig } from './statusConfig';
import StatusHero from './StatusHero';
import BookingSummaryCard, { type PaymentData } from './BookingSummaryCard';
import BookingActions, { BookingLinks } from './BookingActions';

const jakarta = localFont({ src: '../../app/fonts/jakarta-latin.woff2', weight: '200 800', variable: '--font-jakarta' });

export interface BookingStatusViewProps {
  bookingId: string;
  status: string;
  shortId: string;
  guests: number;
  tripTitle?: string;
  destination?: string;
  dateRange?: string | null;
  hasSubmitted: boolean;
  payment: PaymentData;
}

/**
 * Status-driven booking confirmation screen, laid out like an installed app:
 * a coloured status header with its own top bar, a ticket card that overlaps
 * it, and a fixed action bar on phones (a sticky side panel on desktop).
 * The page owns all data fetching and business logic — this is presentation.
 */
export default function BookingStatusView(props: BookingStatusViewProps) {
  const { bookingId, status, shortId, guests, tripTitle, destination, dateRange, hasSubmitted, payment } = props;
  const config = getStatusConfig(status, { bookingId, hasSubmitted });
  const light = config.surface === 'light';

  const [confetti, setConfetti] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    if (!config.confetti) return;
    const t = setTimeout(() => setConfetti(true), 250);
    // A short celebratory buzz on Android phones.
    try {
      const activated = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive;
      if (activated && 'vibrate' in navigator && window.matchMedia('(pointer: coarse)').matches) navigator.vibrate([20, 60, 30]);
    } catch { /* ignore */ }
    return () => clearTimeout(t);
  }, [config.confetti]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  const share = async () => {
    const url = `${window.location.origin}/bookings/${bookingId}`;
    const text = tripTitle ? `My Ghumakkars booking: ${tripTitle}` : 'My Ghumakkars booking';
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Ghumakkars booking', text, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setToast('Booking link copied');
    } catch { /* share sheet dismissed */ }
  };

  const glassBtn = light
    ? 'bg-white/80 text-[#191b23] border border-black/5 hover:bg-white'
    : 'bg-white/15 text-white border border-white/25 hover:bg-white/25';

  return (
    <div className={`${jakarta.variable} bs-app relative min-h-[100dvh] w-full overflow-x-clip -mb-16 md:mb-0 bg-[#F6F5FB]`}>
      {/* ───────── Status header ───────── */}
      <section
        className="relative isolate overflow-hidden"
        style={{ background: config.gradient, backgroundColor: light ? '#fde8e6' : config.accent }}
      >
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -left-24 -top-10 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
          <div className="absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-white/10 blur-3xl" />
        </div>
        {confetti && <Confetti />}

        {/* App bar */}
        <header className="bk-safe-top relative z-20">
          <div className="bk-safe-x mx-auto flex h-14 max-w-[600px] items-center justify-between lg:max-w-5xl">
            <Link href="/bookings" aria-label="Close and go to my bookings"
              className={`no-min-touch flex h-10 w-10 items-center justify-center rounded-full backdrop-blur transition-colors ${glassBtn}`}>
              <X className="h-5 w-5" />
            </Link>
            <Link href="/" aria-label="Ghumakkars home">
              <BrandWordmark white={!light} className="h-5 sm:h-6" />
            </Link>
            <button type="button" onClick={share} aria-label="Share booking"
              className={`no-min-touch flex h-10 w-10 items-center justify-center rounded-full backdrop-blur transition-colors ${glassBtn}`}>
              <Share2 className="h-[18px] w-[18px]" />
            </button>
          </div>
        </header>

        <div className="bk-safe-x relative z-10 mx-auto max-w-[600px] pb-14 pt-3 sm:pb-16 sm:pt-6 lg:max-w-5xl lg:pb-20">
          <StatusHero config={config} />
        </div>
      </section>

      {/* ───────── Body ───────── */}
      <div className="bs-body bk-safe-x relative z-10 mx-auto -mt-8 max-w-[600px] lg:-mt-12 lg:grid lg:max-w-5xl lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-8">
        <div className="min-w-0 space-y-4">
          <BookingSummaryCard
            config={config}
            shortId={shortId}
            guests={guests}
            tripTitle={tripTitle}
            destination={destination}
            dateRange={dateRange}
            payment={payment}
            onCopied={() => setToast('Booking ID copied')}
          />
          <div className="lg:hidden">
            <BookingLinks config={config} />
          </div>
        </div>

        {/* Desktop: sticky action panel */}
        <aside className="hidden lg:block lg:sticky lg:top-6">
          <div className="rounded-3xl border border-[#ECE9F6] bg-white p-5" style={{ boxShadow: '0 12px 40px rgba(15,23,42,0.08)' }}>
            <p className="mb-1 text-sm font-bold text-[#191b23]">What would you like to do?</p>
            <p className="mb-4 text-xs text-[#727785]">You can come back to this booking anytime from My Bookings.</p>
            <BookingActions config={config} layout="stack" />
          </div>
          <BookingLinks config={config} />
        </aside>
      </div>

      {/* ───────── Phone / tablet action bar ───────── */}
      <div className="bk-safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-black/[0.06] bg-white/95 backdrop-blur-xl lg:hidden"
        style={{ boxShadow: '0 -8px 24px rgba(15,23,42,0.06)' }}>
        <div className="bk-safe-x mx-auto max-w-[600px] py-2.5">
          <BookingActions config={config} layout="bar" />
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div className="pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4 bottom-[calc(env(safe-area-inset-bottom,0px)+84px)] lg:bottom-6">
          <div role="status" className="bs-fade flex items-center gap-2 rounded-full bg-[#191b23] px-4 py-2.5 text-sm font-semibold text-white shadow-xl">
            <Check className="h-4 w-4 text-emerald-400" /> {toast}
          </div>
        </div>
      )}

      <style jsx global>{`
        .bs-display { font-family: var(--font-jakarta), 'Plus Jakarta Sans', system-ui, sans-serif; }
        .bs-body { padding-bottom: calc(env(safe-area-inset-bottom, 0px) + 96px); }
        @media (min-width: 1024px) { .bs-body { padding-bottom: 56px; } }
        @keyframes bs-pop { 0% { transform: scale(0.5); opacity: 0; } 55% { transform: scale(1.08); opacity: 1; } 100% { transform: scale(1); } }
        @keyframes bs-icon-pop { 0% { transform: scale(0); } 60% { transform: scale(1.15); } 100% { transform: scale(1); } }
        @keyframes bs-fade { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes bs-fade-up { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
        .bs-pop { animation: bs-pop 0.6s cubic-bezier(0.34,1.56,0.64,1) both; }
        .bs-icon-pop { animation: bs-icon-pop 0.5s ease-out 0.25s both; }
        .bs-fade { animation: bs-fade 0.5s ease-out 0.15s both; }
        .bs-fade-up { animation: bs-fade-up 0.6s ease-out 0.3s both; }
        @media (prefers-reduced-motion: reduce) {
          .bs-pop, .bs-icon-pop, .bs-fade, .bs-fade-up { animation: none !important; }
        }
      `}</style>
    </div>
  );
}

/** Lightweight CSS confetti for the confirmed state — no canvas, no deps. */
function Confetti() {
  const colors = ['#fde047', '#f9a8d4', '#ffffff', '#67e8f9', '#bbf7d0'];
  const [pieces] = useState(() =>
    Array.from({ length: 22 }, (_, i) => ({
      left: Math.random() * 100,
      delay: Math.random() * 0.6,
      duration: 2.4 + Math.random() * 1.6,
      size: 6 + Math.random() * 6,
      color: colors[i % colors.length],
    })),
  );
  return (
    <div className="pointer-events-none absolute inset-0 z-[15] overflow-hidden" aria-hidden>
      {pieces.map((p, i) => (
        <span
          key={i}
          style={{
            position: 'absolute',
            top: '-5%',
            left: `${p.left}%`,
            width: p.size,
            height: p.size * 0.6,
            background: p.color,
            borderRadius: 2,
            opacity: 0.9,
            animation: `bs-confetti ${p.duration}s linear ${p.delay}s infinite`,
          }}
        />
      ))}
      <style jsx>{`
        @keyframes bs-confetti {
          0% { transform: translateY(0) rotate(0deg); opacity: 0; }
          10% { opacity: 0.9; }
          100% { transform: translateY(520px) rotate(540deg); opacity: 0.9; }
        }
      `}</style>
    </div>
  );
}
