'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Check, ChevronRight, Gift, Lock, Pencil, ShieldCheck, Smartphone, XCircle } from 'lucide-react';
import BrandWordmark from '@/components/BrandWordmark';
import { createClient } from '@/lib/supabase/client';

/*
 * "Finish your account" after Google sign-up, styled like a mobile app:
 * full-screen on phones (phone-sized frame on desktop), progress bar on top,
 * main button pinned to the bottom, number check as a slide-up sheet.
 */

const PURPLE = '#7C3AED';
const PURPLE_GRAD = 'linear-gradient(135deg,#7C3AED,#9333EA)';
const FIELD =
  'w-full h-14 px-4 text-[15px] rounded-2xl bg-[#F6F5FA] border-2 border-transparent text-[#0F172A] placeholder-[#A1A1B5] outline-none transition-all focus:bg-white focus:border-[#7C3AED] focus:ring-4 focus:ring-[rgba(124,58,237,0.08)]';
const PRIMARY =
  'w-full h-14 rounded-2xl text-white font-bold text-[15px] flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-40 disabled:active:scale-100';
const PRIMARY_STYLE = { background: PURPLE_GRAD, boxShadow: '0 10px 28px rgba(124,58,237,0.32)' };
const SECONDARY =
  'w-full h-14 rounded-2xl text-[15px] font-semibold text-[#0F172A] bg-[#F6F5FA] hover:bg-[#EFEDF6] transition-all active:scale-[0.98] flex items-center justify-center gap-2';

const GENDERS = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
];
const RELATIONS = ['Father', 'Mother', 'Brother', 'Sister', 'Friend', 'Other'];

// Local-only preview of these screens without a real Google sign-in.
const PREVIEW_ALLOWED = process.env.NODE_ENV === 'development';

function safeNext(raw: string | null) {
  return raw && raw.startsWith('/') && !raw.startsWith('//') && !raw.startsWith('/auth/') ? raw : '/';
}

