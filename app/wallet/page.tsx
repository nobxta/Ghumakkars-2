'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient, getSessionUser } from '@/lib/supabase/client';
import { Wallet, ArrowUpRight, ArrowDownLeft, Compass, Gift, ChevronRight, Info } from 'lucide-react';
import { WalletSkeleton } from '@/components/ui/Skeleton';
import AppScreen, { AppCard, AppSectionLabel } from '@/components/app/AppScreen';

interface WalletTxn {
  id: string;
  transaction_type: 'credit' | 'debit' | string;
  amount: number | string;
  balance_after: number | string | null;
  description: string | null;
  reference_type: string | null;
  reference_id: string | null;
  created_at: string;
}

const num = (v: unknown) => parseFloat(String(v ?? 0)) || 0;
const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

/** Human label for what a wallet entry was for (falls back to the stored description). */
const TYPE_LABEL: Record<string, string> = {
  referral_reward: 'Referral reward',
  referral_bonus: 'Sign-up bonus',
  booking_payment: 'Used for a booking',
  booking_refund: 'Refunded to wallet',
  refund: 'Refund',
};

export default function WalletPage() {
  const [balance, setBalance] = useState(0);
  const [transactions, setTransactions] = useState<WalletTxn[]>([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const [supabase] = useState(() => createClient());

  useEffect(() => {
    const fetchData = async () => {
      const { data: { user: currentUser } } = await getSessionUser(supabase);
      if (!currentUser) {
        router.push('/auth/signin?redirect=/wallet');
        return;
      }

      const [{ data: profileData }, { data: transactionsData }] = await Promise.all([
        supabase.from('profiles').select('wallet_balance').eq('id', currentUser.id).single(),
        supabase
          .from('wallet_transactions')
          .select('id, transaction_type, amount, balance_after, description, reference_type, reference_id, created_at')
          .eq('user_id', currentUser.id)
          .order('created_at', { ascending: false })
          .limit(50),
      ]);

      setBalance(num(profileData?.wallet_balance));
      setTransactions((transactionsData || []) as WalletTxn[]);
      setLoading(false);
    };

    fetchData();
  }, [router, supabase]);

  if (loading) {
    return <WalletSkeleton />;
  }

  const earned = transactions.filter((t) => t.transaction_type === 'credit').reduce((s, t) => s + num(t.amount), 0);
  const used = transactions.filter((t) => t.transaction_type === 'debit').reduce((s, t) => s + num(t.amount), 0);

  // Group history by month: "December 2026".
  const groups: { label: string; items: WalletTxn[] }[] = [];
  for (const t of transactions) {
    const label = new Date(t.created_at).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.items.push(t);
    else groups.push({ label, items: [t] });
  }

  return (
    <AppScreen title="Wallet" width="wide">
      <div className="lg:grid lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <div className="lg:sticky lg:top-28">
          {/* Balance card */}
          <div className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-[#7C3AED] via-[#6D28D9] to-[#4C1D95] p-5 text-white shadow-[0_18px_40px_-16px_rgba(91,33,182,0.6)] sm:p-6">
            <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
            <div className="pointer-events-none absolute -bottom-16 left-10 h-40 w-40 rounded-full bg-fuchsia-400/20 blur-2xl" />
            <div className="relative">
              <div className="flex items-center gap-2 text-sm font-semibold text-white/80">
                <Wallet className="h-4 w-4" /> Available balance
              </div>
              <p className="mt-2 text-[40px] font-extrabold leading-none tracking-tight tabular-nums">{inr(balance)}</p>
              {transactions.length > 0 && (
                <div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/15 pt-4 text-sm">
                  <div>
                    <p className="text-white/70">Earned</p>
                    <p className="font-bold tabular-nums">{inr(earned)}</p>
                  </div>
                  <div>
                    <p className="text-white/70">Used on trips</p>
                    <p className="font-bold tabular-nums">{inr(used)}</p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* How the wallet actually works */}
          <div className="mt-3 flex gap-3 rounded-[20px] border border-[#ECE9F6] bg-white p-4 text-[13px] leading-relaxed text-[#5B6070]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#6D28D9]" />
            <p>
              Wallet credit comes from referrals and refunds. You can use it to pay for any trip — just turn on
              <span className="font-semibold text-[#191b23]"> Use wallet balance</span> at checkout. It can&apos;t be withdrawn as cash.
            </p>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-3">
            <Link href="/trips" className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#6D28D9] text-sm font-bold text-white transition-colors hover:bg-[#5B21B6] active:scale-[0.98]">
              <Compass className="h-4 w-4" /> Book a trip
            </Link>
            <Link href="/referral" className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-[#E4DEF7] bg-white text-sm font-bold text-[#6D28D9] transition-colors hover:bg-[#F6F3FF] active:scale-[0.98]">
              <Gift className="h-4 w-4" /> Earn credit
            </Link>
          </div>
        </div>

        {/* History */}
        <div className="mt-2 lg:mt-0">
          {transactions.length === 0 ? (
            <>
              <AppSectionLabel>History</AppSectionLabel>
              <AppCard className="px-6 py-12 text-center">
                <span className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-[#EFE9FD] text-[#6D28D9]">
                  <Wallet className="h-7 w-7" />
                </span>
                <h2 className="font-bold">No wallet activity yet</h2>
                <p className="mx-auto mt-1 max-w-xs text-sm text-[#5B6070]">Referral rewards, refunds and wallet payments will show up here.</p>
              </AppCard>
            </>
          ) : (
            groups.map((g) => (
              <div key={g.label}>
                <AppSectionLabel>{g.label}</AppSectionLabel>
                <AppCard>
                  {g.items.map((t, i) => <TxnRow key={t.id} t={t} last={i === g.items.length - 1} />)}
                </AppCard>
              </div>
            ))
          )}
        </div>
      </div>
    </AppScreen>
  );
}

function TxnRow({ t, last }: { t: WalletTxn; last: boolean }) {
  const credit = t.transaction_type === 'credit';
  const title = (t.reference_type && TYPE_LABEL[t.reference_type]) || t.description || (credit ? 'Credit' : 'Debit');
  const sub = t.description && t.description !== title ? t.description : null;
  const when = new Date(t.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const bookingLink = t.reference_id && (t.reference_type === 'booking_payment' || t.reference_type === 'booking_refund') ? `/bookings/${t.reference_id}` : null;

  const inner = (
    <>
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${credit ? 'bg-green-50 text-green-600' : 'bg-[#F4F2FA] text-[#5B6070]'}`}>
        {credit ? <ArrowDownLeft className="h-[18px] w-[18px]" /> : <ArrowUpRight className="h-[18px] w-[18px]" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold">{title}</span>
        <span className="block truncate text-xs text-[#5B6070]">{sub ? `${sub} · ${when}` : when}</span>
      </span>
      <span className="shrink-0 text-right">
        <span className={`block text-[15px] font-bold tabular-nums ${credit ? 'text-green-600' : 'text-[#191b23]'}`}>
          {credit ? '+' : '−'}{inr(num(t.amount))}
        </span>
        {t.balance_after != null && <span className="block text-[11px] tabular-nums text-[#8A8FA0]">Bal {inr(num(t.balance_after))}</span>}
      </span>
      {bookingLink && <ChevronRight className="h-4 w-4 shrink-0 text-[#B8BCC8]" />}
    </>
  );
  const cls = `relative flex items-center gap-3 px-4 py-3.5 ${
    last ? '' : "after:absolute after:bottom-0 after:left-[68px] after:right-0 after:h-px after:bg-[#F1EFF7] after:content-['']"
  }`;
  return bookingLink ? (
    <Link href={bookingLink} className={`${cls} transition-colors hover:bg-[#F8F7FC] active:bg-[#F1EFFA]`}>{inner}</Link>
  ) : (
    <div className={cls}>{inner}</div>
  );
}
