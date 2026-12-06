'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { createClient, getSessionUser } from '@/lib/supabase/client';
import { Camera, Check, Loader2, Mail, Lock, AlertCircle, X, ChevronRight, ShieldCheck } from 'lucide-react';
import { ProfileEditSkeleton } from '@/components/ui/Skeleton';
import AppScreen from '@/components/app/AppScreen';
import AppSheet from '@/components/app/AppSheet';

const GENDERS = [
  { value: 'male', label: 'Male', symbol: '♂' },
  { value: 'female', label: 'Female', symbol: '♀' },
  { value: 'other', label: 'Other', symbol: '⚧' },
];
const GENDER_PRIVATE = 'prefer-not-to-say';
const RELATIONS = [
  { value: 'father', label: 'Father' },
  { value: 'mother', label: 'Mother' },
  { value: 'brother', label: 'Brother' },
  { value: 'sister', label: 'Sister' },
  { value: 'spouse', label: 'Spouse' },
  { value: 'relative', label: 'Relative' },
  { value: 'friend', label: 'Friend' },
  { value: 'other', label: 'Other' },
];

/** Tiny tap feedback on phones. */
const tick = () => {
  if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) navigator.vibrate?.(8);
};

/** Borderless input that sits inside a grouped row. */
const FIELD =
  'block h-7 w-full border-0 bg-transparent p-0 text-[16px] text-[#191b23] outline-none placeholder:text-[#B3B7C3] focus:ring-0';
/** Boxed input, used inside sheets. */
const BOXED =
  'h-12 w-full rounded-xl border border-[#E4E1EE] bg-white px-4 text-[16px] text-[#191b23] outline-none transition-[border-color,box-shadow] placeholder:text-[#A3A7B5] focus:border-[#7C3AED] focus:ring-4 focus:ring-[#7C3AED]/10 disabled:bg-[#F6F5FB] disabled:text-[#5B6070]';

type Form = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  alternativeNumber: string;
  aadhaarId: string;
  gender: string;
  dateOfBirth: string;
  emergencyContactName: string;
  emergencyContactRelation: string;
  emergencyContact: string;
};

const digits10 = (v: string) => v.replace(/\D/g, '').slice(0, 10);