const formatPhone = (digits: string) => `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;

type Loaded = {
  firstName: string;
  lastName: string;
  email: string;
  avatarUrl: string | null;
  hasPhone: boolean;
  canAddReferral: boolean;
};

type Step = 'details' | 'optional' | 'done';

const ANIMATIONS = `
@keyframes cp-in { from { opacity: 0; transform: translateX(24px); } to { opacity: 1; transform: none; } }
@keyframes cp-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes cp-sheet { from { transform: translateY(100%); } to { transform: none; } }
@keyframes cp-pop { 0% { transform: scale(0.4); opacity: 0; } 60% { transform: scale(1.08); opacity: 1; } 100% { transform: scale(1); } }
.cp-in { animation: cp-in .32s cubic-bezier(.2,.8,.2,1) both; }
.cp-fade { animation: cp-fade .2s ease-out both; }
.cp-sheet { animation: cp-sheet .34s cubic-bezier(.2,.8,.2,1) both; }
.cp-pop { animation: cp-pop .5s cubic-bezier(.2,.8,.2,1) both; }
@media (prefers-reduced-motion: reduce) { .cp-in, .cp-fade, .cp-sheet, .cp-pop { animation: none; } }
`;

export default function CompleteProfileClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = safeNext(searchParams.get('next'));
  const preview = PREVIEW_ALLOWED && searchParams.get('preview') === '1';

  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [step, setStep] = useState<Step>('details');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [gender, setGender] = useState('');
  const [dob, setDob] = useState('');
  const [emergencyName, setEmergencyName] = useState('');
  const [emergencyRelation, setEmergencyRelation] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const phoneRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (preview) {
      setLoaded({ firstName: 'Rahul', lastName: 'Sharma', email: 'rahul.sharma@gmail.com', avatarUrl: null, hasPhone: false, canAddReferral: true });
      setFirstName('Rahul');
      setLastName('Sharma');
      return;
    }
    (async () => {
      const res = await fetch('/api/auth/complete-profile', { cache: 'no-store' });
      if (res.status === 401) {
        router.replace('/auth/signin');
        return;
      }
      const data = (await res.json()) as Loaded;
      if (data.hasPhone) {
        router.replace(next);
        return;
      }
      setLoaded(data);
      setFirstName(data.firstName);
      setLastName(data.lastName);
    })().catch(() => setError('Could not load your account. Please refresh.'));
  }, [router, next, preview]);

  // Close the sheet with Escape.
  useEffect(() => {
    if (!confirmOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !saving && setConfirmOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmOpen, saving]);

  const phoneValid = /^[6-9]\d{9}$/.test(phone);
  const nameValid = firstName.trim().length >= 2;

  const reviewDetails = (e?: React.FormEvent) => {
    e?.preventDefault();
    setError('');
    if (!nameValid) return setError('Please enter your first name');
    if (!phoneValid) return setError('Enter a valid 10-digit mobile number');
    setConfirmOpen(true);
  };

  const editNumber = () => {
    setConfirmOpen(false);
    setTimeout(() => phoneRef.current?.focus(), 50);
  };

  const saveRequired = async () => {
    setError('');
    setSaving(true);
    if (preview) {
      await new Promise((r) => setTimeout(r, 600));
      if (referralCode) setNotice('Referral code applied');
      setSaving(false);
      setConfirmOpen(false);
      setStep('optional');
      return;
    }
    try {
      const res = await fetch('/api/auth/complete-profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ firstName: firstName.trim(), lastName: lastName.trim(), phone, referralCode }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not save. Please try again.');
        setConfirmOpen(false);
        return;
      }
      if (data.referralError) setNotice(data.referralError);
      else if (data.referralApplied) setNotice('Referral code applied');
      setConfirmOpen(false);
      setStep('optional');
    } catch {
      setError('Connection error. Please try again.');
      setConfirmOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const goOn = () => {
    setStep('done');
    if (preview) return;
    setTimeout(() => {
      router.replace(next);
      router.refresh();
    }, 1400);
  };

  const saveOptional = async () => {
    setError('');
    if (emergencyPhone && !/^\d{10}$/.test(emergencyPhone)) return setError('Emergency number must be 10 digits');
    const updates: Record<string, string> = {};
    if (gender) updates.gender = gender;
    if (dob) updates.date_of_birth = dob;
    if (emergencyName.trim()) updates.emergency_contact_name = emergencyName.trim();
    if (emergencyRelation) updates.emergency_contact_relation = emergencyRelation;
    if (emergencyPhone) updates.emergency_contact = emergencyPhone;
    if (Object.keys(updates).length === 0 || preview) return goOn();

    setSaving(true);
    const supabase = createClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const { error: updateError } = session
      ? await supabase.from('profiles').update(updates).eq('id', session.user.id)
      : { error: new Error('no session') };
    setSaving(false);
    if (updateError) return setError("Couldn't save these. You can skip and add them later.");
    goOn();
  };

  /* ── Loading ─────────────────────────────────────────────── */
  if (!loaded) {
    return (
      <Frame>
        <style>{ANIMATIONS}</style>
        <div className="flex flex-1 items-center justify-center p-8">
          {error ? (
            <p className="text-center text-sm text-[#991b1b]">{error}</p>
          ) : (
            <div className="h-10 w-10 animate-spin rounded-full border-[3px] border-purple-200 border-t-purple-600" />
          )}
        </div>
      </Frame>
    );
  }

  const ErrorBox = error ? (
    <div className="cp-fade mt-4 flex items-start gap-2 rounded-2xl bg-[#FEF2F2] p-3.5 text-sm text-[#991b1b]">
      <XCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
      <span className="break-words">{error}</span>
    </div>
  ) : null;

  const greetName = (firstName.trim() || loaded.firstName || '').split(/\s+/)[0];

  /* ── Done ────────────────────────────────────────────────── */
  if (step === 'done') {
    return (
      <Frame>
        <style>{ANIMATIONS}</style>
        <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
          <div className="cp-pop flex h-24 w-24 items-center justify-center rounded-full" style={{ background: PURPLE_GRAD, boxShadow: '0 16px 40px rgba(124,58,237,0.35)' }}>
            <Check className="h-12 w-12 text-white" strokeWidth={3} />
          </div>
          <h1 className="cp-fade mt-7 text-2xl font-extrabold tracking-tight text-[#0F172A]">Welcome aboard{greetName ? `, ${greetName}` : ''}!</h1>
          <p className="cp-fade mt-2 text-[15px] text-[#64748B]">Your account is ready. Let&apos;s find your next trip.</p>
          <div className="mt-8 flex items-center gap-2 text-sm text-[#A1A1B5]">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-purple-200 border-t-purple-600" /> Taking you in…
          </div>
        </div>
      </Frame>
    );
  }

  /* ── Optional extras ─────────────────────────────────────── */
  if (step === 'optional') {
    return (
      <Frame
        header={<TopBar progress={2} right={<button type="button" onClick={goOn} className="px-2 py-1 text-sm font-semibold text-[#64748B] hover:text-[#7C3AED]">Skip</button>} />}
        footer={
          <button type="button" onClick={saveOptional} disabled={saving} className={PRIMARY} style={PRIMARY_STYLE}>
            {saving ? <Spinner /> : <>Save &amp; finish <ChevronRight className="h-5 w-5" /></>}
          </button>
        }
      >
        <style>{ANIMATIONS}</style>
        <div key="optional" className="cp-in px-5 pb-6 pt-2">
          <span className="inline-flex rounded-full bg-[#F1F5F9] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-[#64748B]">Optional</span>
          <h1 className="mt-3 text-[26px] font-extrabold leading-tight tracking-tight text-[#0F172A]">A little about you</h1>
          <p className="mt-1.5 text-[15px] text-[#64748B]">Helps us look after you on trips.</p>

          {notice && (
            <div className="cp-fade mt-4 flex items-center gap-2 rounded-2xl bg-[#F5F3FF] px-3.5 py-3 text-sm font-medium text-[#5B21B6]">
              <Gift className="h-4 w-4 flex-shrink-0" /> {notice}
            </div>
          )}
          {ErrorBox}

          <div className="mt-6 space-y-6">
            <div>
              <p className="mb-2.5 text-sm font-semibold text-[#0F172A]">Gender</p>
              <div className="grid grid-cols-3 gap-2">
                {GENDERS.map((g) => (
                  <Chip key={g.value} active={gender === g.value} onClick={() => setGender(gender === g.value ? '' : g.value)}>
                    {g.label}
                  </Chip>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="cp-dob" className="mb-2.5 block text-sm font-semibold text-[#0F172A]">Date of birth</label>
              <input id="cp-dob" type="date" value={dob} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setDob(e.target.value)} className={`${FIELD} ${dob ? '' : 'text-[#A1A1B5]'}`} />
            </div>

            <div>
              <p className="mb-2.5 flex items-center gap-1.5 text-sm font-semibold text-[#0F172A]">
                <ShieldCheck className="h-4 w-4 text-[#7C3AED]" /> Emergency contact
              </p>
              <div className="space-y-2.5">
                <input type="text" value={emergencyName} onChange={(e) => setEmergencyName(e.target.value)} placeholder="Their name" aria-label="Emergency contact name" maxLength={60} className={FIELD} />
                <div className="flex flex-wrap gap-2">
                  {RELATIONS.map((r) => (
                    <Chip key={r} small active={emergencyRelation === r.toLowerCase()} onClick={() => setEmergencyRelation(emergencyRelation === r.toLowerCase() ? '' : r.toLowerCase())}>
                      {r}
                    </Chip>
                  ))}
                </div>
                <input
                  type="tel" inputMode="numeric" value={emergencyPhone}
                  onChange={(e) => setEmergencyPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="Their mobile number" aria-label="Emergency contact number" className={FIELD}
                />
              </div>
            </div>
          </div>
        </div>
      </Frame>
    );
  }

  /* ── Required details ────────────────────────────────────── */
  return (
    <Frame
      header={<TopBar progress={1} />}
      footer={
        <>
          <button type="button" onClick={() => reviewDetails()} disabled={!phoneValid || !nameValid} className={PRIMARY} style={PRIMARY_STYLE}>
            Continue <ChevronRight className="h-5 w-5" />
          </button>
          <p className="mt-2.5 flex items-center justify-center gap-1.5 text-xs text-[#A1A1B5]">
            <Lock className="h-3 w-3" /> Your number is never shared
          </p>
        </>
      }
      overlay={
        confirmOpen ? (
          <ConfirmSheet phone={phone} saving={saving} onYes={saveRequired} onEdit={editNumber} onClose={() => !saving && setConfirmOpen(false)} />
        ) : null
      }
    >
      <style>{ANIMATIONS}</style>
      <form key="details" onSubmit={reviewDetails} className="cp-in px-5 pb-6 pt-2">
        <div className="flex items-center gap-3.5">
          <div className="relative flex-shrink-0">
            {loaded.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={loaded.avatarUrl} alt="" referrerPolicy="no-referrer" className="h-14 w-14 rounded-full object-cover" />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-full text-xl font-bold text-white" style={{ background: PURPLE_GRAD }}>
                {(loaded.firstName || loaded.email || '?').charAt(0).toUpperCase()}
              </div>
            )}
            <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-white shadow ring-1 ring-[#EEF0F4]">
              <GoogleMark />
            </span>
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#10B981]">Signed in with Google</p>
            <p className="truncate text-sm font-semibold text-[#0F172A]">{loaded.email}</p>
          </div>
        </div>

        <h1 className="mt-6 text-[26px] font-extrabold leading-tight tracking-tight text-[#0F172A]">
          {greetName ? `Hi ${greetName} 👋` : 'Hi there 👋'}
        </h1>
        <p className="mt-1.5 text-[15px] text-[#64748B]">One quick step to finish your account.</p>

        {ErrorBox}

        <div className="mt-6 space-y-5">
          <div>
            <FieldLabel text="Your name" tag="required" />
            <div className="grid grid-cols-2 gap-2.5">
              <input type="text" value={firstName} onChange={(e) => setFirstName(e.target.value)} maxLength={50} placeholder="First name" aria-label="First name" autoComplete="given-name" className={FIELD} />
              <input type="text" value={lastName} onChange={(e) => setLastName(e.target.value)} maxLength={50} placeholder="Last name" aria-label="Last name" autoComplete="family-name" className={FIELD} />
            </div>
          </div>

          <div>
            <FieldLabel text="Mobile number" tag="required" htmlFor="cp-phone" />
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 flex -translate-y-1/2 items-center gap-1.5 text-[15px] font-semibold text-[#0F172A]">
                +91
              </span>
              <span className="pointer-events-none absolute left-[3.4rem] top-1/2 h-5 w-px -translate-y-1/2 bg-[#DCD9E6]" />
              <input
                ref={phoneRef}
                id="cp-phone" type="tel" inputMode="numeric" autoComplete="tel-national" autoFocus value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                maxLength={10} placeholder="10-digit number"
                className={`${FIELD} pl-[4.25rem] pr-12 text-[16px] font-medium tracking-wider ${phoneValid ? '!border-[#10B981] !bg-white' : ''}`}
              />
              {phoneValid && (
                <span className="cp-pop pointer-events-none absolute right-4 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-[#10B981]">
                  <Check className="h-3.5 w-3.5 text-white" strokeWidth={3.5} />
                </span>
              )}
            </div>
            <p className="mt-2 text-xs text-[#A1A1B5]">Booking updates come here on WhatsApp</p>
          </div>

          {loaded.canAddReferral && (
            <div>
              <FieldLabel text="Referral code" tag="optional" htmlFor="cp-ref" />
              <div className="relative">
                <Gift className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#A78BFA]" />
                <input
                  id="cp-ref" type="text" value={referralCode}
                  onChange={(e) => setReferralCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                  maxLength={20} placeholder="Have one? Enter it"
                  className={`${FIELD} pl-11 uppercase tracking-wide placeholder:normal-case placeholder:tracking-normal`}
                />
              </div>
            </div>
          )}
        </div>
        {/* Enter key submits */}
        <button type="submit" className="sr-only" aria-hidden="true" tabIndex={-1}>Continue</button>
      </form>
    </Frame>
  );
}

/* ── Building blocks ───────────────────────────────────────── */

function Frame({
  children,
  header,
  footer,
  overlay,
}: {
  children: React.ReactNode;
  header?: React.ReactNode;
  footer?: React.ReactNode;
  overlay?: React.ReactNode;
}) {
  return (
    <div className="min-h-[100svh] w-full bg-white md:flex md:items-center md:justify-center md:bg-[radial-gradient(circle_at_20%_10%,#EDE9FE,transparent_45%),radial-gradient(circle_at_85%_90%,#FAE8FF,transparent_45%)] md:bg-[#FAFAFC] md:p-8">
      <div className="relative flex min-h-[100svh] w-full flex-col bg-white md:overflow-hidden md:min-h-0 md:h-[780px] md:max-h-[calc(100svh-4rem)] md:w-[420px] md:rounded-[32px] md:shadow-[0_24px_70px_rgba(15,23,42,0.12)] md:ring-1 md:ring-[#EEEAF6]">
        {header}
        <main className="flex flex-1 flex-col overflow-y-auto">{children}</main>
        {footer && (
          <div className="sticky bottom-0 border-t border-[#F1EFF7] bg-white/90 px-5 pt-3 backdrop-blur pb-[max(1rem,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
        {overlay}
      </div>
    </div>
  );
}

function TopBar({ progress, right }: { progress: 1 | 2; right?: React.ReactNode }) {
  return (
    <div className="sticky top-0 z-10 bg-white/90 px-5 pb-3 backdrop-blur pt-[max(0.75rem,env(safe-area-inset-top))]">
      <div className="flex h-10 items-center justify-between">
        <BrandWordmark className="h-5" priority />
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold tabular-nums text-[#A1A1B5]">{progress}/2</span>
          {right}
        </div>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        {[1, 2].map((n) => (
          <div key={n} className="h-1 overflow-hidden rounded-full bg-[#EEECF5]">
            <div className="h-full rounded-full transition-all duration-500" style={{ width: n <= progress ? '100%' : '0%', background: PURPLE }} />
          </div>
        ))}
      </div>
    </div>
  );
}

function ConfirmSheet({
  phone,
  saving,
  onYes,
  onEdit,
  onClose,
}: {
  phone: string;
  saving: boolean;
  onYes: () => void;
  onEdit: () => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end md:absolute" role="dialog" aria-modal="true" aria-labelledby="cp-confirm-title">
      <button type="button" aria-label="Close" onClick={onClose} className="cp-fade absolute inset-0 bg-[#0F172A]/40 backdrop-blur-[2px]" />
      <div className="cp-sheet relative w-full rounded-t-[28px] bg-white px-5 pt-3 shadow-[0_-12px_40px_rgba(15,23,42,0.15)] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto mb-5 h-1.5 w-10 rounded-full bg-[#E5E3EE]" />
        <div className="text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F5F3FF]">
            <Smartphone className="h-7 w-7 text-[#7C3AED]" />
          </div>
          <h2 id="cp-confirm-title" className="mt-4 text-lg font-bold text-[#0F172A]">Is this number correct?</h2>
          <p className="mt-2 text-[28px] font-extrabold tracking-wide text-[#0F172A] tabular-nums">{formatPhone(phone)}</p>
          <p className="mt-1.5 text-sm text-[#64748B]">We&apos;ll send booking updates here.</p>
        </div>
        <div className="mt-6 space-y-2.5">
          <button type="button" onClick={onYes} disabled={saving} className={PRIMARY} style={PRIMARY_STYLE}>
            {saving ? <Spinner /> : <><Check className="h-5 w-5" strokeWidth={3} /> Yes, that&apos;s right</>}
          </button>
          <button type="button" onClick={onEdit} disabled={saving} className={SECONDARY}>
            <Pencil className="h-4 w-4" /> Edit number
          </button>
        </div>
      </div>
    </div>
  );
}

function Chip({ active, onClick, children, small }: { active: boolean; onClick: () => void; children: React.ReactNode; small?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`${small ? 'h-10 px-4 text-sm' : 'h-12 text-[15px]'} rounded-2xl font-semibold transition-all active:scale-95 ${
        active ? 'bg-[#7C3AED] text-white shadow-[0_6px_16px_rgba(124,58,237,0.3)]' : 'bg-[#F6F5FA] text-[#334155] hover:bg-[#EFEDF6]'
      }`}
    >
      {children}
    </button>
  );
}

function FieldLabel({ text, tag, htmlFor }: { text: string; tag: 'required' | 'optional'; htmlFor?: string }) {
  return (
    <div className="mb-2 flex items-center justify-between">
      <label htmlFor={htmlFor} className="text-sm font-semibold text-[#0F172A]">{text}</label>
      {tag === 'required' ? (
        <span className="rounded-full bg-[#FEF2F2] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#DC2626]">Required</span>
      ) : (
        <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#64748B]">Optional</span>
      )}
    </div>
  );
}

function Spinner() {
  return <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" />;
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="h-3.5 w-3.5" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
