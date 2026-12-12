'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, MapPin, User, Wallet, Calendar } from 'lucide-react';
import { createClient, getSessionUser } from '@/lib/supabase/client';

export default function BottomNav() {
  const [user, setUser] = useState<any>(null);
  const pathname = usePathname();
  const supabase = createClient();

  useEffect(() => {
    const getUser = async () => {
      const { data: { user } } = await getSessionUser(supabase);
      setUser(user);
    };

    getUser();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, [supabase]);

  // Only show bottom nav for logged-in users on mobile, but not for admin routes
  if (!user) return null;
  if (pathname?.startsWith('/admin')) return null;

  // A tab stays lit on its child screens too (e.g. a booking's detail page).
  const isActive = (path: string) =>
    path === '/' ? pathname === '/' : pathname === path || !!pathname?.startsWith(path + '/') || (path === '/profile' && pathname === '/referral');

  const navItems = [
    { href: '/', icon: Home, label: 'Home' },
    { href: '/bookings', icon: Calendar, label: 'Bookings' },
    { href: '/wallet', icon: Wallet, label: 'Wallet' },
    { href: '/profile', icon: User, label: 'Profile' },
  ];

  return (
    <nav
      aria-label="Main"
      data-mobile-tab-bar
      className="bk-safe-bottom fixed inset-x-0 bottom-0 z-50 border-t border-black/[0.06] bg-white/95 backdrop-blur-xl md:hidden"
      style={{ boxShadow: '0 -6px 20px rgba(15,23,42,0.05)' }}
    >
      <div className="bk-safe-x mx-auto flex h-16 max-w-md items-stretch justify-around">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={`no-min-touch flex flex-1 flex-col items-center justify-center gap-1 transition-colors ${
                active ? 'text-[#6D28D9]' : 'text-[#7A7F8F] active:text-[#6D28D9]'
              }`}
            >
              <span className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${active ? 'bg-[#EFE9FD]' : ''}`}>
                <Icon className="h-[20px] w-[20px]" strokeWidth={active ? 2.4 : 2} />
              </span>
              <span className={`text-[11px] leading-none ${active ? 'font-bold' : 'font-medium'}`}>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
