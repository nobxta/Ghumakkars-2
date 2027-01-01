'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ArrowLeft, BarChart3, LayoutDashboard, MoreHorizontal, Moon, Mountain, ScrollText, Settings, Store, Sun, Ticket } from 'lucide-react';
import { LAST_ADMIN_PAGE } from '@/components/admin/AdminPanelLayout';
import { useAdminTheme } from '@/components/admin/AdminTheme';
import BrandWordmark from '@/components/BrandWordmark';
import LinkDialog, { type LinkFor } from './LinkDialog';
import { send, type B2BData } from './types';
import s from './desk.module.css';

const PAGES = [
  { href: '/admin/b2b', label: 'Dashboard', Icon: LayoutDashboard },
  { href: '/admin/b2b/bookings', label: 'Bookings', Icon: Ticket },
  { href: '/admin/b2b/trips', label: 'Trips', Icon: Mountain },
  { href: '/admin/b2b/sellers', label: 'Sellers', Icon: Store },
  { href: '/admin/b2b/analytics', label: 'Analytics', Icon: BarChart3 },
  { href: '/admin/b2b/logs', label: 'Logs', Icon: ScrollText },
  { href: '/admin/b2b/settings', label: 'Settings', Icon: Settings },
];
const ON_PHONE = 4; // the rest is behind "More"

interface Desk {
  data: B2BData;
  reload: () => Promise<void>;
  /** Opens the box that makes an invite or new-password link. */
  makeLink: (target: LinkFor) => void;
}
const Context = createContext<Desk | null>(null);
/** The B2B data. Pages only show once it is there. */
export const useDesk = () => useContext(Context)!;

/** B2B is a full screen of its own: its own menu, and one way back to the admin. */
export default function B2BShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '';
  const { theme, toggle } = useAdminTheme();
  const [data, setData] = useState<B2BData | null>(null);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState<LinkFor | null>(null);
  const [back, setBack] = useState('/admin');
  const [more, setMore] = useState(false);
  const newest = useRef(0);

  const reload = useCallback(async () => {
    const mine = ++newest.current;
    try {
      const fresh = await send('GET', '/api/admin/b2b');
      if (mine !== newest.current) return;
      setData(fresh);
      setError('');
    } catch (e: any) {
      if (mine === newest.current) setError(e.message);
    }
  }, []);
  // Fresh numbers on every page, and when you come back to the tab. The old ones stay until then.
  useEffect(() => { reload(); setMore(false); }, [reload, pathname]);
  useEffect(() => {
    const seen = () => { if (document.visibilityState === 'visible') reload(); };
    document.addEventListener('visibilitychange', seen);
    return () => document.removeEventListener('visibilitychange', seen);
  }, [reload]);
  useEffect(() => {
    try { const last = sessionStorage.getItem(LAST_ADMIN_PAGE); if (last?.startsWith('/admin')) setBack(last); } catch { /* storage blocked */ }
  }, []);

  const current = (href: string) => (href === '/admin/b2b' ? pathname === href : pathname.startsWith(href)) ? 'page' as const : undefined;
  const waiting = data?.bookings.filter((b) => b.status === 'waiting').length || 0;
  const link = ({ href, label, Icon }: typeof PAGES[number]) => (
    <Link key={href} href={href} aria-current={current(href)}>
      <Icon aria-hidden />{label}
      {label === 'Bookings' && waiting > 0 && <b><span className="sr-only">, waiting: </span>{waiting}</b>}
    </Link>
  );
  const leave = <Link href={back}><ArrowLeft aria-hidden />Back to admin</Link>;
  const lamp = (
    <button type="button" onClick={(e) => toggle(e.currentTarget)}>
      {theme === 'dark' ? <Sun aria-hidden /> : <Moon aria-hidden />}{theme === 'dark' ? 'Light mode' : 'Dark mode'}
    </button>
  );
  const brand = <Link href="/admin/b2b" className={s.brand} aria-label="Ghumakkars B2B"><BrandWordmark white priority className="h-5" /><span>B2B</span></Link>;

  return (
    <div className={s.page}>
      <aside className={s.sidebar}>
        {brand}
        <nav aria-label="B2B">{PAGES.map(link)}</nav>
        <div className={s.extra}>{lamp}{leave}</div>
      </aside>

      <header className={s.top}>{brand}<Link href={back} className={s.leave}><ArrowLeft aria-hidden />Admin</Link></header>

      <main className={s.main}>
        {error && (
          <div role="alert" className={s.trouble}>{error} <button type="button" onClick={reload}>Try again</button></div>
        )}
        {data
          ? <Context.Provider value={{ data, reload, makeLink: setDialog }}><div key={pathname} className={s.wrap}>{children}</div></Context.Provider>
          : !error && <div className={`${s.wrap} ${s.ghost}`} aria-busy="true" aria-label="Loading"><i /><div><i /><i /></div><i /></div>}
      </main>

      {more && <button type="button" className={s.shade} aria-label="Close menu" onClick={() => setMore(false)} />}
      <div className={s.dock}>
        {more && <div className={s.sheet} id="b2b-more">{PAGES.slice(ON_PHONE).map(link)}{lamp}{leave}</div>}
        <nav aria-label="B2B">
          {PAGES.slice(0, ON_PHONE).map(link)}
          <button type="button" onClick={() => setMore(!more)} aria-expanded={more} aria-controls="b2b-more"
            aria-current={PAGES.slice(ON_PHONE).some((p) => current(p.href)) ? 'page' : undefined}><MoreHorizontal aria-hidden />More</button>
        </nav>
      </div>

      {dialog && <LinkDialog target={dialog} onClose={() => { setDialog(null); reload(); }} />}
    </div>
  );
}

export function Head({ title, children, back }: { title: React.ReactNode; children?: React.ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className={s.head}>
      <div>
        {back && <Link href={back.href} className={s.back}><ArrowLeft aria-hidden />{back.label}</Link>}
        <h1>{title}</h1>
      </div>
      {children && <div className={s.tasks}>{children}</div>}
    </div>
  );
}
