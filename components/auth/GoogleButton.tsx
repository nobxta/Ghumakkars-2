'use client';

import { useEffect, useState } from 'react';

function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

/**
 * "Continue with Google" — one button for both sign-in and sign-up.
 * New Google users land on /auth/complete-profile to add their mobile number.
 */
export default function GoogleButton({
  next,
  referralCode,
  label = 'Continue with Google',
}: {
  next?: string | null;
  referralCode?: string | null;
  label?: string;
}) {
  const [loading, setLoading] = useState(false);

  // Coming back with the browser's Back button: don't keep spinning.
  useEffect(() => {
    const reset = () => setLoading(false);
    window.addEventListener('pageshow', reset);
    return () => window.removeEventListener('pageshow', reset);
  }, []);

  const handleClick = () => {
    setLoading(true);
    // Google sign-in runs on our own server: /api/auth/google/start sends the
    // browser to Google and /api/auth/google/callback signs the user in.
    const params = new URLSearchParams();
    if (next && next.startsWith('/') && !next.startsWith('//')) params.set('next', next);
    const ref = (referralCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (ref) params.set('ref', ref);
    const qs = params.toString();
    window.location.assign(`/api/auth/google/start${qs ? `?${qs}` : ''}`);
  };

  return (
    <div>
      <button
        type="button"
        onClick={handleClick}
        disabled={loading}
        className="w-full h-12 rounded-[12px] text-sm font-semibold text-[#0F172A] bg-white border-[1.5px] border-[#E2E8F0] hover:bg-gray-50 hover:border-[#CBD5E1] transition-colors flex items-center justify-center gap-2.5 disabled:opacity-60"
      >
        {loading ? (
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-[#7C3AED] border-t-transparent" />
        ) : (
          <GoogleLogo />
        )}
        {loading ? 'Opening Google…' : label}
      </button>
    </div>
  );
}

export function AuthDivider({ text = 'or' }: { text?: string }) {
  return (
    <div className="my-5 flex items-center gap-3">
      <div className="h-px flex-1 bg-[#E2E8F0]" />
      <span className="text-xs font-medium uppercase tracking-wide text-[#94a3b8]">{text}</span>
      <div className="h-px flex-1 bg-[#E2E8F0]" />
    </div>
  );
}
