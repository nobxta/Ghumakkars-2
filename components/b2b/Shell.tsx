'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { BookOpen, FileText, LayoutDashboard, MessageCircle, Mountain, Plus, Settings, Ticket, UserRound } from 'lucide-react';
import BrandWordmark from '@/components/BrandWordmark';
import { CONTACT } from '@/lib/contact';
import s from './b2b.module.css';

const PAGES = [
  { href: '/b2b', label: 'Dashboard', Icon: LayoutDashboard },
  { href: '/b2b/trips', label: 'Trips', Icon: Mountain },
  { href: '/b2b/bookings', label: 'Bookings', Icon: Ticket },
  { href: '/b2b/profile', label: 'Profile', Icon: UserRound },
  { href: '/b2b/settings', label: 'Settings', Icon: Settings },
];
const HELP = `${CONTACT.whatsappLink}?text=${encodeURIComponent('Hi Ghumakkars, I need help with my seller account.')}`;

/** "Yubkoo Trips" → YT */
const initials = (name: string) => name.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).slice(0, 2).map((w) => Array.from(w)[0]).join('').toUpperCase();

export function LogOutButton({ className = 'btn btn-ghost' }: { className?: string }) {
  const [state, setState] = useState<'' | 'leaving' | 'failed'>('');
  const logOut = async () => {
    setState('leaving');
    const res = await fetch('/api/b2b/logout', { method: 'POST' }).catch(() => null);
    if (!res?.ok) return setState('failed');
    window.location.href = '/b2b/login';
  };
  return <button type="button" onClick={logOut} disabled={state === 'leaving'} className={className} aria-live="polite">{state === 'leaving' ? 'Logging out…' : state === 'failed' ? 'Not logged out. Try again' : 'Log out'}</button>;
}

/** Menu, top bar and background of the seller panel. Signed out, only the API guide uses it, without the menu. */
export default function Shell({ company, children }: { company: string | null; children: React.ReactNode }) {
  const pathname = usePathname() || '';
  const current = (href: string) => (href === '/b2b' ? pathname === href : pathname.startsWith(href)) ? 'page' as const : undefined;
  const brand = (
    <Link href="/b2b" className={s.brand} aria-label="Ghumakkars for sellers">
      <BrandWordmark white priority className="h-5" />
      <span>Sellers</span>
    </Link>
  );

  if (company === null) {
    return (
      <div className={s.page}>
        <header className={s.top}>
          <div className={`${s.wrap} ${s.bar}`}>{brand}<Link href="/b2b/login" className="btn btn-primary btn-sm">Log in</Link></div>
        </header>
        {children}
      </div>
    );
  }

  return (
    <div className={`${s.page} ${s.panel}`}>
      <aside className={s.sidebar}>
        {brand}
        <nav aria-label="Seller panel">
          {PAGES.map(({ href, label, Icon }) => <Link key={href} href={href} aria-current={current(href)}><Icon aria-hidden />{label}</Link>)}
        </nav>
        <div className={s.extra}>
          <Link href="/b2b/docs" aria-current={current('/b2b/docs')}><BookOpen aria-hidden />API guide</Link>
          <Link href="/b2b/rules" aria-current={current('/b2b/rules')}><FileText aria-hidden />Seller rules</Link>
          <a href={HELP} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden />Help on WhatsApp</a>
        </div>
      </aside>

      <div className={s.main}>
        <header className={s.top}>
          <div className={`${s.wrap} ${s.bar}`}>
            {brand}
            <Link href="/b2b/profile" className={s.company} title={company}><b aria-hidden>{initials(company)}</b><span>{company}</span></Link>
            <div className={s.me}>
              {pathname !== '/b2b/bookings/new' && <Link href="/b2b/bookings/new" className="btn btn-primary"><Plus aria-hidden />New booking</Link>}
              <LogOutButton className={`btn btn-ghost ${s.wide}`} />
            </div>
          </div>
        </header>
        {children}
      </div>

      <nav className={s.dock} aria-label="Seller panel">
        {PAGES.map(({ href, label, Icon }) => <Link key={href} href={href} aria-current={current(href)}><Icon aria-hidden />{label}</Link>)}
      </nav>
    </div>
  );
}
