'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient, getSessionUser } from '@/lib/supabase/client';
import {
  Calendar, Gift, Wallet, ChevronRight, Mail, Phone, Pencil, ShieldCheck,
  MessageCircle, FileText, LogOut, Users, Loader2, Shield, RotateCcw, Trash2,
} from 'lucide-react';
import { ProfileSkeleton } from '@/components/ui/Skeleton';
import AppScreen, { AppCard, AppSectionLabel } from '@/components/app/AppScreen';
import { CONTACT } from '@/lib/contact';

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

export default function ProfilePage() {
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [tripCount, setTripCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);
  const router = useRouter();
  const [supabase] = useState(() => createClient());

  useEffect(() => {
    const getUser = async () => {
      const { data: { user } } = await getSessionUser(supabase);
      if (!user) {
        router.push('/auth/signin?redirect=/profile');
        return;
      }
      setUser(user);

      const [{ data: profileData }, { count }] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', user.id).single(),
        supabase.from('bookings').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
      ]);

      setProfile(profileData);
      setTripCount(count ?? 0);
      setLoading(false);
    };

    getUser();
  }, [router, supabase]);

  const signOut = async () => {
    setSigningOut(true);
    await supabase.auth.signOut();
    router.push('/');
    router.refresh();
  };

  if (loading) {
    return <ProfileSkeleton />;
  }

  const name = profile?.full_name || [profile?.first_name, profile?.last_name].filter(Boolean).join(' ') || user.user_metadata?.full_name || 'Traveller';
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w: string) => w[0]?.toUpperCase()).join('') || 'G';
  const email = profile?.email || user.email;
  const phone = profile?.phone || profile?.phone_number;
  const wallet = Number(profile?.wallet_balance) || 0;

  // What's still missing from the profile — each item opens the edit screen.
  const missing = [
    !phone && 'phone number',
    !profile?.emergency_contact && 'emergency contact',
    !profile?.date_of_birth && 'date of birth',
  ].filter(Boolean) as string[];

  return (
    <AppScreen title="Profile" width="wide">
      <div className="lg:grid lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] lg:items-start lg:gap-8">
        {/* ───── Identity ───── */}
        <div className="lg:sticky lg:top-28">
          <AppCard className="p-5">
            <div className="flex items-center gap-4">
              {profile?.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={profile.avatar_url} alt="" className="h-16 w-16 shrink-0 rounded-full object-cover ring-4 ring-[#EFE9FD]" />
              ) : (
                <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#7C3AED] to-[#5B21B6] text-xl font-bold text-white ring-4 ring-[#EFE9FD]">
                  {initials}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-lg font-extrabold leading-tight">{name}</h2>
                {email && (
                  <p className="mt-1 flex min-w-0 items-center gap-1.5 text-[13px] text-[#5B6070]">
                    <Mail className="h-3.5 w-3.5 shrink-0 text-[#9AA0AE]" /><span className="truncate">{email}</span>
                  </p>
                )}
                {phone && (
                  <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-[#5B6070]">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-[#9AA0AE]" />{phone}
                  </p>
                )}
              </div>
            </div>
            <Link
              href="/profile/edit"
              className="mt-4 flex h-11 items-center justify-center gap-2 rounded-2xl bg-[#F1EFFA] text-sm font-bold text-[#6D28D9] transition-colors hover:bg-[#E7E2F8]"
            >
              <Pencil className="h-4 w-4" /> Edit profile
            </Link>
          </AppCard>

          {/* Real numbers: wallet balance + bookings made */}
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Link href="/wallet" className="rounded-[20px] border border-[#ECE9F6] bg-white p-4 transition-shadow hover:shadow-md active:scale-[0.98]">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 text-orange-600"><Wallet className="h-[18px] w-[18px]" /></span>
              <p className="mt-3 text-xl font-extrabold tabular-nums">{inr(wallet)}</p>
              <p className="text-xs font-medium text-[#5B6070]">Wallet balance</p>
            </Link>
            <Link href="/bookings" className="rounded-[20px] border border-[#ECE9F6] bg-white p-4 transition-shadow hover:shadow-md active:scale-[0.98]">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFE9FD] text-[#6D28D9]"><Calendar className="h-[18px] w-[18px]" /></span>
              <p className="mt-3 text-xl font-extrabold tabular-nums">{tripCount ?? 0}</p>
              <p className="text-xs font-medium text-[#5B6070]">{tripCount === 1 ? 'Booking' : 'Bookings'}</p>
            </Link>
          </div>

          {missing.length > 0 && (
            <Link
              href="/profile/edit"
              className="mt-3 flex items-center gap-3 rounded-[20px] border border-amber-200 bg-amber-50 p-4 text-amber-900 transition-colors hover:bg-amber-100/70"
            >
              <ShieldCheck className="h-5 w-5 shrink-0 text-amber-600" />
              <span className="min-w-0 flex-1 text-[13px] leading-snug">
                <span className="block font-bold">Complete your profile</span>
                Add your {missing.join(', ').replace(/, ([^,]*)$/, ' and $1')} for smoother trip check-in.
              </span>
              <ChevronRight className="h-4 w-4 shrink-0" />
            </Link>
          )}
        </div>

        {/* ───── Menu ───── */}
        <div className="mt-2 lg:mt-0">
          <AppSectionLabel>Account</AppSectionLabel>
          <AppCard>
            <MenuRow href="/bookings" icon={Calendar} tint="bg-[#EFE9FD] text-[#6D28D9]" title="My bookings" text="Trips, payments and tickets" />
            <MenuRow href="/wallet" icon={Wallet} tint="bg-orange-50 text-orange-600" title="Wallet" text={`${inr(wallet)} available to use at checkout`} />
            <MenuRow href="/referral" icon={Gift} tint="bg-green-50 text-green-600" title="Refer & earn" text="Invite friends, both of you get wallet credit" />
            <MenuRow href="/profile/edit" icon={Users} tint="bg-blue-50 text-blue-600" title="Personal details" text="Name, phone, emergency contact, ID" last />
          </AppCard>

          {profile?.role === 'admin' && (
            <>
              <AppSectionLabel>Team</AppSectionLabel>
              <AppCard>
                <MenuRow href="/admin" icon={Shield} tint="bg-slate-100 text-slate-700" title="Admin panel" text="Manage trips, bookings and payments" last />
              </AppCard>
            </>
          )}

          <AppSectionLabel>Help</AppSectionLabel>
          <AppCard>
            <MenuRow href={CONTACT.whatsappLink} external icon={MessageCircle} tint="bg-emerald-50 text-emerald-600" title="Chat with us on WhatsApp" text={CONTACT.phoneDisplay} />
            <MenuRow href={`mailto:${CONTACT.supportEmail}`} external icon={Mail} tint="bg-sky-50 text-sky-600" title="Email support" text={CONTACT.supportEmail} last />
          </AppCard>

          <AppSectionLabel>Policies</AppSectionLabel>
          <AppCard>
            <MenuRow href="/cancellation-policy" icon={RotateCcw} tint="bg-gray-100 text-gray-600" title="Cancellation policy" />
            <MenuRow href="/refund-policy" icon={Wallet} tint="bg-gray-100 text-gray-600" title="Refund policy" />
            <MenuRow href="/terms" icon={FileText} tint="bg-gray-100 text-gray-600" title="Terms & conditions" />
            <MenuRow href="/privacy-policy" icon={ShieldCheck} tint="bg-gray-100 text-gray-600" title="Privacy policy" last />
          </AppCard>

          <button
            type="button"
            onClick={signOut}
            disabled={signingOut}
            className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-red-100 bg-white text-sm font-bold text-red-600 transition-colors hover:bg-red-50 disabled:opacity-60"
          >
            {signingOut ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
            Sign out
          </button>
          <Link
            href="/profile/delete"
            className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-2xl text-[13px] font-semibold text-[#8A8FA0] transition-colors hover:bg-red-50 hover:text-red-600"
          >
            <Trash2 className="h-4 w-4" /> Delete account
          </Link>
        </div>
      </div>
    </AppScreen>
  );
}

function MenuRow({ href, icon: Icon, tint, title, text, external, last }: {
  href: string; icon: React.ElementType; tint: string; title: string; text?: string; external?: boolean; last?: boolean;
}) {
  const inner = (
    <>
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tint}`}><Icon className="h-[18px] w-[18px]" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold">{title}</span>
        {text && <span className="block truncate text-xs text-[#5B6070]">{text}</span>}
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-[#B8BCC8]" />
    </>
  );
  const cls = `relative flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-[#F8F7FC] active:bg-[#F1EFFA] ${
    last ? '' : "after:absolute after:bottom-0 after:left-16 after:right-0 after:h-px after:bg-[#F1EFF7] after:content-['']"
  }`;
  return external ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>{inner}</a>
  ) : (
    <Link href={href} className={cls}>{inner}</Link>
  );
}
