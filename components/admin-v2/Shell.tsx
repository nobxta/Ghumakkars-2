'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { Bell, BellRing, Check, ExternalLink, Grid2X2, Keyboard, LogOut, MapPin, Moon, MoreHorizontal, Palette, Plus, Search, Sun, Undo2, Volume2, VolumeX } from 'lucide-react';
import { ADMIN_NAV_ITEMS } from '@/components/admin/adminNav';
import { ADMIN_THEME_BOOT, AdminThemeProvider, useAdminTheme } from '@/components/admin/AdminTheme';
import AdminLiveProvider, { useAdminLive } from '@/components/admin/live/AdminLiveProvider';
import CommandSearch from '@/components/admin/live/CommandSearch';
import { EVENT_STYLE } from '@/components/admin/live/events';
import { timeAgo } from '@/components/admin/dashboard/utils';
import { createClient, getSessionUser } from '@/lib/supabase/client';
import { CALM, Avatar, PillTabs, usePopover } from './ui';
import { V2, V2_PAGES, toClassic, toV2 } from './nav';

const PALETTES = [
  { id: 'mono', label: 'Mono', sw: ['#121212', '#ffffff', '#e2e2de', '#a6a6a1'] },
  { id: 'pastel', label: 'Pastel', sw: ['#a9d2f1', '#a7e1ca', '#f1e08f', '#f6b4a3'] },
  { id: 'ocean', label: 'Ocean', sw: ['#173f5f', '#9fcbef', '#9fdce0', '#8fc6d6'] },
  { id: 'sage', label: 'Sage', sw: ['#234a3a', '#bfe0c4', '#ece2a8', '#e9c9a7'] },
];
const PALETTE_KEY = 'gk_admin_v2_palette';
const PALETTE_ATTR = 'data-v2-palette';
// Before first paint, so a saved palette never flashes. The effect below covers in-app navigation.
const PALETTE_BOOT = `(function(){var p='mono';try{var s=localStorage.getItem('${PALETTE_KEY}');if(/^(mono|pastel|ocean|sage)$/.test(s))p=s}catch(e){}document.documentElement.setAttribute('${PALETTE_ATTR}',p)})()`;

export default function V2Shell({ children, fontClass }: { children: ReactNode; fontClass: string }) {
  return (
    <MotionConfig reducedMotion="user">
      <AdminThemeProvider>
        <script dangerouslySetInnerHTML={{ __html: ADMIN_THEME_BOOT + ';' + PALETTE_BOOT }} />
        {/* gk-admin opts out of the public site's 44px button stretching. */}
        <div className={`av2 gk-admin ${fontClass}`}>
          <AdminLiveProvider>
            <Frame>{children}</Frame>
          </AdminLiveProvider>
        </div>
      </AdminThemeProvider>
    </MotionConfig>
  );
}

function usePalette() {
  const [palette, setPalette] = useState('mono');
  useLayoutEffect(() => {
    let saved = 'mono';
    try { saved = localStorage.getItem(PALETTE_KEY) || saved; } catch { /* storage blocked */ }
    if (!PALETTES.some((p) => p.id === saved)) saved = 'mono';
    document.documentElement.setAttribute(PALETTE_ATTR, saved);
    setPalette(saved);
    return () => document.documentElement.removeAttribute(PALETTE_ATTR);
  }, []);
  const pick = (id: string) => {
    document.documentElement.setAttribute(PALETTE_ATTR, id);
    setPalette(id);
    try { localStorage.setItem(PALETTE_KEY, id); } catch { /* ignore */ }
  };
  return { palette, pick };
}

function Frame({ children }: { children: ReactNode }) {
  const pathname = usePathname() || V2;
  const { pendingReview, setOverlay } = useAdminLive();
  const [searching, setSearching] = useState(false);
  const current = V2_PAGES.find((p) => p.href === pathname)?.href || null;

  useEffect(() => setOverlay('search', searching), [searching, setOverlay]);
  useEffect(() => {
    const open = () => setSearching(true);
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearching((s) => !s); }
    };
    window.addEventListener('admin:open-search', open);
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('admin:open-search', open); window.removeEventListener('keydown', key); };
  }, []);
  const closeSearch = useCallback(() => setSearching(false), []);

  return (
    <>
      <div className="v2-mesh" aria-hidden="true"><i /><i /><i /></div>
      <Dock current={current} pathname={pathname} />
      <div className="v2-frame">
        <header className="v2-top">
          <Link href={V2} className="v2-brand justify-self-start" aria-label="Ghumakkars admin dashboard">
            <span className="v2-brand-mark"><MapPin size={19} /></span>
            <span className="min-w-0"><b className="truncate">Ghumakkars</b><small>Admin V2</small></span>
          </Link>
          <div className="v2-tabs-slot">
            <PillTabs current={current} items={V2_PAGES.map((p) => ({ ...p, count: p.label === 'Bookings' ? pendingReview : undefined }))} />
          </div>
          <div className="v2-top-right">
            <button type="button" className="v2-btn v2-muted icon xl:!w-auto xl:!px-4" onClick={() => setSearching(true)} aria-label="Search" title="Search (Ctrl K)">
              <Search size={17} /><span className="hidden xl:inline">Search</span>
            </button>
            <Notifications />
            <Profile pathname={pathname} />
          </div>
        </header>
        <main className="v2-main">{children}</main>
      </div>
      <CommandSearch open={searching} onClose={closeSearch} mapHref={toV2} />
    </>
  );
}

