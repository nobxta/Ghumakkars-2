'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { createClient, getSessionUser } from '@/lib/supabase/client';
import { Camera, Check, Loader2, Mail, Lock, ChevronDown, AlertCircle, X } from 'lucide-react';
import { ProfileEditSkeleton } from '@/components/ui/Skeleton';
import AppScreen, { AppCard, AppSectionLabel } from '@/components/app/AppScreen';

const EMERGENCY_RELATIONS = ['Father', 'Mother', 'Brother', 'Sister', 'Spouse', 'Relative', 'Friend', 'Other'];

const INPUT =
  'h-12 w-full rounded-xl border border-[#E4E1EE] bg-white px-4 text-[15px] text-[#191b23] outline-none transition-[border-color,box-shadow] placeholder:text-[#A3A7B5] focus:border-[#7C3AED] focus:ring-4 focus:ring-[#7C3AED]/10 disabled:bg-[#F6F5FB] disabled:text-[#5B6070]';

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

export default function EditProfilePage() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [supabase] = useState(() => createClient());

  // Change email: enter the new address → we email it a code → verify.
  const [emailStep, setEmailStep] = useState<'idle' | 'enter' | 'otp'>('idle');
  const [newEmail, setNewEmail] = useState('');
  const [emailOTP, setEmailOTP] = useState('');
  const [emailBusy, setEmailBusy] = useState(false);

  // Change password: code goes to the current email → set a new password.
  const [pwStep, setPwStep] = useState<'idle' | 'otp'>('idle');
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
        emergencyContactRelation: p?.emergency_contact_relation || '',
        emergencyContact: p?.emergency_contact || '',
      };
      setForm(next);
      setInitial(next);
      setAvatarUrl(p?.avatar_url || null);
      setLoading(false);
    };

    getUser();
  }, [router, supabase]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.tone === 'ok' ? 2600 : 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const ok = (text: string) => setToast({ tone: 'ok', text });
  const err = (text: string) => setToast({ tone: 'err', text });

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
      cancelEmail();
      ok('Email updated');
      router.refresh();
    } catch (e: any) {
      err(e.message || 'Could not verify the code');
    } finally {
      setEmailBusy(false);
    }
  };

  const cancelEmail = () => { setEmailStep('idle'); setNewEmail(''); setEmailOTP(''); };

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
      cancelPassword();
      ok('Password updated');
    } catch (e: any) {
      err(e.message || 'Could not update password');
    } finally {
      setPwBusy(false);
    }
  };

  const cancelPassword = () => { setPwStep('idle'); setNewPassword(''); setConfirmPassword(''); setPasswordOTP(''); };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.firstName.trim()) return err('Enter your first name');
    if (!/^\d{10}$/.test(form.phone)) return err('Enter a 10-digit phone number');
    if (form.alternativeNumber && !/^\d{10}$/.test(form.alternativeNumber)) return err('Alternative number must be 10 digits');
    if (form.emergencyContact && !/^\d{10}$/.test(form.emergencyContact)) return err('Emergency contact number must be 10 digits');
    const aadhaarClean = form.aadhaarId.replace(/\s/g, '');
    if (aadhaarClean && aadhaarClean.length !== 12) return err('Aadhaar number must be 12 digits');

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

  const dirty = !!initial && JSON.stringify(initial) !== JSON.stringify(form);
  const initials = `${form.firstName[0] || ''}${form.lastName[0] || ''}`.toUpperCase() || 'G';
  // A relation stored in another case still shows as selected.
  const relationValue = EMERGENCY_RELATIONS.find((r) => r.toLowerCase() === form.emergencyContactRelation.toLowerCase())?.toLowerCase() ?? form.emergencyContactRelation;

  return (
    <AppScreen title="Edit profile" back="/profile" bottom="bar" width="narrow">
      <form id="profile-form" onSubmit={handleSubmit} noValidate>
        {/* Photo */}
        <AppCard className="flex items-center gap-4 p-4">
          <div className="relative shrink-0">
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatarUrl} alt="" className="h-[72px] w-[72px] rounded-full object-cover ring-4 ring-[#EFE9FD]" />
            ) : (
              <span className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-gradient-to-br from-[#7C3AED] to-[#5B21B6] text-2xl font-bold text-white ring-4 ring-[#EFE9FD]">
                {initials}
              </span>
            )}
            {uploadingAvatar && (
              <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45">
                <Loader2 className="h-6 w-6 animate-spin text-white" />
              </span>
            )}
          </div>
          <div className="min-w-0">
            <input type="file" ref={fileInputRef} onChange={handleAvatarUpload} accept="image/*" className="hidden" />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingAvatar}
              className="no-min-touch inline-flex h-10 items-center gap-2 rounded-full bg-[#F1EFFA] px-4 text-sm font-bold text-[#6D28D9] transition-colors hover:bg-[#E7E2F8] disabled:opacity-60"
            >
              <Camera className="h-4 w-4" /> {uploadingAvatar ? 'Uploading…' : avatarUrl ? 'Change photo' : 'Add photo'}
            </button>
            <p className="mt-1.5 text-xs text-[#8A8FA0]">JPG, PNG or GIF, up to 5 MB</p>
          </div>
        </AppCard>

        <AppSectionLabel>Basic details</AppSectionLabel>
        <AppCard className="space-y-4 p-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="First name" required>
              <input className={INPUT} value={form.firstName} onChange={(e) => set('firstName', e.target.value)} autoComplete="given-name" placeholder="First name" />
            </Field>
            <Field label="Last name">
              <input className={INPUT} value={form.lastName} onChange={(e) => set('lastName', e.target.value)} autoComplete="family-name" placeholder="Last name" />
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Phone number" required>
              <input className={INPUT} type="tel" inputMode="numeric" autoComplete="tel-national" value={form.phone} onChange={(e) => set('phone', e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder="10-digit mobile" />
            </Field>
            <Field label="Alternative number" hint="Optional">
              <input className={INPUT} type="tel" inputMode="numeric" value={form.alternativeNumber} onChange={(e) => set('alternativeNumber', e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder="10-digit mobile" />
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Gender">
              <Select value={form.gender} onChange={(v) => set('gender', v)}>
                <option value="">Select</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
                <option value="prefer-not-to-say">Prefer not to say</option>
              </Select>
            </Field>
            <Field label="Date of birth">
              <input className={INPUT} type="date" value={form.dateOfBirth} onChange={(e) => set('dateOfBirth', e.target.value)} max={new Date().toISOString().split('T')[0]} />
            </Field>
          </div>
        </AppCard>

        <AppSectionLabel>Emergency contact</AppSectionLabel>
        <AppCard className="space-y-4 p-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Name">
              <input className={INPUT} value={form.emergencyContactName} onChange={(e) => set('emergencyContactName', e.target.value)} placeholder="Contact name" />
            </Field>
            <Field label="Relation">
              <Select value={relationValue} onChange={(v) => set('emergencyContactRelation', v)}>
                <option value="">Select</option>
                {EMERGENCY_RELATIONS.map((r) => <option key={r} value={r.toLowerCase()}>{r}</option>)}
              </Select>
            </Field>
          </div>
          <Field label="Phone number">
            <input className={INPUT} type="tel" inputMode="numeric" value={form.emergencyContact} onChange={(e) => set('emergencyContact', e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder="10-digit mobile" />
          </Field>
        </AppCard>

        <AppSectionLabel>ID verification</AppSectionLabel>
        <AppCard className="p-4">
          <Field label="Aadhaar number" hint="Used only to verify you on the trip. Kept private.">
            <input
              className={`${INPUT} font-mono tracking-wider`}
              inputMode="numeric"
              value={form.aadhaarId}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, '').slice(0, 12);
                set('aadhaarId', v.replace(/(\d{4})(?=\d)/g, '$1 ').trim());
              }}
              placeholder="XXXX XXXX XXXX"
            />
          </Field>
        </AppCard>
      </form>

      {/* Sign-in & security — separate flows, not part of the Save button */}
      <AppSectionLabel>Sign-in &amp; security</AppSectionLabel>
      <AppCard>
        <div className="p-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600"><Mail className="h-[18px] w-[18px]" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold text-[#8A8FA0]">Email</span>
              <span className="block truncate text-[15px] font-semibold">{form.email || '—'}</span>
            </span>
            {emailStep === 'idle' && (
              <button type="button" onClick={() => setEmailStep('enter')} className="no-min-touch shrink-0 rounded-full px-3 py-1.5 text-sm font-bold text-[#6D28D9] hover:bg-[#F1EFFA]">
                Change
              </button>
            )}
          </div>
          {emailStep !== 'idle' && (
            <div className="mt-4 space-y-3 rounded-2xl bg-[#F8F7FC] p-3.5">
              <Field label="New email">
                <input className={INPUT} type="email" autoComplete="email" value={newEmail} disabled={emailStep === 'otp'} onChange={(e) => setNewEmail(e.target.value)} placeholder="you@example.com" />
              </Field>
              {emailStep === 'otp' && (
                <Field label="6-digit code" hint={`Sent to ${newEmail.trim()}`}>
                  <input className={`${INPUT} text-center font-mono text-xl tracking-[0.4em]`} inputMode="numeric" autoComplete="one-time-code" value={emailOTP} onChange={(e) => setEmailOTP(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="••••••" />
                </Field>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={emailStep === 'enter' ? sendEmailCode : verifyEmail}
                  disabled={emailBusy || (emailStep === 'enter' ? !newEmail.trim() : emailOTP.length !== 6)}
                  className="no-min-touch flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#6D28D9] text-sm font-bold text-white transition-colors hover:bg-[#5B21B6] disabled:opacity-50"
                >
                  {emailBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                  {emailStep === 'enter' ? 'Send code' : 'Verify & update'}
                </button>
                <button type="button" onClick={cancelEmail} className="no-min-touch h-11 rounded-xl border border-[#E4E1EE] bg-white px-4 text-sm font-semibold text-[#5B6070] hover:bg-[#F6F5FB]">
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="mx-4 h-px bg-[#F1EFF7]" />

        <div className="p-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EFE9FD] text-[#6D28D9]"><Lock className="h-[18px] w-[18px]" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold">Password</span>
              <span className="block text-xs text-[#5B6070]">We&apos;ll email a code to confirm it&apos;s you</span>
            </span>
            {pwStep === 'idle' && (
              <button type="button" onClick={sendPasswordCode} disabled={pwBusy} className="no-min-touch inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold text-[#6D28D9] hover:bg-[#F1EFFA] disabled:opacity-60">
                {pwBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Change
              </button>
            )}
          </div>
          {pwStep === 'otp' && (
            <div className="mt-4 space-y-3 rounded-2xl bg-[#F8F7FC] p-3.5">
              <Field label="6-digit code" hint={`Sent to ${form.email}`}>
                <input className={`${INPUT} text-center font-mono text-xl tracking-[0.4em]`} inputMode="numeric" autoComplete="one-time-code" value={passwordOTP} onChange={(e) => setPasswordOTP(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="••••••" />
              </Field>
              <Field label="New password">
                <input className={INPUT} type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="At least 6 characters" />
              </Field>
              <Field label="Confirm password">
                <input className={INPUT} type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Type it again" />
              </Field>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={updatePassword}
                  disabled={pwBusy || passwordOTP.length !== 6 || !newPassword || newPassword !== confirmPassword}
                  className="no-min-touch flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#6D28D9] text-sm font-bold text-white transition-colors hover:bg-[#5B21B6] disabled:opacity-50"
                >
                  {pwBusy && <Loader2 className="h-4 w-4 animate-spin" />} Update password
                </button>
                <button type="button" onClick={cancelPassword} className="no-min-touch h-11 rounded-xl border border-[#E4E1EE] bg-white px-4 text-sm font-semibold text-[#5B6070] hover:bg-[#F6F5FB]">
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </AppCard>

      {/* Desktop save row */}
      <div className="mt-6 hidden justify-end md:flex">
        <SaveButton saving={saving} dirty={dirty} className="h-12 px-8" />
      </div>

      {/* Phone save bar */}
      <div className="bk-safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-black/[0.06] bg-white/95 backdrop-blur-xl md:hidden" style={{ boxShadow: '0 -8px 24px rgba(15,23,42,0.06)' }}>
        <div className="bk-safe-x mx-auto max-w-2xl py-2.5">
          <SaveButton saving={saving} dirty={dirty} className="h-12 w-full" />
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div className="pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4 bottom-[calc(env(safe-area-inset-bottom,0px)+84px)] md:bottom-8">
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

function SaveButton({ saving, dirty, className }: { saving: boolean; dirty: boolean; className: string }) {
  return (
    <button
      type="submit"
      form="profile-form"
      disabled={saving || !dirty}
      className={`no-min-touch inline-flex items-center justify-center gap-2 rounded-2xl bg-[#6D28D9] text-[15px] font-bold text-white transition-[background-color,opacity,transform] hover:bg-[#5B21B6] active:scale-[0.98] disabled:opacity-45 disabled:active:scale-100 ${className}`}
    >
      {saving ? <Loader2 className="h-5 w-5 animate-spin" /> : <Check className="h-5 w-5" />}
      {saving ? 'Saving…' : dirty ? 'Save changes' : 'No changes'}
    </button>
  );
}

function Field({ label, hint, required, children }: { label: string; hint?: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-[13px] font-semibold text-[#3F4454]">
        {label}{required && <span className="text-red-500"> *</span>}
      </span>
      {children}
      {hint && <span className="mt-1.5 block text-xs text-[#8A8FA0]">{hint}</span>}
    </label>
  );
}

function Select({ value, onChange, children }: { value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <span className="relative block">
      <select className={`${INPUT} appearance-none pr-10`} value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A8FA0]" />
    </span>
  );
}
