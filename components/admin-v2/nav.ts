import { CalendarDays, LayoutGrid, Tag, Users, type LucideIcon } from 'lucide-react';

export const V2 = '/admin-v2';

/** The four pages that exist in Admin V2. Everything else opens in the classic admin. */
export const V2_PAGES: { href: string; label: string; icon: LucideIcon }[] = [
  { href: V2, label: 'Dashboard', icon: LayoutGrid },
  { href: V2 + '/bookings', label: 'Bookings', icon: CalendarDays },
  { href: V2 + '/users', label: 'Users', icon: Users },
  { href: V2 + '/coupons', label: 'Coupons', icon: Tag },
];

export const isV2 = (pathname?: string | null) => pathname === V2 || !!pathname?.startsWith(V2 + '/');

/** Classic admin link → its V2 page. A single booking or user opens in the V2 side sheet. Other links are returned as they are. */
export function toV2(href: string): string {
  const [, path, query = ''] = href.match(/^([^?#]*)(.*)$/) || [];
  if (path === '/admin') return V2 + query;
  if (['/admin/bookings', '/admin/users', '/admin/coupons'].includes(path)) return V2 + path.slice(6) + query;
  const record = path?.match(/^\/admin\/(bookings|users)\/([^/]+)$/);
  return record ? `${V2}/${record[1]}?open=${record[2]}` : href;
}

/** The same page in the classic admin. */
export const toClassic = (pathname: string) => '/admin' + pathname.slice(V2.length);
