'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createClient, getSessionUser } from '@/lib/supabase/client';
import { Gift, Copy, Check, Share2, UserPlus, Ticket, Wallet, Clock, CheckCircle2, Link2 } from 'lucide-react';
import { ReferralSkeleton } from '@/components/ui/Skeleton';
import AppScreen, { AppCard, AppSectionLabel } from '@/components/app/AppScreen';

interface Referral {
  id: string;
  reward_status: string;
  reward_amount: number | string | null;
  created_at: string;
  credited_at: string | null;
  referred_user_name: string | null;
  referred_user_email: string | null;
}

const num = (v: unknown) => parseFloat(String(v ?? 0)) || 0;
const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

/** a****@gmail.com — enough to recognise a friend without printing their full address. */
function maskEmail(email: string) {
  const [user, domain] = email.split('@');
  if (!domain) return email;
  return `${user.slice(0, 1)}${'•'.repeat(Math.max(2, Math.min(user.length - 1, 5)))}@${domain}`;
}

export default function ReferralPage() {
  const [code, setCode] = useState<string | null>(null);
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const [rewardAmount, setRewardAmount] = useState<number | null>(null);
  const [friendRewardAmount, setFriendRewardAmount] = useState<number | null>(null);
  const router = useRouter();
  const [supabase] = useState(() => createClient());

  useEffect(() => {
    const fetchData = async () => {
      const rewardPromise = fetch('/api/referral/reward-amount')
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!d) return;
          setRewardAmount(num(d.rewardAmount) || null);
          setFriendRewardAmount(num(d.friendRewardAmount) || null);
        })
        .catch(() => {});

      const { data: { user: currentUser } } = await getSessionUser(supabase);
      if (!currentUser) {
        router.push('/auth/signin?redirect=/referral');
        return;
      }

      const [{ data: profileData }, { data: referralsData }] = await Promise.all([
        supabase.from('profiles').select('referral_code').eq('id', currentUser.id).single(),
        supabase
          .from('referrals')
          .select('id, reward_status, reward_amount, created_at, credited_at, referred_user_name, referred_user_email')
          .eq('referrer_id', currentUser.id)
          .order('created_at', { ascending: false }),
        rewardPromise,
      ]);

      setCode(profileData?.referral_code || null);
      setReferrals((referralsData || []) as Referral[]);
      setLoading(false);
    };

    fetchData();
  }, [router, supabase]);

  if (loading) {
    return <ReferralSkeleton />;
  }

  const link = code ? `${window.location.origin}/auth/signup?ref=${encodeURIComponent(code)}` : '';
  const shareText = code
    ? `Join me on Ghumakkars for budget group trips across India! Sign up with my code ${code}${friendRewardAmount ? ` and get ${inr(friendRewardAmount)} in your wallet` : ''}: ${link}`
    : '';

  const copy = async (what: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(what === 'code' ? code! : link);
      setCopied(what);
      setTimeout(() => setCopied(null), 2000);
    } catch { /* clipboard blocked */ }
  };

  const share = async () => {
    if (navigator.share) {
      try { await navigator.share({ title: 'Ghumakkars', text: shareText }); } catch { /* dismissed */ }
    } else {
      copy('link');
    }
  };

  const credited = referrals.filter((r) => r.reward_status === 'credited');
  const pending = referrals.filter((r) => r.reward_status === 'pending');
  const earned = credited.reduce((s, r) => s + num(r.reward_amount), 0);
  const waiting = pending.reduce((s, r) => s + (num(r.reward_amount) || rewardAmount || 0), 0);

  return (
    <AppScreen title="Refer & earn" back="/profile" width="wide">
      <div className="lg:grid lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <div className="lg:sticky lg:top-28">
          {/* Offer + code */}
          <div className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-[#7C3AED] via-[#6D28D9] to-[#4C1D95] p-5 text-white shadow-[0_18px_40px_-16px_rgba(91,33,182,0.6)] sm:p-6">
            <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-white/10 blur-2xl" />
            <div className="relative">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
                <Gift className="h-5 w-5" />
              </span>
              <h2 className="mt-3 text-[22px] font-extrabold leading-tight">
                {rewardAmount ? <>Get {inr(rewardAmount)} for every friend who books</> : <>Invite friends, earn wallet credit</>}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-white/85">
                {friendRewardAmount
                  ? <>Your friend gets {inr(friendRewardAmount)} too. Rewards land in your wallet after their first booking.</>
                  : <>Rewards land in your wallet after your friend&apos;s first booking.</>}
              </p>

              {code ? (
                <>
                  <button
                    type="button"
                    onClick={() => copy('code')}
                    className="no-min-touch mt-5 flex w-full items-center justify-between gap-3 rounded-2xl border border-dashed border-white/40 bg-white/10 px-4 py-3 text-left transition-colors hover:bg-white/15"
                    aria-label={`Copy referral code ${code}`}
                  >
                    <span>
                      <span className="block text-[11px] font-semibold uppercase tracking-wider text-white/70">Your code</span>
                      <span className="block font-mono text-2xl font-bold tracking-[0.12em]">{code}</span>
                    </span>
                    <span className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-[#6D28D9]">
                      {copied === 'code' ? <><Check className="h-3.5 w-3.5" /> Copied</> : <><Copy className="h-3.5 w-3.5" /> Copy</>}
                    </span>
                  </button>
                  <div className="mt-3 grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={share}
                      className="no-min-touch flex h-12 items-center justify-center gap-2 rounded-2xl bg-white text-sm font-bold text-[#6D28D9] transition-transform active:scale-[0.97]"
                    >
                      <Share2 className="h-4 w-4" /> Share
                    </button>
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#25D366] text-sm font-bold text-white transition-transform active:scale-[0.97]"
                    >
                      <WhatsAppIcon /> WhatsApp
                    </a>
                  </div>
                  <button
                    type="button"
                    onClick={() => copy('link')}
                    className="no-min-touch mt-3 flex w-full items-center justify-center gap-1.5 text-xs font-semibold text-white/80 hover:text-white"
                  >
                    {copied === 'link' ? <><Check className="h-3.5 w-3.5" /> Link copied</> : <><Link2 className="h-3.5 w-3.5" /> Copy invite link</>}
                  </button>
                </>
              ) : (
                <p className="mt-5 rounded-2xl bg-white/10 px-4 py-3 text-sm">
                  Your referral code isn&apos;t ready yet. Please contact support and we&apos;ll set it up.
                </p>
              )}
            </div>
          </div>

          {/* Real totals */}
          <div className="mt-3 grid grid-cols-3 gap-2.5">
            <Stat label="Invited" value={String(referrals.length)} />
            <Stat label="Earned" value={inr(earned)} tone="text-green-600" />
            <Stat label="Pending" value={inr(waiting)} tone="text-amber-600" />
          </div>
        </div>

        <div className="mt-2 lg:mt-0">
          {/* Friends */}
          <AppSectionLabel>Your friends</AppSectionLabel>
          {referrals.length === 0 ? (
            <AppCard className="px-6 py-10 text-center">
              <span className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-[#EFE9FD] text-[#6D28D9]">
                <UserPlus className="h-7 w-7" />
              </span>
              <h2 className="font-bold">No one has joined yet</h2>
              <p className="mx-auto mt-1 max-w-xs text-sm text-[#5B6070]">Friends who sign up with your code will show up here.</p>
            </AppCard>
          ) : (
            <AppCard>
              {referrals.map((r, i) => {
                const name = r.referred_user_name?.trim() || (r.referred_user_email ? maskEmail(r.referred_user_email) : 'A friend');
                const done = r.reward_status === 'credited';
                const isPending = r.reward_status === 'pending';
                const joined = new Date(r.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
                return (
                  <div
                    key={r.id}
                    className={`relative flex items-center gap-3 px-4 py-3.5 ${
                      i === referrals.length - 1 ? '' : "after:absolute after:bottom-0 after:left-[68px] after:right-0 after:h-px after:bg-[#F1EFF7] after:content-['']"
                    }`}
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EFE9FD] text-sm font-bold text-[#6D28D9]">
                      {name.charAt(0).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold">{name}</span>
                      <span className="block text-xs text-[#5B6070]">Joined {joined}</span>
                    </span>
                    {done ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-green-50 px-2.5 py-1 text-xs font-bold text-green-700">
                        <CheckCircle2 className="h-3.5 w-3.5" /> +{inr(num(r.reward_amount))}
                      </span>
                    ) : isPending ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700">
                        <Clock className="h-3.5 w-3.5" /> Awaiting booking
                      </span>
                    ) : (
                      <span className="shrink-0 rounded-full bg-gray-100 px-2.5 py-1 text-xs font-bold text-gray-600">No reward</span>
                    )}
                  </div>
                );
              })}
            </AppCard>
          )}

          {/* How it works */}
          <AppSectionLabel>How it works</AppSectionLabel>
          <AppCard>
            <Step n={1} icon={Share2} title="Share your code" text="Send your code or invite link to friends." />
            <Step n={2} icon={UserPlus} title="They sign up" text="Your friend creates an account using your code." />
            <Step n={3} icon={Ticket} title="They book a trip" text="The reward unlocks on their first booking." />
            <Step
              n={4}
              icon={Wallet}
              title="You both get credit"
              text={rewardAmount && friendRewardAmount ? `${inr(rewardAmount)} to you, ${inr(friendRewardAmount)} to your friend — use it on any trip.` : 'Credit goes to both wallets — use it on any trip.'}
              last
            />
          </AppCard>
        </div>
      </div>
    </AppScreen>
  );
}

function Stat({ label, value, tone = 'text-[#191b23]' }: { label: string; value: string; tone?: string }) {
  return (
    <div className="min-w-0 rounded-[18px] border border-[#ECE9F6] bg-white px-3 py-3 text-center">
      <p className={`truncate text-lg font-extrabold tabular-nums ${tone}`}>{value}</p>
      <p className="text-[11px] font-semibold text-[#5B6070]">{label}</p>
    </div>
  );
}

function Step({ n, icon: Icon, title, text, last }: { n: number; icon: React.ElementType; title: string; text: string; last?: boolean }) {
  return (
    <div className="relative flex gap-3 px-4 py-3.5">
      {!last && <span className="absolute bottom-0 left-[35px] top-[52px] w-px bg-[#ECE9F6]" aria-hidden />}
      <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EFE9FD] text-[#6D28D9]">
        <Icon className="h-4 w-4" />
        <span className="absolute -right-1.5 -top-1.5 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[#6D28D9] text-[10px] font-bold leading-none text-white ring-2 ring-white">{n}</span>
      </span>
      <span className="min-w-0">
        <span className="block text-[15px] font-semibold">{title}</span>
        <span className="block text-[13px] leading-snug text-[#5B6070]">{text}</span>
      </span>
    </div>
  );
}

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
      <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.07c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2.01-1.42.25-.7.25-1.29.17-1.42-.07-.12-.27-.2-.57-.34M12.05 21.5h-.01a9.4 9.4 0 0 1-4.8-1.31l-.34-.2-3.57.94.95-3.48-.22-.36a9.43 9.43 0 0 1-1.45-5.03c0-5.2 4.24-9.44 9.45-9.44a9.4 9.4 0 0 1 6.68 2.77 9.38 9.38 0 0 1 2.76 6.68c0 5.21-4.24 9.44-9.45 9.44M20.08 3.9A11.3 11.3 0 0 0 12.05.56C5.8.56.71 5.65.7 11.9c0 2 .52 3.95 1.51 5.67L.6 23.44l6-1.57a11.3 11.3 0 0 0 5.43 1.38h.01c6.25 0 11.34-5.09 11.35-11.34a11.28 11.28 0 0 0-3.31-8.02" />
    </svg>
  );
}