/* ── Dock ── */
function Dock({ current, pathname }: { current: string | null; pathname: string }) {
  const { openQuickAdd } = useAdminLive();
  const { theme, toggle } = useAdminTheme();
  const { palette, pick } = usePalette();
  const [panel, setPanel] = useState<'tools' | 'look' | 'more'>('tools');
  const pop = usePopover('v2-dock');
  const close = () => pop.setOpen(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(close, [pathname]);
  const show = (p: typeof panel) => { pop.setOpen(!(pop.open && panel === p)); setPanel(p); };
  const btn = (p: typeof panel, label: string, Icon: typeof Bell, cls: string) => (
    <button type="button" className={`v2-dock-btn ${cls}`} aria-label={label} aria-haspopup="dialog" aria-expanded={pop.open && panel === p} onClick={() => show(p)}>
      <Icon size={18} /><span className="v2-tip">{label}</span>
    </button>
  );
  const others = ADMIN_NAV_ITEMS.filter((i) => toV2(i.href) === i.href);
  const dark = theme === 'dark';

  return (
    <div className="v2-dock-wrap">
      <nav ref={pop.root as React.RefObject<HTMLElement>} aria-label="Tools" className="v2-dock">
        {V2_PAGES.map((p) => (
          <Link key={p.href} href={p.href} aria-label={p.label} aria-current={p.href === current ? 'page' : undefined} className="v2-dock-btn lg:!hidden"><p.icon size={19} /></Link>
        ))}
        <hr className="lg:!hidden" />
        <button type="button" className="v2-dock-btn max-lg:!hidden" aria-label="New" onClick={openQuickAdd}><Plus size={19} /><span className="v2-tip">New (N)</span></button>
        <hr className="max-lg:!hidden" />
        {btn('tools', 'Other tools', Grid2X2, 'max-lg:!hidden')}
        {btn('look', 'Colours', Palette, 'max-lg:!hidden')}
        <button type="button" className="v2-dock-btn max-lg:!hidden" aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={(e) => toggle(e.currentTarget)}>
          {dark ? <Sun size={18} /> : <Moon size={18} />}<span className="v2-tip">{dark ? 'Light mode' : 'Dark mode'}</span>
        </button>
        <hr className="max-lg:!hidden" />
        <Link href={toClassic(pathname)} className="v2-dock-btn max-lg:!hidden" aria-label="Back to classic admin"><Undo2 size={18} /><span className="v2-tip">Classic admin</span></Link>
        {btn('more', 'More', MoreHorizontal, 'lg:!hidden')}

        <AnimatePresence>
          {pop.open && (
            <motion.div role="dialog" aria-label={panel === 'look' ? 'Colours' : 'Other tools'} className="v2-pop v2-pop-dock"
              initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.14 } }} transition={{ duration: 0.3, ease: CALM }}>
              {panel === 'more' && (
                <>
                  <button type="button" className="v2-item" onClick={() => { close(); openQuickAdd(); }}><Plus size={17} />New booking, trip or coupon</button>
                  <button type="button" className="v2-item" onClick={(e) => toggle(e.currentTarget)}>{dark ? <Sun size={17} /> : <Moon size={17} />}{dark ? 'Light mode' : 'Dark mode'}</button>
                  <Link href={toClassic(pathname)} className="v2-item"><Undo2 size={17} />Classic admin</Link>
                </>
              )}
              {panel !== 'tools' && (
                <>
                  <p className="v2-pop-title">Colours</p>
                  <div className="grid grid-cols-2 gap-1.5 px-1.5 pb-1.5">
                    {PALETTES.map((p) => (
                      <button key={p.id} type="button" aria-pressed={p.id === palette} onClick={() => pick(p.id)} className="v2-item !gap-2.5 !px-2" style={p.id === palette ? { boxShadow: 'inset 0 0 0 1.5px var(--v-text)' } : undefined}>
                        <span aria-hidden="true" className="grid h-8 w-8 flex-none grid-cols-2 overflow-hidden rounded-[10px]" style={{ boxShadow: '0 0 0 1px var(--v-line)' }}>{p.sw.map((c) => <i key={c} style={{ background: c }} />)}</span>
                        {p.label}{p.id === palette && <Check size={15} className="ml-auto" />}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {panel !== 'look' && (
                <>
                  <p className="v2-pop-title">Other tools <span className="v2-faint text-[12px] font-medium">open in classic</span></p>
                  <div className="grid grid-cols-2 gap-0.5">
                    {others.map((i) => <Link key={i.href} href={i.href} className="v2-item !px-2.5"><i.icon size={17} /><span className="truncate">{i.label}</span></Link>)}
                  </div>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </nav>
    </div>
  );
}

/* ── Notifications ── */
function Notifications() {
  const { events, unread, lastSeen, markAllRead, openReview, settings, setSettings } = useAdminLive();
  const { open, setOpen, root } = usePopover('v2-bell');
  return (
    <div ref={root} className="relative">
      <button type="button" className="v2-btn icon relative" aria-label={unread ? `Notifications, ${unread} new` : 'Notifications'} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}>
        {unread ? <BellRing size={17} /> : <Bell size={17} />}
        {unread > 0 && <span className="v2-badge" style={{ right: -3, top: -3 }}>{unread > 9 ? '9+' : unread}</span>}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div role="dialog" aria-label="Notifications" className="v2-pop v2-pop-down max-sm:!-right-12" initial={{ opacity: 0, y: -6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4, transition: { duration: 0.14 } }} transition={{ duration: 0.3, ease: CALM }} style={{ transformOrigin: 'top right' }}>
            <div className="v2-pop-title">Notifications
              <span className="flex items-center gap-2">
                {unread > 0 && <button type="button" className="v2-link" onClick={markAllRead}>Mark all read</button>}
                <button type="button" className="v2-btn ghost icon sm" aria-pressed={settings.sound} aria-label="Sound" title={settings.sound ? 'Sound is on' : 'Sound is off'} onClick={() => setSettings({ sound: !settings.sound })}>{settings.sound ? <Volume2 size={16} /> : <VolumeX size={16} />}</button>
              </span>
            </div>
            {!events.length && <p className="v2-empty !py-8">Nothing yet.</p>}
            <ul>
              {events.slice(0, 25).map((e) => {
                const Icon = (EVENT_STYLE[e.type] || EVENT_STYLE.booking).icon;
                const fresh = Date.parse(e.at) > lastSeen;
                const body = <><Icon className="h-[17px] w-[17px]" /><span className="min-w-0 flex-1"><span className="block truncate">{e.title}</span><span className="v2-faint block truncate text-[12px] font-medium">{e.meta} · {timeAgo(e.at)}</span></span>{fresh && <i className="h-2 w-2 flex-none rounded-full" style={{ background: 'var(--v-down)' }} title="New" />}</>;
                return (
                  <li key={e.id}>
                    {e.type === 'payment_pending' && e.approval
                      ? <button type="button" className="v2-item" onClick={() => { setOpen(false); openReview(e.approval); }}>{body}</button>
                      : <Link href={toV2(e.href)} className="v2-item" onClick={() => setOpen(false)}>{body}</Link>}
                  </li>
                );
              })}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ── Profile ── */
function Profile({ pathname }: { pathname: string }) {
  const router = useRouter();
  const { openShortcuts } = useAdminLive();
  const { open, setOpen, root } = usePopover('v2-profile');
  const [me, setMe] = useState<{ name: string; email: string; photo: string | null }>({ name: 'Admin', email: '', photo: null });
  useEffect(() => {
    let gone = false;
    (async () => {
      const db = createClient();
      const { data: { user } } = await getSessionUser(db);
      if (!user || gone) return;
      const { data } = await db.from('profiles').select('full_name, first_name, last_name, email, avatar_url').eq('id', user.id).single();
      if (!gone) setMe({ name: data?.full_name || [data?.first_name, data?.last_name].filter(Boolean).join(' ') || 'Admin', email: data?.email || user.email || '', photo: data?.avatar_url || null });
    })();
    return () => { gone = true; };
  }, []);
  useEffect(() => setOpen(false), [pathname, setOpen]);
  const signOut = async () => { await createClient().auth.signOut(); router.push('/'); router.refresh(); };
  return (
    <div ref={root} className="relative">
      <button type="button" className="v2-btn icon !p-0" aria-label={`Account: ${me.name}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}><Avatar name={me.name} src={me.photo} size={36} /></button>
      <AnimatePresence>
        {open && (
          <motion.div role="dialog" aria-label="Account" className="v2-pop v2-pop-down !w-64" initial={{ opacity: 0, y: -6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4, transition: { duration: 0.14 } }} transition={{ duration: 0.3, ease: CALM }} style={{ transformOrigin: 'top right' }}>
            <div className="px-3 pb-2 pt-2.5"><b className="block truncate font-semibold">{me.name}</b><span className="v2-faint block truncate text-[12.5px]">{me.email}</span></div>
            <button type="button" className="v2-item" onClick={() => { setOpen(false); openShortcuts(); }}><Keyboard size={17} />Keyboard shortcuts</button>
            <Link href="/" target="_blank" className="v2-item"><ExternalLink size={17} />View website</Link>
            <Link href={toClassic(pathname)} className="v2-item"><Undo2 size={17} />Classic admin</Link>
            <button type="button" className="v2-item" data-tone="bad" onClick={signOut}><LogOut size={17} />Sign out</button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
