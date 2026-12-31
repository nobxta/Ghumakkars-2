'use client';

import styles from './AdminSidebar.module.css';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import BrandWordmark from '@/components/BrandWordmark';
import { usePathname } from 'next/navigation';
import { MapPin, X, ChevronsLeft, ExternalLink } from 'lucide-react';
import { useAdminLive } from '@/components/admin/live/AdminLiveProvider';
import { ADMIN_NAV, isAdminNavActive } from '@/components/admin/adminNav';

interface AdminSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

function Brand({ onClick }: { onClick?: () => void }) {
  return (
    <Link href="/admin" onClick={onClick} aria-label="Ghumakkars Admin Console" className={styles.brand}>
      <div className={styles.mark + " flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#8B5CF6] to-[#6D28D9] text-white shadow-[0_4px_12px_rgba(117,65,245,0.35)]"}>
        <MapPin className="h-[18px] w-[18px]" />
      </div>
      <div className={styles.wordmark}>
        <BrandWordmark className="h-[22px]" />
        <div className="mt-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#7541F5]">Admin Console</div>
      </div>
    </Link>
  );
}

export default function AdminSidebar({
  isOpen,
  onClose,
  isCollapsed = false,
  onToggleCollapse,
}: AdminSidebarProps) {
  const pathname = usePathname();
  const [openErrors, setOpenErrors] = useState(0);
  const { unreadMail } = useAdminLive();

  // Badge: open website problems (customer typos and declined cards are not counted). Re-checked on navigation.
  useEffect(() => {
    fetch('/api/admin/error-logs?summary=1', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setOpenErrors(data?.unresolved || 0))
      .catch(() => {});
  }, [pathname]);

  const drawer = useRef<HTMLElement>(null);
  useEffect(() => {
    const menu = drawer.current;
    if (!isOpen || !menu) return;
    const opener = document.activeElement;
    const desktop = window.matchMedia('(min-width: 768px)');
    const closeOnDesktop = () => { if (desktop.matches) onClose(); };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusClose = () => menu.querySelector('button')?.focus({ preventScroll: true });
    const frame = requestAnimationFrame(focusClose);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key !== 'Tab') return;
      const items = menu.querySelectorAll<HTMLElement>('a[href],button');
      const first = items[0], last = items[items.length - 1];
      if (document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    };
    desktop.addEventListener('change', closeOnDesktop);
    window.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(frame);
      desktop.removeEventListener('change', closeOnDesktop);
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      if (opener instanceof HTMLElement && !desktop.matches) opener.focus({ preventScroll: true });
    };
  }, [isOpen, onClose]);

  return (
    <>
      {/* ── Mobile drawer ── */}
      <div
        className={`fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] motion-safe:transition-opacity motion-safe:duration-200 md:hidden ${
          isOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside ref={drawer} id="admin-mobile-menu" role="dialog" aria-modal="true" aria-label="Navigation"
        className={`fixed inset-y-0 left-0 z-50 ${styles.drawer} flex w-72 max-w-[85vw] flex-col bg-white  md:hidden ${
          isOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full invisible'
        }`}
        aria-hidden={!isOpen}
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-slate-100 px-4">
          <Brand onClick={onClose} />
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <Navigation errors={openErrors} mails={unreadMail} onClose={onClose} />
        <div className="border-t border-slate-100 p-3">
          <Link
            onClick={onClose}
            href="/"
            target="_blank"
            className="flex h-9 items-center gap-3 rounded-lg px-3 text-[13.5px] font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <ExternalLink className="h-[18px] w-[18px] text-slate-400" />
            View website
          </Link>
        </div>
      </aside>

      {/* ── Desktop sidebar ── */}
      <aside className={styles.rail + ' fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-slate-200/80 bg-white md:flex'}
        data-compact={isCollapsed}>
        <div className={styles.brandBar + ' border-b border-slate-100'}><Brand /></div>
        <Navigation errors={openErrors} mails={unreadMail} compact={isCollapsed} />
        <div className={styles.footer + ' border-t border-slate-100'}>
          <Link href="/" target="_blank" aria-label="View website" title="View website" className={styles.row}>
            <ExternalLink size={18} />
            <span className={styles.label}>View website</span>
          </Link>
          {onToggleCollapse && (
            <button type="button" onClick={onToggleCollapse} aria-expanded={!isCollapsed}
              title={isCollapsed ? 'Expand sidebar ([)' : 'Collapse sidebar ([)'}
              aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className={styles.row}>
              <ChevronsLeft size={18} />
              <span className={styles.label}>Collapse <kbd>[</kbd></span>
            </button>
          )}
        </div>
      </aside>
    </>
  );
}

function Navigation({ compact = false, onClose, errors, mails }: {
  compact?: boolean; onClose?: () => void; errors: number; mails: number;
}) {
  const pathname = usePathname();
  const list = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ label: string; y: number } | null>(null);

  useLayoutEffect(() => {
    const root = list.current;
    if (!root) return;
    const active = root.querySelector<HTMLElement>('[aria-current="page"]');
    const align = () => {
      if (!active || !root.offsetHeight) return;
      root.style.setProperty('--active-y', active.offsetTop + 'px');
      root.dataset.active = 'true';
    };
    delete root.dataset.active;
    align();
    const observer = new ResizeObserver(align);
    observer.observe(root);
    const scroller = root.parentElement!;
    if (active && scroller.clientHeight) {
      const y = active.offsetTop;
      if (y < scroller.scrollTop || y + active.offsetHeight > scroller.scrollTop + scroller.clientHeight)
        scroller.scrollTop = y - (scroller.clientHeight - active.offsetHeight) / 2;
    }
    return () => observer.disconnect();
  }, [pathname, compact]);

  useEffect(() => { setTip(null); }, [compact, pathname]);

  function highlight(link: HTMLAnchorElement) {
    const root = list.current;
    if (!root) return;
    root.style.setProperty('--hover-y', link.offsetTop + 'px');
    root.dataset.hover = String(!link.hasAttribute('aria-current'));
    if (compact) {
      const box = link.getBoundingClientRect();
      setTip({ label: link.getAttribute('aria-label')!, y: box.top + box.height / 2 });
    }
  }

  function clear() {
    if (list.current) delete list.current.dataset.hover;
    setTip(null);
  }

  return (
    <>
      <nav className={styles.scroll + ' admin-sidebar-scroll'} aria-label="Admin navigation"
        onScroll={clear} onPointerLeave={clear} onBlur={clear}>
        <div ref={list} className={styles.list}>
          <span aria-hidden className={styles.hover} />
          <span aria-hidden className={styles.active} />
          {ADMIN_NAV.map(group => (
            <div key={group.label}>
              <div className={styles.heading} onPointerEnter={clear}><span>{group.label}</span></div>
              <ul aria-label={group.label}>
                {group.items.map(({ href, label, icon: Icon }) => {
                  const active = isAdminNavActive(pathname, href);
                  const count = href === '/admin/error-logs' ? errors : href === '/admin/mail' ? mails : 0;
                  return (
                    <li key={href}>
                      <Link href={href} className={styles.row} aria-current={active ? 'page' : undefined}
                        aria-label={count ? label + ' (' + count + ')' : label}
                        onClick={() => { clear(); onClose?.(); }}
                        onFocus={e => { if (e.currentTarget.matches(':focus-visible')) highlight(e.currentTarget); }}
                        onPointerEnter={e => { if (e.pointerType === 'mouse') highlight(e.currentTarget); }}
                        onPointerMove={e => {
                          if (e.pointerType !== 'mouse') return;
                          const box = e.currentTarget.getBoundingClientRect();
                          e.currentTarget.style.setProperty('--spot', (e.clientX - box.left) + 'px');
                        }}
                      >
                        <Icon size={18} strokeWidth={active ? 2.25 : 1.9} />
                        <span className={styles.label}>{label}</span>
                        {count > 0 && <span className={styles.badge}>{count > 99 ? '99+' : count}</span>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </nav>
      {compact && tip && <span aria-hidden className={styles.tip} style={{ top: tip.y }}>{tip.label}</span>}
    </>
  );
}
