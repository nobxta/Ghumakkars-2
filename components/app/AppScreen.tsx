'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';

/** Paths that render as full app screens (own mobile app bar, no site navbar on phones). */
export const APP_SCREEN_RE = /^\/(?:bookings|profile(?:\/edit|\/delete)?|wallet|referral)\/?$/;

interface AppScreenProps {
  title: string;
  /** Short line under the title. */
  subtitle?: React.ReactNode;
  /** Makes this a sub-screen: shows a back button that falls back to this href. */
  back?: string;
  /** Right-side control in the app bar / desktop header. */
  action?: React.ReactNode;
  /** What sits under the content on phones: the tab bar, a fixed action bar, or nothing. */
  bottom?: 'tab' | 'bar' | 'none';
  width?: 'narrow' | 'normal' | 'wide';
  /** Intercept the back button (e.g. to ask "Discard changes?"). */
  onBack?: () => void;
  children: React.ReactNode;
}

/**
 * Shared shell for the signed-in app screens. On phones: a sticky, safe-area
 * aware app bar (large title on tab screens, back + centred title on
 * sub-screens). From md up: the site navbar stays and the page gets a normal
 * desktop header.
 */
export default function AppScreen({ title, subtitle, back, action, bottom = 'tab', width = 'normal', onBack, children }: AppScreenProps) {
  const router = useRouter();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const goBack = () => {
    if (onBack) return onBack();
    // Go back in history when we came from inside the site; otherwise open the parent screen.
    const fromSite = typeof document !== 'undefined' && document.referrer.startsWith(window.location.origin);
    if (fromSite && window.history.length > 1) router.back();
    else router.push(back || '/');
  };

  const maxW = width === 'narrow' ? 'max-w-2xl' : width === 'wide' ? 'max-w-6xl' : 'max-w-4xl';
  const pb = bottom === 'tab' ? 'app-pb-tab' : bottom === 'bar' ? 'app-pb-bar' : 'pb-10 md:pb-16';

  return (
    <div className="min-h-[100dvh] w-full overflow-x-clip bg-[#F6F5FB] text-[#191b23] -mb-16 md:mb-0">
      {/* Phone app bar */}
      <header
        className={`bk-safe-top sticky top-0 z-40 transition-[background-color,box-shadow] duration-200 md:hidden ${
          scrolled ? 'bg-white/90 shadow-[0_1px_0_rgba(15,23,42,0.06)] backdrop-blur-xl' : 'bg-[#F6F5FB]'
        }`}
      >
        <div className="bk-safe-x flex h-14 items-center gap-2">
          {back && (
            <button
              type="button"
              onClick={goBack}
              aria-label="Go back"
              className="no-min-touch -ml-1.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#191b23] transition-colors active:bg-black/5"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
          )}
          <h1
            className={
              back
                ? 'min-w-0 flex-1 truncate text-center text-[17px] font-bold'
                : 'min-w-0 flex-1 truncate text-[24px] font-extrabold tracking-[-0.02em]'
            }
          >
            {title}
          </h1>
          {action ? <div className="flex shrink-0 items-center">{action}</div> : back ? <span className="w-10 shrink-0" aria-hidden /> : null}
        </div>
      </header>

      <div className={`bk-safe-x mx-auto w-full ${maxW} pt-1 md:pt-28 ${pb}`}>
        {/* Desktop header */}
        <div className="mb-6 hidden items-end justify-between gap-4 md:flex">
          <div className="min-w-0">
            {back && (
              <button type="button" onClick={goBack} className="no-min-touch mb-2 inline-flex items-center gap-1 text-sm font-semibold text-[#6D28D9] hover:underline">
                <ChevronLeft className="h-4 w-4" /> Back
              </button>
            )}
            <h1 className="text-3xl font-extrabold tracking-[-0.02em]">{title}</h1>
            {subtitle && <div className="mt-1 text-sm text-[#5B6070]">{subtitle}</div>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
        {subtitle && <div className="mb-4 text-sm text-[#5B6070] md:hidden">{subtitle}</div>}
        <div className="app-in">{children}</div>
      </div>
    </div>
  );
}

/** Round icon button for the app bar (or a pill with a label from md up). */
export function AppBarButton({ href, label, icon: Icon, onClick }: { href?: string; label: string; icon: React.ElementType; onClick?: () => void }) {
  const cls =
    'no-min-touch inline-flex h-10 items-center justify-center gap-2 rounded-full bg-white px-2.5 text-sm font-semibold text-[#191b23] shadow-[0_1px_2px_rgba(15,23,42,0.06)] ring-1 ring-[#ECE9F6] transition-colors hover:bg-[#F1EFFA] md:px-4 md:bg-[#6D28D9] md:text-white md:ring-0 md:hover:bg-[#5B21B6]';
  const inner = (
    <>
      <Icon className="h-[18px] w-[18px]" />
      <span className="sr-only md:not-sr-only">{label}</span>
    </>
  );
  return href ? (
    <Link href={href} aria-label={label} className={cls}>{inner}</Link>
  ) : (
    <button type="button" onClick={onClick} aria-label={label} className={cls}>{inner}</button>
  );
}

/** White grouped card, like a settings section. */
export function AppCard({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`overflow-hidden rounded-[20px] border border-[#ECE9F6] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${className}`}>
      {children}
    </div>
  );
}

/** Small uppercase section label above a card. */
export function AppSectionLabel({ children }: { children: React.ReactNode }) {
  return <p className="mb-2 mt-6 px-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#8A8FA0] first:mt-0">{children}</p>;
}
