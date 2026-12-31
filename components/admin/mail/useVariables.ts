'use client';

import { useEffect, useMemo, useState } from 'react';
import { owedOf, paidOf, remainingOf } from '@/lib/booking-money';
import { MAIL_VARIABLES } from '@/lib/mailbox/designs';
import type { MailPerson } from '@/lib/mailbox/types';
import { mailApi } from './shared';

const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const day = (d: string | null) => (d ? new Date(`${d.slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const tripOf = (b: any) => (Array.isArray(b.trips) ? b.trips[0] : b.trips);
const dateOf = (b: any): string | null => b.departure_date || tripOf(b)?.start_date || null;

/**
 * Values for {{name}}, {{booking_id}}, … of the one person in To. They come from
 * that person's own booking; what is not found can be typed by hand.
 */
export function useVariables(email: string | null, tokens: string[]) {
  const [found, setFound] = useState<{ email: string; user: any; bookings: any[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [chosen, setChosen] = useState<string | null>(null);
  const needed = tokens.length > 0;

  useEffect(() => { setTyped({}); setChosen(null); }, [email]);
  useEffect(() => {
    if (!email || !needed || found?.email === email) return;
    let live = true;
    setLoading(true);
    (async () => {
      const { people } = await mailApi<{ people: MailPerson[] }>(`/api/admin/mail/people?q=${encodeURIComponent(email)}`);
      const person = people.find((p) => p.email.toLowerCase() === email);
      const data = person ? await mailApi<{ user: any; bookings: any[] }>(`/api/admin/users/${person.id}`) : null;
      if (live) setFound({ email, user: data?.user || null, bookings: data?.bookings || [] });
    })().catch(() => { if (live) setFound({ email, user: null, bookings: [] }); }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; setLoading(false); };
  }, [email, needed, found?.email]);

  // Never the values of the person who was in To before.
  const mine = found && found.email === email ? found : null;
  const bookings = useMemo(() => {
    const open = (b: any) => !['cancelled', 'rejected'].includes(b.booking_status);
    const today = new Date().toISOString().slice(0, 10);
    const rank = (b: any) => (open(b) ? ((dateOf(b) || '') >= today ? 0 : 1) : 2);
    return [...(mine?.bookings || [])].sort((a, b) => rank(a) - rank(b));
  }, [mine]);
  const booking = bookings.find((b) => b.id === chosen) || bookings[0] || null;

  const values = useMemo(() => {
    const v: Record<string, string> = {};
    if (mine?.user) v.name = mine.user.first_name || String(mine.user.full_name || '').split(' ')[0] || '';
    if (booking) {
      Object.assign(v, {
        booking_id: String(booking.id).slice(0, 8).toUpperCase(), trip_name: tripOf(booking)?.title || '', trip_date: day(dateOf(booking)),
        travellers: String(booking.number_of_participants || ''),
        // The same sums as in the admin: owedOf is the full price after discounts, remainingOf what is still open.
        amount_total: rupees(owedOf(booking)), amount_paid: rupees(paidOf(booking)), amount_due: rupees(remainingOf(booking)),
      });
    }
    for (const [k, t] of Object.entries(typed)) if (t.trim()) v[k] = t.trim();
    return v;
  }, [mine, booking, typed]);

  return {
    values, typed, loading, booking,
    options: bookings.map((b) => ({ id: b.id as string, label: tripOf(b)?.title || 'Booking', hint: [String(b.id).slice(0, 8).toUpperCase(), day(dateOf(b)), b.booking_status].filter(Boolean).join(', ') })),
    choose: setChosen,
    type: (key: string, value: string) => setTyped((t) => ({ ...t, [key]: value })),
    found: !!mine?.user,
    missing: tokens.filter((t) => !values[t]),
    byHand: tokens.filter((t) => !values[t] || typed[t] !== undefined),
    label: (key: string) => MAIL_VARIABLES.find((v) => v.key === key)?.label || key,
  };
}
