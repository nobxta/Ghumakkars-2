'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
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

// Feather the glass edge in the mask itself. Only its position changes during playback.
function waveImage(dark: boolean) {
  const curve = 'M500 -8 C433 20 568 31 504 56 S462 85 530 108';
  const shape = `<defs><filter id="soft"><feGaussianBlur stdDeviation="3 0.9"/></filter></defs>
    <path d="${curve} H0 V-8 Z" fill="white" filter="url(#soft)"/>
    <path d="${curve}" stroke="white" stroke-width="8" fill="none" opacity=".1"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 100" preserveAspectRatio="none">
    <g transform="${dark ? 'translate(1000 0) scale(-1 1)' : ''}">${shape}</g></svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}

/** Runs before first paint so a dark-theme admin never flashes white on reload. */
export const ADMIN_THEME_BOOT = `try{if(localStorage.getItem('${KEY}')==='dark')document.documentElement.setAttribute('${ATTR}','dark')}catch(e){}`;

const Ctx = createContext<{ theme: AdminThemeName; toggle: (origin: HTMLElement) => void }>({ theme: 'light', toggle: () => {} });

export function AdminThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<AdminThemeName>('light');
  const active = useRef<ViewTransition | null>(null);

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

  // The phone's status bar takes the colour of the bar under it, instead of bright purple.
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) return;
    const before = meta.content;
    meta.content = theme === 'dark' ? '#111722' : '#ffffff';
    return () => { meta.content = before; };
  }, [theme]);

  // Off the admin, the site is always light.
  useEffect(() => () => {
    active.current?.skipTransition();
    document.documentElement.removeAttribute(ATTR);
  }, []);

  const toggle = useCallback((origin: HTMLElement) => {
    const html = document.documentElement;
    const apply = () => {
      if (!origin.isConnected) return;
      const next = html.getAttribute(ATTR) === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(KEY, next); } catch { /* ignore */ }
      flushSync(() => setTheme(next));
    };
    if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      apply();
      return;
    }
    const dark = html.getAttribute(ATTR) !== 'dark';
    html.style.setProperty('--admin-wave', `url("${waveImage(dark)}")`);
    html.classList.add('admin-theme-reveal');
    const transition = document.startViewTransition(apply);
    active.current = transition;
    transition.finished.finally(() => {
      if (active.current !== transition) return;
      active.current = null;
      html.classList.remove('admin-theme-reveal');
      html.style.removeProperty('--admin-wave');
    });
  }, []);

  return <Ctx.Provider value={{ theme, toggle }}>
    {children}
  </Ctx.Provider>;
}

export const useAdminTheme = () => useContext(Ctx);

/** Sun / moon button for the admin navbar. */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, toggle } = useAdminTheme();
  const dark = theme === 'dark';
  return (
    <button
      type="button"
      onClick={event => toggle(event.currentTarget)}
      className={`flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 ${className}`}
      title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      aria-pressed={dark}
    >
      <span className="admin-theme-icon relative">
        {dark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
      </span>
    </button>
  );
}