export default function EditProfilePage() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [typing, setTyping] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [supabase] = useState(() => createClient());

  // Change email: enter the new address → we email it a code → verify.
  const [emailStep, setEmailStep] = useState<'closed' | 'enter' | 'otp'>('closed');
  const [newEmail, setNewEmail] = useState('');
  const [emailOTP, setEmailOTP] = useState('');
  const [emailBusy, setEmailBusy] = useState(false);

  // Change password: confirm → code goes to the current email → set a new password.
  const [pwStep, setPwStep] = useState<'closed' | 'start' | 'otp'>('closed');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordOTP, setPasswordOTP] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  const [form, setForm] = useState<Form>({
    firstName: '', lastName: '', email: '', phone: '', alternativeNumber: '', aadhaarId: '',
    gender: '', dateOfBirth: '', emergencyContactName: '', emergencyContactRelation: '', emergencyContact: '',
  });
  const [initial, setInitial] = useState<Form | null>(null);
  const set = (k: keyof Form, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const dirty = !!initial && JSON.stringify(initial) !== JSON.stringify(form);

  useEffect(() => {
    const getUser = async () => {
      const { data: { user } } = await getSessionUser(supabase);
      if (!user) {
        router.push('/auth/signin?redirect=/profile/edit');
        return;
      }
      setUser(user);

      const { data: p } = await supabase.from('profiles').select('*').eq('id', user.id).single();
      const aad = String(p?.aadhaar_id || '').replace(/\D/g, '');
      const rel = String(p?.emergency_contact_relation || '');
      const next: Form = {
        firstName: p?.first_name || user.user_metadata?.first_name || '',
        lastName: p?.last_name || user.user_metadata?.last_name || '',
        email: p?.email || user.email || '',
        phone: p?.phone || p?.phone_number || user.user_metadata?.phone || '',
        alternativeNumber: p?.alternative_number || '',
        aadhaarId: aad.replace(/(\d{4})(?=\d)/g, '$1 ').trim(),
        gender: p?.gender || '',
        dateOfBirth: p?.date_of_birth || '',
        emergencyContactName: p?.emergency_contact_name || '',
        // Stored relations may differ in case ("Father" vs "father").
        emergencyContactRelation: RELATIONS.some((r) => r.value === rel.toLowerCase()) ? rel.toLowerCase() : rel,
        emergencyContact: p?.emergency_contact || '',
      };
      setForm(next);
      setInitial(next);
      setAvatarUrl(p?.avatar_url || null);
      setLoading(false);
    };

    getUser();
  }, [router, supabase]);

  // Toasts disappear on their own.
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.tone === 'ok' ? 2600 : 5000);
    return () => clearTimeout(t);
  }, [toast]);

  // Warn before closing the tab / reloading with unsaved edits.
  useEffect(() => {
    if (!dirty) return;
    const onUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, [dirty]);

  // On phones, tuck the bottom Save bar away while the keyboard is up
  // (Save stays in the app bar).
  useEffect(() => {
    if (!window.matchMedia('(pointer: coarse)').matches) return;
    const isField = (el: EventTarget | null) => el instanceof HTMLElement && el.matches('input:not([type=checkbox]):not([type=file]), textarea');
    const onIn = (e: FocusEvent) => { if (isField(e.target)) setTyping(true); };
    const onOut = () => setTimeout(() => setTyping(isField(document.activeElement)), 50);
    document.addEventListener('focusin', onIn);
    document.addEventListener('focusout', onOut);
    return () => { document.removeEventListener('focusin', onIn); document.removeEventListener('focusout', onOut); };
  }, []);

  const ok = (text: string) => setToast({ tone: 'ok', text });
  const err = (text: string) => setToast({ tone: 'err', text });

  const leave = () => {
    const fromSite = document.referrer.startsWith(window.location.origin);
    if (fromSite && window.history.length > 1) router.back();
    else router.push('/profile');
  };
  const requestBack = () => (dirty ? setDiscardOpen(true) : leave());

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) return err('Please choose an image file');
    if (file.size > 5 * 1024 * 1024) return err('Image must be smaller than 5 MB');

    setUploadingAvatar(true);
    try {
      const body = new FormData();
      body.append('file', file);
      const response = await fetch('/api/profile/upload-avatar', { method: 'POST', body });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to upload photo');
      setAvatarUrl(data.url);
      ok('Profile photo updated');
    } catch (e: any) {
      err(e.message || 'Failed to upload photo');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const sendEmailCode = async () => {
    const email = newEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err('Enter a valid email address');
    if (email === form.email.toLowerCase()) return err('That is already your email');
    setEmailBusy(true);
    try {
      const response = await fetch('/api/profile/change-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send-otp', email }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to send code');
      setEmailStep('otp');
      ok(`Code sent to ${email}`);
    } catch (e: any) {
      err(e.message || 'Failed to send code');
    } finally {
      setEmailBusy(false);
    }
  };

  const verifyEmail = async () => {
    if (emailOTP.length !== 6) return err('Enter the 6-digit code');
    setEmailBusy(true);
    try {
      const email = newEmail.trim().toLowerCase();
      const response = await fetch('/api/profile/change-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'verify-and-update', email, otp: emailOTP }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not verify the code');
      set('email', email);
      setInitial((i) => (i ? { ...i, email } : i));
      closeEmail();
      ok('Email updated');
      router.refresh();
    } catch (e: any) {
      err(e.message || 'Could not verify the code');
    } finally {
      setEmailBusy(false);
    }
  };

  const closeEmail = () => { setEmailStep('closed'); setNewEmail(''); setEmailOTP(''); };

  const sendPasswordCode = async () => {
    setPwBusy(true);
    try {
      const response = await fetch('/api/profile/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send-otp' }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to send code');
      setPwStep('otp');
      ok(`Code sent to ${form.email}`);
    } catch (e: any) {
      err(e.message || 'Failed to send code');
    } finally {
      setPwBusy(false);
    }
  };

  const updatePassword = async () => {
    if (passwordOTP.length !== 6) return err('Enter the 6-digit code');
    if (newPassword.length < 6) return err('Password must be at least 6 characters');
    if (newPassword !== confirmPassword) return err('Passwords do not match');
    setPwBusy(true);
    try {
      const response = await fetch('/api/profile/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'verify-and-update', otp: passwordOTP, newPassword }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not update password');
      closePassword();
      ok('Password updated');
    } catch (e: any) {
      err(e.message || 'Could not update password');
    } finally {
      setPwBusy(false);
    }
  };

  const closePassword = () => { setPwStep('closed'); setNewPassword(''); setConfirmPassword(''); setPasswordOTP(''); };

  const save = async () => {
    if (saving || !dirty) return;
    if (!form.firstName.trim()) return err('Enter your first name');
    if (!/^\d{10}$/.test(form.phone)) return err('Enter a 10-digit phone number');
    if (form.alternativeNumber && !/^\d{10}$/.test(form.alternativeNumber)) return err('Alternative number must be 10 digits');
    if (form.emergencyContact && !/^\d{10}$/.test(form.emergencyContact)) return err('Emergency contact number must be 10 digits');
    const aadhaarClean = form.aadhaarId.replace(/\s/g, '');
    if (aadhaarClean && aadhaarClean.length !== 12) return err('Aadhaar number must be 12 digits');

    (document.activeElement as HTMLElement | null)?.blur?.();
    setSaving(true);
    try {
      const fullName = `${form.firstName.trim()} ${form.lastName.trim()}`.trim();
      const { error: profileError } = await supabase
        .from('profiles')
        .update({
          first_name: form.firstName.trim(),
          last_name: form.lastName.trim(),
          full_name: fullName,
          phone: form.phone,
          phone_number: form.phone,
          aadhaar_id: aadhaarClean || null,
          emergency_contact: form.emergencyContact,
          emergency_contact_name: form.emergencyContactName.trim(),
          emergency_contact_relation: form.emergencyContactRelation,
          gender: form.gender,
          date_of_birth: form.dateOfBirth || null,
          alternative_number: form.alternativeNumber,
        })
        .eq('id', user.id);
      if (profileError) throw profileError;

      const { error: authError } = await supabase.auth.updateUser({
        data: { first_name: form.firstName.trim(), last_name: form.lastName.trim(), full_name: fullName, phone: form.phone },
      });
      if (authError) throw authError;

      setInitial(form);
      ok('Profile saved');
      try { navigator.vibrate?.(15); } catch { /* ignore */ }
      setTimeout(() => router.push('/profile'), 900);
    } catch (e: any) {
      err(e.message || 'Failed to save your profile');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <ProfileEditSkeleton />;
  }

  const fullName = `${form.firstName} ${form.lastName}`.trim() || 'Your name';
  const initials = `${form.firstName[0] || ''}${form.lastName[0] || ''}`.toUpperCase() || 'G';

  const security = (
    <Section title="Sign-in & security" desc="How you sign in to Ghumakkars." grid={false} body="md:-mx-4 md:-mb-3">
      <NavRow icon={Mail} tint="bg-sky-50 text-sky-600" title="Email" value={form.email || '—'} onClick={() => setEmailStep('enter')} />
      <NavRow icon={Lock} tint="bg-[#EFE9FD] text-[#6D28D9]" title="Password" value="Change with an email code" onClick={() => setPwStep('start')} last />
    </Section>
  );

  return (
    <AppScreen
      title="Edit profile"
      back="/profile"
      onBack={requestBack}
      bottom="bar"
      width="wide"
      action={
        <button
          type="button"
          onClick={save}
          disabled={!dirty || saving}
          className="no-min-touch inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-[15px] font-bold text-[#6D28D9] transition-opacity disabled:opacity-35 md:bg-[#6D28D9] md:px-5 md:text-white md:disabled:opacity-40"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <span className="hidden md:inline"><Check className="h-4 w-4" /></span>}
          Save
        </button>
      }
    >
      <div className="mx-auto max-w-2xl md:max-w-3xl lg:grid lg:max-w-none lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start lg:gap-6 xl:grid-cols-[320px_minmax(0,1fr)]">
        {/* ───── Photo (phone: centred header · desktop: sidebar card) ───── */}
        <aside className="lg:sticky lg:top-28">
          <div className="mb-2 flex flex-col items-center pt-2 text-center md:mb-5 md:flex-row md:gap-5 md:rounded-[24px] md:border md:border-[#ECE9F6] md:bg-white md:p-6 md:text-left md:shadow-[0_1px_2px_rgba(15,23,42,0.04)] lg:mb-0 lg:flex-col lg:text-center">
            <input type="file" ref={fileInputRef} onChange={handleAvatarUpload} accept="image/*" className="hidden" />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingAvatar}
              aria-label={avatarUrl ? 'Change profile photo' : 'Add profile photo'}
              className="no-min-touch group relative shrink-0 rounded-full transition-transform active:scale-95"
            >
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatarUrl} alt="" className="h-24 w-24 rounded-full object-cover ring-4 ring-white shadow-[0_10px_30px_-10px_rgba(91,33,182,0.45)] lg:h-28 lg:w-28" />
              ) : (
                <span className="flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-[#7C3AED] to-[#5B21B6] text-3xl font-bold text-white ring-4 ring-white shadow-[0_10px_30px_-10px_rgba(91,33,182,0.45)] lg:h-28 lg:w-28">
                  {initials}
                </span>
              )}
              <span className="absolute -bottom-0.5 -right-0.5 flex h-9 w-9 items-center justify-center rounded-full bg-[#6D28D9] text-white ring-4 ring-[#F6F5FB] transition-colors group-hover:bg-[#5B21B6] md:ring-white">
                {uploadingAvatar ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
              </span>
            </button>
            <div className="mt-3 min-w-0 max-w-full md:mt-0 md:flex-1 lg:mt-4 lg:w-full">
              <p className="truncate text-lg font-extrabold">{fullName}</p>
              <p className="truncate text-[13px] text-[#5B6070]">{form.email}</p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingAvatar}
                className="no-min-touch mt-3 hidden h-10 items-center justify-center gap-2 rounded-xl border border-[#E4E1EE] bg-white px-4 text-sm font-semibold text-[#3F4454] transition-colors hover:border-[#CFC6F3] hover:bg-[#FAF8FF] disabled:opacity-60 md:inline-flex lg:w-full"
              >
                <Camera className="h-4 w-4" /> {avatarUrl ? 'Change photo' : 'Upload photo'}
              </button>
              <p className="mt-2 hidden text-xs text-[#8A8FA0] md:block">Any image up to 5 MB.</p>
            </div>
          </div>
          <div className="mt-5 hidden lg:block">{security}</div>
        </aside>

        {/* ───── Form ───── */}
        <div className="min-w-0">
          <form onSubmit={(e) => { e.preventDefault(); save(); }} noValidate className="md:space-y-5">
            <Section title="Basic details" desc="Your name and contact number for bookings.">
              <div className="grid grid-cols-2 md:contents">
                <Row label="First name" required>
                  <input className={FIELD} value={form.firstName} onChange={(e) => set('firstName', e.target.value)} autoComplete="given-name" enterKeyHint="next" placeholder="First name" />
                </Row>
                <Row label="Last name" divideLeft>
                  <input className={FIELD} value={form.lastName} onChange={(e) => set('lastName', e.target.value)} autoComplete="family-name" enterKeyHint="next" placeholder="Last name" />
                </Row>
              </div>
              <Row label="Phone number" required>
                <PhoneInput value={form.phone} onChange={(v) => set('phone', v)} autoComplete="tel-national" />
              </Row>
              <Row label="Alternative number" hint="Optional">
                <PhoneInput value={form.alternativeNumber} onChange={(v) => set('alternativeNumber', v)} />
              </Row>
              <Row label="Date of birth" last>
                <input className={`${FIELD} [color-scheme:light]`} type="date" value={form.dateOfBirth} onChange={(e) => set('dateOfBirth', e.target.value)} max={new Date().toISOString().split('T')[0]} />
              </Row>
            </Section>

            <Section title="Gender" desc="Optional. Tap your choice again to clear it." grid={false} body="p-2 md:p-0">
              <GenderPicker value={form.gender} onChange={(v) => set('gender', v)} />
            </Section>

            <Section title="Emergency contact" desc="Who we should call if something comes up during a trip.">
              <div className="relative px-4 pb-3.5 pt-2.5 after:absolute after:bottom-0 after:left-4 after:right-0 after:h-px after:bg-[#F1EFF7] after:content-[''] md:col-span-2 md:p-0 md:after:hidden">
                <p id="relation-label" className="mb-2 text-[12px] font-semibold text-[#8A8FA0] md:text-[13px] md:text-[#3F4454]">Relation</p>
                <RelationGrid value={form.emergencyContactRelation} onChange={(v) => set('emergencyContactRelation', v)} />
              </div>
              <Row label="Name">
                <input className={FIELD} value={form.emergencyContactName} onChange={(e) => set('emergencyContactName', e.target.value)} autoComplete="off" enterKeyHint="next" placeholder="Who should we call?" />
              </Row>
              <Row label="Phone number" last>
                <PhoneInput value={form.emergencyContact} onChange={(v) => set('emergencyContact', v)} />
              </Row>
            </Section>

            <Section
              title="ID verification"
              desc="Used to verify you at trip check-in."
              footer={
                <p className="mt-2 flex items-start gap-1.5 px-1 text-xs text-[#8A8FA0] md:mt-3 md:px-0">
                  <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0" /> Used only to verify you on the trip. Never shown to other travellers.
                </p>
              }
            >
              <Row label="Aadhaar number" last>
                <input
                  className={`${FIELD} font-mono tracking-wider`}
                  inputMode="numeric"
                  autoComplete="off"
                  enterKeyHint="done"
                  value={form.aadhaarId}
                  onChange={(e) => {
                    const v = e.target.value.replace(/\D/g, '').slice(0, 12);
                    set('aadhaarId', v.replace(/(\d{4})(?=\d)/g, '$1 ').trim());
                  }}
                  placeholder="XXXX XXXX XXXX"
                />
              </Row>
            </Section>

            {/* Hidden submit so the keyboard's Go/Enter saves */}
            <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
          </form>

          {/* Sign-in & security: in the sidebar on large screens */}
          <div className="md:mt-5 lg:hidden">{security}</div>

          {/* Desktop: floating "unsaved changes" bar */}
          <div
            aria-hidden={!dirty}
            className={`sticky bottom-6 z-30 mt-5 hidden transition-[opacity,transform] duration-200 md:block ${
              dirty ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-2 opacity-0'
            }`}
          >
            <div className="flex items-center gap-3 rounded-2xl bg-[#191b23] py-2.5 pl-5 pr-2.5 text-white shadow-[0_12px_32px_-8px_rgba(15,23,42,0.45)]">
              <span className="h-2 w-2 shrink-0 rounded-full bg-amber-400" aria-hidden />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">You have unsaved changes</span>
              <button
                type="button"
                tabIndex={dirty ? 0 : -1}
                onClick={() => initial && setForm(initial)}
                className="no-min-touch h-10 rounded-xl px-4 text-sm font-semibold text-white/75 transition-colors hover:bg-white/10 hover:text-white"
              >
                Discard
              </button>
              <SaveButton saving={saving} dirty={dirty} onClick={save} className="h-10 px-5 text-sm" />
            </div>
          </div>
        </div>
      </div>

      {/* Phone save bar — slides up only when there's something to save */}
      <div
        aria-hidden={!dirty || typing}
        className={`bk-safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-black/[0.06] bg-white/95 backdrop-blur-xl transition-transform duration-300 ease-out md:hidden ${
          dirty && !typing ? 'translate-y-0' : 'pointer-events-none translate-y-full'
        }`}
        style={{ boxShadow: '0 -8px 24px rgba(15,23,42,0.06)' }}
      >
        <div className="bk-safe-x mx-auto flex max-w-2xl gap-2.5 py-2.5">
          <button
            type="button"
            tabIndex={dirty ? 0 : -1}
            onClick={() => initial && setForm(initial)}
            className="no-min-touch h-12 rounded-2xl border border-[#E4E1EE] bg-white px-5 text-sm font-semibold text-[#5B6070]"
          >
            Undo
          </button>
          <SaveButton saving={saving} dirty={dirty} onClick={save} className="h-12 flex-1" />
        </div>
      </div>

      {/* ───── Sheets ───── */}
      {emailStep !== 'closed' && (
        <AppSheet title="Change email" onClose={closeEmail}>
          <p className="mb-4 text-sm text-[#5B6070]">
            {emailStep === 'enter'
              ? <>Your current email is <span className="font-semibold text-[#191b23]">{form.email}</span>. We&apos;ll send a code to the new address to confirm it&apos;s yours.</>
              : <>Enter the 6-digit code we sent to <span className="font-semibold text-[#191b23]">{newEmail.trim()}</span>.</>}
          </p>
          <div className="space-y-3">
            <input className={BOXED} type="email" autoComplete="email" inputMode="email" value={newEmail} disabled={emailStep === 'otp'} onChange={(e) => setNewEmail(e.target.value)} placeholder="New email address" autoFocus={emailStep === 'enter'} />
            {emailStep === 'otp' && (
              <input className={`${BOXED} text-center font-mono text-xl tracking-[0.4em]`} inputMode="numeric" autoComplete="one-time-code" value={emailOTP} onChange={(e) => setEmailOTP(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="••••••" autoFocus />
            )}
            <SheetButton
              busy={emailBusy}
              disabled={emailStep === 'enter' ? !newEmail.trim() : emailOTP.length !== 6}
              onClick={emailStep === 'enter' ? sendEmailCode : verifyEmail}
            >
              {emailStep === 'enter' ? 'Send code' : 'Verify & update email'}
            </SheetButton>
            {emailStep === 'otp' && (
              <button type="button" onClick={() => { setEmailStep('enter'); setEmailOTP(''); }} className="no-min-touch w-full py-2 text-sm font-semibold text-[#6D28D9]">
                Use a different email
              </button>
            )}
          </div>
        </AppSheet>
      )}

      {pwStep !== 'closed' && (
        <AppSheet title="Change password" onClose={closePassword}>
          {pwStep === 'start' ? (
            <>
              <p className="mb-4 text-sm text-[#5B6070]">
                To keep your account safe, we&apos;ll email a 6-digit code to <span className="font-semibold text-[#191b23]">{form.email}</span>. Signed in with Google? This sets a password you can also use.
              </p>
              <SheetButton busy={pwBusy} onClick={sendPasswordCode}>Email me a code</SheetButton>
            </>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-[#5B6070]">Enter the code from your email and choose a new password.</p>
              <input className={`${BOXED} text-center font-mono text-xl tracking-[0.4em]`} inputMode="numeric" autoComplete="one-time-code" value={passwordOTP} onChange={(e) => setPasswordOTP(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="••••••" autoFocus />
              <input className={BOXED} type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password (6+ characters)" />
              <input className={BOXED} type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Confirm new password" />
              {confirmPassword && newPassword !== confirmPassword && <p className="text-xs font-medium text-red-600">Passwords don&apos;t match</p>}
              <SheetButton busy={pwBusy} disabled={passwordOTP.length !== 6 || newPassword.length < 6 || newPassword !== confirmPassword} onClick={updatePassword}>
                Update password
              </SheetButton>
            </div>
          )}
        </AppSheet>
      )}

      {discardOpen && (
        <AppSheet title="Discard changes?" onClose={() => setDiscardOpen(false)}>
          <p className="mb-4 text-sm text-[#5B6070]">You have unsaved changes to your profile.</p>
          <div className="space-y-2.5">
            <SheetButton busy={saving} onClick={() => { setDiscardOpen(false); save(); }}>Save changes</SheetButton>
            <button type="button" onClick={() => { setDiscardOpen(false); setInitial(form); setTimeout(leave, 0); }} className="no-min-touch h-12 w-full rounded-2xl bg-red-50 text-[15px] font-bold text-red-600 hover:bg-red-100">
              Discard
            </button>
            <button type="button" onClick={() => setDiscardOpen(false)} className="no-min-touch h-11 w-full rounded-2xl text-sm font-semibold text-[#5B6070] hover:bg-[#F6F5FB]">
              Keep editing
            </button>
          </div>
        </AppSheet>
      )}

      {/* Toast */}
      {toast && (
        <div
          className={`pointer-events-none fixed inset-x-0 z-[80] flex justify-center px-4 md:bottom-8 ${
            dirty && !typing ? 'bottom-[calc(env(safe-area-inset-bottom,0px)+84px)]' : 'bottom-[calc(env(safe-area-inset-bottom,0px)+20px)]'
          }`}
        >
          <div
            role={toast.tone === 'err' ? 'alert' : 'status'}
            className={`app-in pointer-events-auto flex max-w-md items-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold text-white shadow-xl ${toast.tone === 'err' ? 'bg-red-600' : 'bg-[#191b23]'}`}
          >
            {toast.tone === 'err' ? <AlertCircle className="h-4 w-4 shrink-0" /> : <Check className="h-4 w-4 shrink-0 text-emerald-400" />}
            <span className="min-w-0">{toast.text}</span>
            <button type="button" onClick={() => setToast(null)} aria-label="Dismiss" className="no-min-touch -mr-1 ml-1 rounded-full p-1 opacity-70 hover:opacity-100">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </AppScreen>
  );
}

/**
 * One field. Phone: small label over a borderless input inside a grouped
 * card. Desktop (md+): label above a classic boxed input.
 */
function Row({ label, required, hint, last, divideLeft, children }: {
  label: string; required?: boolean; hint?: string; last?: boolean; divideLeft?: boolean; children: React.ReactNode;
}) {
  return (
    <label
      className={`group relative block min-w-0 cursor-text px-4 py-2.5 transition-colors focus-within:bg-[#FAF8FF] md:p-0 md:focus-within:bg-transparent ${
        last ? '' : "after:absolute after:bottom-0 after:left-4 after:right-0 after:h-px after:bg-[#F1EFF7] after:content-[''] md:after:hidden"
      } ${divideLeft ? 'border-l border-[#F1EFF7] md:border-l-0' : ''}`}
    >
      <span className="flex items-center justify-between gap-2 text-[12px] font-semibold text-[#8A8FA0] transition-colors group-focus-within:text-[#6D28D9] md:text-[13px] md:text-[#3F4454]">
        <span>{label}{required && <span className="text-red-500"> *</span>}</span>
        {hint && <span className="font-medium text-[#B3B7C3]">{hint}</span>}
      </span>
      <span className="block md:mt-1.5 md:flex md:h-11 md:items-center md:rounded-xl md:border md:border-[#E4E1EE] md:bg-white md:px-3.5 md:transition-[border-color,box-shadow] md:group-hover:border-[#D3CCEA] md:group-focus-within:border-[#7C3AED] md:group-focus-within:ring-4 md:group-focus-within:ring-[#7C3AED]/10">
        <span className="block w-full">{children}</span>
      </span>
    </label>
  );
}

/**
 * A form section. Phone: uppercase label + grouped white card.
 * Desktop (md+): a white panel with a heading, fields in a 2-column grid.
 */
function Section({ title, desc, grid = true, body = '', footer, children }: {
  title: string; desc?: string; grid?: boolean; body?: string; footer?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <section className="mt-6 md:mt-0 md:rounded-[24px] md:border md:border-[#ECE9F6] md:bg-white md:p-6 md:shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <p className="mb-2 px-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#8A8FA0] md:hidden">{title}</p>
      <div className="mb-5 hidden md:block">
        <h2 className="text-[17px] font-extrabold tracking-[-0.01em]">{title}</h2>
        {desc && <p className="mt-0.5 text-[13px] text-[#5B6070]">{desc}</p>}
      </div>
      <div
        className={`overflow-hidden rounded-[20px] border border-[#ECE9F6] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:overflow-visible md:rounded-none md:border-0 md:bg-transparent md:shadow-none ${
          grid ? 'md:grid md:grid-cols-2 md:gap-x-5 md:gap-y-4' : ''
        } ${body}`}
      >
        {children}
      </div>
      {footer}
    </section>
  );
}

function PhoneInput({ value, onChange, autoComplete = 'off' }: { value: string; onChange: (v: string) => void; autoComplete?: string }) {
  return (
    <span className="flex items-center gap-2">
      <span className="text-[16px] text-[#8A8FA0]">+91</span>
      <input
        className={FIELD}
        type="tel"
        inputMode="numeric"
        autoComplete={autoComplete}
        enterKeyHint="next"
        value={value}
        onChange={(e) => onChange(digits10(e.target.value))}
        placeholder="10-digit mobile"
      />
    </span>
  );
}

/**
 * iOS-style segmented control: Male / Female / Other with a sliding
 * highlight, plus a "Prefer not to say" switch underneath.
 * Tapping the selected segment clears it.
 */
function GenderPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const v = (value || '').toLowerCase();
  const idx = GENDERS.findIndex((g) => g.value === v);
  const isPrivate = v === GENDER_PRIVATE;

  const pick = (next: string) => {
    tick();
    onChange(next === v ? '' : next);
  };

  return (
    <div className="md:flex md:items-center md:gap-6">
      <div role="radiogroup" aria-label="Gender" className="relative grid grid-cols-3 rounded-[14px] bg-[#F4F2FA] p-1 md:flex-1">
        {/* Sliding highlight */}
        <span
          aria-hidden
          className={`absolute bottom-1 left-1 top-1 rounded-[11px] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.12),0_0_0_1px_rgba(109,40,217,0.12)] transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
            idx < 0 ? 'opacity-0' : 'opacity-100'
          }`}
          style={{ width: 'calc((100% - 0.5rem) / 3)', transform: `translateX(${Math.max(idx, 0) * 100}%)` }}
        />
        {GENDERS.map((g) => {
          const on = g.value === v;
          return (
            <button
              key={g.value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => pick(g.value)}
              className={`no-min-touch relative z-[1] flex h-12 min-w-0 items-center justify-center gap-1.5 rounded-[11px] px-1 text-[14px] font-bold transition-colors active:scale-[0.97] ${
                on ? 'text-[#6D28D9]' : 'text-[#5B6070] hover:text-[#191b23]'
              }`}
            >
              <span
                aria-hidden
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[14px] leading-none transition-colors ${
                  on ? 'bk-pick bg-[#6D28D9] text-white' : 'bg-white text-[#8A8FA0]'
                }`}
              >
                {g.symbol}
              </span>
              <span className="truncate">{g.label}</span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={isPrivate}
        onClick={() => pick(GENDER_PRIVATE)}
        className="no-min-touch mt-1 flex w-full items-center gap-3 rounded-xl px-2 py-2.5 md:mt-0 md:w-auto md:shrink-0 md:px-3 text-left transition-colors hover:bg-[#F8F7FC] active:bg-[#F1EFFA]"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-semibold text-[#191b23]">Prefer not to say</span>
          <span className="block text-[12px] text-[#8A8FA0]">We won&apos;t show or use your gender</span>
        </span>
        <span
          aria-hidden
          className={`relative h-[26px] w-[44px] shrink-0 rounded-full transition-colors duration-200 ${isPrivate ? 'bg-[#6D28D9]' : 'bg-[#E1DEEA]'}`}
        >
          <span
            className={`absolute left-[3px] top-[3px] h-5 w-5 rounded-full bg-white shadow-[0_1px_2px_rgba(15,23,42,0.25)] transition-transform duration-200 ${
              isPrivate ? 'translate-x-[18px]' : ''
            }`}
          />
        </span>
      </button>
    </div>
  );
}

/** Small pill chips for the emergency contact's relation. Tap again to clear. */
function RelationGrid({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const v = (value || '').toLowerCase();
  return (
    <div role="radiogroup" aria-labelledby="relation-label" className="flex flex-wrap gap-1.5">
      {RELATIONS.map((r) => {
        const on = r.value === v;
        return (
          <button
            key={r.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => { tick(); onChange(on ? '' : r.value); }}
            className={`no-min-touch inline-flex h-8 items-center gap-1 rounded-full border px-3 text-[13px] font-semibold transition-colors active:scale-[0.97] ${
              on
                ? 'border-[#6D28D9] bg-[#F5F1FE] text-[#6D28D9]'
                : 'border-[#E4E1EE] bg-white text-[#5B6070] hover:border-[#CFC6F3] hover:text-[#191b23]'
            }`}
          >
            {on && <Check className="-ml-0.5 h-3.5 w-3.5" strokeWidth={3} />}
            {r.label}
          </button>
        );
      })}
    </div>
  );
}

function NavRow({ icon: Icon, tint, title, value, onClick, last }: {
  icon: React.ElementType; tint: string; title: string; value: string; onClick: () => void; last?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`no-min-touch relative flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[#F8F7FC] active:bg-[#F1EFFA] ${
        last ? '' : "after:absolute after:bottom-0 after:left-16 after:right-0 after:h-px after:bg-[#F1EFF7] after:content-['']"
      }`}
    >
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tint}`}><Icon className="h-[18px] w-[18px]" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold">{title}</span>
        <span className="block truncate text-xs text-[#5B6070]">{value}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-[#B8BCC8]" />
    </button>
  );
}

function SaveButton({ saving, dirty, onClick, className }: { saving: boolean; dirty: boolean; onClick: () => void; className: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={saving || !dirty}
      className={`no-min-touch inline-flex items-center justify-center gap-2 rounded-2xl bg-[#6D28D9] text-[15px] font-bold text-white transition-[background-color,opacity,transform] hover:bg-[#5B21B6] active:scale-[0.98] disabled:opacity-45 disabled:active:scale-100 ${className}`}
    >
      {saving ? <Loader2 className="h-5 w-5 animate-spin" /> : <Check className="h-5 w-5" />}
      {saving ? 'Saving…' : 'Save changes'}
    </button>
  );
}

function SheetButton({ busy, disabled, onClick, children }: { busy?: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy || disabled}
      className="no-min-touch flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#6D28D9] text-[15px] font-bold text-white transition-colors hover:bg-[#5B21B6] disabled:opacity-45"
    >
      {busy && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}
