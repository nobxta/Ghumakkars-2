'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import AdminNavbar from '@/components/admin/AdminNavbar';
import AdminSidebar from '@/components/admin/AdminSidebar';
import AdminBottomNav from '@/components/admin/AdminBottomNav';
import AdminLiveProvider from '@/components/admin/live/AdminLiveProvider';
import { AdminThemeProvider, ADMIN_THEME_BOOT } from '@/components/admin/AdminTheme';

const COLLAPSE_KEY = 'gk_admin_sidebar_collapsed';

/**
 * Client shell for the admin panel. Only rendered after server layout
 * has verified the user is an admin.
 */
export default function AdminPanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [savedCollapse, setSidebarCollapsed] = useState<boolean | null>(null);
  const sidebarCollapsed = savedCollapse ?? (pathname === '/admin/users');

  // Remember the collapsed state per browser.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(COLLAPSE_KEY);
      if (saved !== null) setSidebarCollapsed(saved === '1');
    } catch { /* storage blocked */ }
  }, []);

  const toggleCollapsed = useCallback(() => {
    setSidebarCollapsed(() => {
      const c = sidebarCollapsed;
      try { localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1'); } catch { /* ignore */ }
      return !c;
    });
  }, [sidebarCollapsed]);

  // "[" toggles the sidebar (ignored while typing in a field).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.key !== '[' || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      toggleCollapsed();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggleCollapsed]);

  const closeSidebar = useCallback(() => setSidebarOpen(false), []);

  // Close the mobile drawer whenever the route changes.
  useEffect(() => setSidebarOpen(false), [pathname]);

  return (
    <AdminThemeProvider>
    <script dangerouslySetInnerHTML={{ __html: ADMIN_THEME_BOOT }} />
    <AdminLiveProvider>
    <div className="gk-admin min-h-screen bg-[#F8F9FB] text-slate-900 font-sans antialiased">
      <AdminSidebar
        isOpen={sidebarOpen}
        onClose={closeSidebar}
        isCollapsed={sidebarCollapsed}
        onToggleCollapse={toggleCollapsed}
      />
      <AdminNavbar onMenuToggle={() => setSidebarOpen(true)} isCollapsed={sidebarCollapsed} />
      <main
        className={`pt-14 pb-16 md:pt-16 md:pb-8 min-h-screen admin-shell-motion transition-[margin] ${
          sidebarCollapsed ? 'md:ml-[72px]' : 'md:ml-64'
        }`}
      >
        <div className="px-3 sm:px-6 py-4 sm:py-6 w-full max-w-[1720px] mx-auto">
          {children}
        </div>
      </main>
      <AdminBottomNav />
    </div>
    </AdminLiveProvider>
    </AdminThemeProvider>
  );
}
