'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

/**
 * Light / dark theme for the admin panel only. The choice is kept per browser
 * and applied as <html data-admin-theme="dark">, which app/admin/admin-dark.css
 * keys off (so portalled modals are themed too). Leaving the admin removes it,
 * so the public site is never affected.
 */

export type AdminThemeName = 'light' | 'dark';

const KEY = 'gk_admin_theme';
const ATTR = 'data-admin-theme';

/** Runs before first paint so a dark-theme admin never flashes white on reload. */
export const ADMIN_THEME_BOOT = `try{if(localStorage.getItem('${KEY}')==='dark')document.documentElement.setAttribute('${ATTR}','dark')}catch(e){}`;

const Ctx = createContext<{ theme: AdminThemeName; toggle: () => void }>({ theme: 'light', toggle: () => {} });

export function AdminThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<AdminThemeName>('light');

  useEffect(() => {
    try {
      if (localStorage.getItem(KEY) === 'dark') setTheme('dark');
    } catch { /* storage blocked */ }
  }, []);

  useEffect(() => {
    const html = document.documentElement;
    if (theme === 'dark') html.setAttribute(ATTR, 'dark');
    else html.removeAttribute(ATTR);
  }, [theme]);

  // Off the admin, the site is always light.
  useEffect(() => () => document.documentElement.removeAttribute(ATTR), []);

  const toggle = useCallback(() => {
    setTheme((t) => {
      const next = t === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(KEY, next); } catch { /* ignore */ }
      return next;
    });
  }, []);

  return <Ctx.Provider value={{ theme, toggle }}>{children}</Ctx.Provider>;
}

export const useAdminTheme = () => useContext(Ctx);

/** Sun / moon button for the admin navbar. */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, toggle } = useAdminTheme();
  const dark = theme === 'dark';
  return (
    <button
      type="button"
      onClick={toggle}
      className={`flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 ${className}`}
      title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      aria-pressed={dark}
    >
      {dark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
    </button>
  );
}
