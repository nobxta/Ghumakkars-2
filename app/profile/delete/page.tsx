'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient, getSessionUser } from '@/lib/supabase/client';
import {
  AlertTriangle, Trash2, Loader2, User, Wallet, Gift, KeyRound, CalendarX, Archive,
  ChevronRight, MessageCircle, CheckCircle2, ShieldAlert,
} from 'lucide-react';
import { ProfileEditSkeleton } from '@/components/ui/Skeleton';
import AppScreen, { AppCard, AppSectionLabel } from '@/components/app/AppScreen';
import { CONTACT } from '@/lib/contact';

interface Plan {
  isAdmin: boolean;
  walletBalance: number;
  referrals: number;
  totalBookings: number;
  active: { id: string; title: string; status: string; start: string | null }[];
  keptBookings: number;
  removedBookings: number;
}

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const STATUS: Record<string, string> = {
  pending: 'Payment under review',
  remaining_submitted: 'Payment under review',
  seat_locked: 'Seat reserved',
  confirmed: 'Confirmed',
  on_trip: 'On trip',
  referred: 'With our partner',
};

export default function DeleteAccountPage() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [plan, setPlan] = useState<Plan | null>(null);
  const [loadError, setLoadError] = useState('');
  const [understood, setUnderstood] = useState(false);
  const [typed, setTyped] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<{ kept: number } | null>(null);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await getSessionUser(supabase);
      if (!user) {
        router.push('/auth/signin?redirect=/profile/delete');
        return;
      }
      try {
        const res = await fetch('/api/account', { cache: 'no-store' });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not check your account');
        setPlan(data);
      } catch (e: any) {
        setLoadError(e.message || 'Could not check your account');
      }
    })();
  }, [router, supabase]);

  const confirmed = understood && typed.trim().toUpperCase() === 'DELETE';

  const remove = async () => {
    if (!confirmed || deleting) return;
    setDeleting(true);
    setError('');
    try {
      const res = await fetch('/api/account', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: 'DELETE' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.code === 'ACTIVE_BOOKINGS' && plan) setPlan({ ...plan, active: data.active || [] });
        throw new Error(data.error || 'Failed to delete your account');
      }
      await supabase.auth.signOut().catch(() => {});
      setDone({ kept: Number(data.keptBookings) || 0 });
      window.scrollTo({ top: 0 });
    } catch (e: any) {
      setError(e.message || 'Failed to delete your account');
      setDeleting(false);
    }
  };

  if (done) {
    return (
      <AppScreen title="Account deleted" bottom="none" width="narrow">
        <AppCard className="px-6 py-12 text-center">
          <span className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-50 text-green-600">
            <CheckCircle2 className="h-8 w-8" />
          </span>
          <h2 className="text-xl font-extrabold">Your account has been deleted</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm text-[#5B6070]">
            You&apos;ve been signed out and your personal details are gone.
            {done.kept > 0 && ` We've kept ${done.kept} paid ${done.kept === 1 ? 'booking' : 'bookings'} for our records, no longer linked to any account.`}
          </p>
          <Link href="/" className="mt-6 inline-flex h-12 items-center justify-center rounded-2xl bg-[#6D28D9] px-8 text-sm font-bold text-white hover:bg-[#5B21B6]">
            Go to home
          </Link>
        </AppCard>
      </AppScreen>
    );
  }

  if (!plan && !loadError) return <ProfileEditSkeleton />;

  return (
    <AppScreen title="Delete account" back="/profile" bottom="none" width="narrow">
      {loadError ? (
        <AppCard className="p-5 text-sm text-red-700">{loadError}</AppCard>
      ) : plan!.isAdmin ? (
        <AppCard className="flex gap-3 p-5">
          <ShieldAlert className="h-5 w-5 shrink-0 text-slate-600" />
          <p className="text-sm text-[#3F4454]">This is an admin account, so it can&apos;t be deleted from here. Ask another admin to remove it from the admin panel.</p>
        </AppCard>
      ) : plan!.active.length > 0 ? (
        /* ───── Blocked: active bookings ───── */
        <>
          <div className="rounded-[22px] border border-amber-200 bg-amber-50 p-5">
            <div className="flex gap-3">
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
              <div>
                <h2 className="font-extrabold text-amber-950">You can&apos;t delete your account yet</h2>
                <p className="mt-1 text-[13px] leading-relaxed text-amber-900">
                  You have {plan!.active.length === 1 ? 'a booking' : `${plan!.active.length} bookings`} that {plan!.active.length === 1 ? 'is' : 'are'} still active.
                  Once your trip is over — or the booking is cancelled — you can come back and delete your account.
                </p>
              </div>
            </div>
          </div>

          <AppSectionLabel>Active bookings</AppSectionLabel>
          <AppCard>
            {plan!.active.map((b, i) => (
              <Link
                key={b.id}
                href={`/bookings/${b.id}`}
                className={`relative flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-[#F8F7FC] ${
                  i === plan!.active.length - 1 ? '' : "after:absolute after:bottom-0 after:left-4 after:right-0 after:h-px after:bg-[#F1EFF7] after:content-['']"
                }`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">{b.title}</span>
                  <span className="block text-xs text-[#5B6070]">
                    {STATUS[b.status] || b.status}
                    {b.start && ` · ${new Date(b.start).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#B8BCC8]" />
              </Link>
            ))}
          </AppCard>

          <a
            href={CONTACT.whatsappLink}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 flex h-12 items-center justify-center gap-2 rounded-2xl border border-[#E4DEF7] bg-white text-sm font-bold text-[#6D28D9] hover:bg-[#F6F3FF]"
          >
            <MessageCircle className="h-4 w-4" /> Need to cancel? Chat with us
          </a>
        </>
      ) : (
        /* ───── Allowed: warnings + confirm ───── */
        <>
          <div className="rounded-[22px] border border-red-200 bg-red-50 p-5">
            <div className="flex gap-3">
              <AlertTriangle className="h-5 w-5 shrink-0 text-red-600" />
              <div>
                <h2 className="font-extrabold text-red-950">This can&apos;t be undone</h2>
                <p className="mt-1 text-[13px] leading-relaxed text-red-900">
                  Deleting your account signs you out everywhere and permanently removes your details. You&apos;d need to sign up again to book.
                </p>
              </div>
            </div>
          </div>

          <AppSectionLabel>What gets deleted</AppSectionLabel>
          <AppCard>
            <Item icon={User} title="Your profile" text="Name, phone, photo, date of birth, emergency contact and Aadhaar" />
            <Item icon={KeyRound} title="Your sign-in" text="Email / Google login for this account" />
            <Item
              icon={Wallet}
              title={plan!.walletBalance > 0 ? `${inr(plan!.walletBalance)} wallet balance` : 'Your wallet'}
              text={plan!.walletBalance > 0 ? 'This credit is lost and can’t be refunded or moved' : 'Wallet and its history'}
              warn={plan!.walletBalance > 0}
            />
            <Item
              icon={Gift}
              title="Referral code"
              text={plan!.referrals > 0 ? `Your code and ${plan!.referrals} referred ${plan!.referrals === 1 ? 'friend' : 'friends'} — pending rewards won’t be paid` : 'Your code stops working'}
              warn={plan!.referrals > 0}
            />
            {plan!.removedBookings > 0 && (
              <Item icon={CalendarX} title={`${plan!.removedBookings} unpaid ${plan!.removedBookings === 1 ? 'booking' : 'bookings'}`} text="Cancelled or unpaid bookings with no money on them" />
            )}
          </AppCard>

          {plan!.keptBookings > 0 && (
            <>
              <AppSectionLabel>What we keep</AppSectionLabel>
              <AppCard>
                <Item
                  icon={Archive}
                  title={`${plan!.keptBookings} paid ${plan!.keptBookings === 1 ? 'booking' : 'bookings'}`}
                  text="Kept for our accounts, tax and refund records, with the traveller details on them. They won’t be linked to any account, so download any tickets you need first."
                  last
                />
              </AppCard>
            </>
          )}

          <AppSectionLabel>Confirm</AppSectionLabel>
          <AppCard className="space-y-4 p-4">
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={understood}
                onChange={(e) => setUnderstood(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-red-600"
              />
              <span className="text-sm text-[#3F4454]">
                I understand my account will be permanently deleted
                {plan!.walletBalance > 0 && ` and I'll lose my ${inr(plan!.walletBalance)} wallet balance`}.
              </span>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-semibold text-[#3F4454]">
                Type <span className="font-mono font-bold text-red-600">DELETE</span> to confirm
              </span>
              <input
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                placeholder="DELETE"
                className="h-12 w-full rounded-xl border border-[#E4E1EE] bg-white px-4 font-mono text-[15px] tracking-wider outline-none transition-[border-color,box-shadow] focus:border-red-500 focus:ring-4 focus:ring-red-500/10"
              />
            </label>
            {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2.5 text-sm font-medium text-red-700">{error}</p>}
            <button
              type="button"
              onClick={remove}
              disabled={!confirmed || deleting}
              className="no-min-touch flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-red-600 text-[15px] font-bold text-white transition-[background-color,opacity] hover:bg-red-700 disabled:opacity-40"
            >
              {deleting ? <Loader2 className="h-5 w-5 animate-spin" /> : <Trash2 className="h-5 w-5" />}
              {deleting ? 'Deleting…' : 'Delete my account'}
            </button>
            <Link href="/profile" className="flex h-11 items-center justify-center rounded-2xl text-sm font-semibold text-[#5B6070] hover:bg-[#F6F5FB]">
              Keep my account
            </Link>
          </AppCard>
        </>
      )}
    </AppScreen>
  );
}

function Item({ icon: Icon, title, text, warn, last }: { icon: React.ElementType; title: string; text: string; warn?: boolean; last?: boolean }) {
  return (
    <div
      className={`relative flex gap-3 px-4 py-3.5 ${
        last ? '' : "after:absolute after:bottom-0 after:left-[64px] after:right-0 after:h-px after:bg-[#F1EFF7] after:content-[''] last:after:hidden"
      }`}
    >
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${warn ? 'bg-red-50 text-red-600' : 'bg-[#F4F2FA] text-[#5B6070]'}`}>
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <span className="min-w-0">
        <span className={`block text-[15px] font-semibold ${warn ? 'text-red-700' : ''}`}>{title}</span>
        <span className="block text-[13px] leading-snug text-[#5B6070]">{text}</span>
      </span>
    </div>
  );
}
