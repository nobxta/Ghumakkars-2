import { owedOf, paidOf, remainingOf } from '@/lib/booking-money';
import { CONTACT } from '@/lib/contact';
import { createAdminClient } from '@/lib/supabase/admin';
import { toDateString } from '@/lib/recurrence';
import { todayInIndia, upcomingDepartures } from '@/lib/trip-dates';
import { isClosedForBooking, seatsLeftOn } from '@/lib/trip-seats';
import { withSeats } from '@/lib/trip-seats-server';
import { ownPriceOn } from '@/lib/trip-price';

/** What the AI may know when it writes a mail: our contact details, rules, trips and the bookings of the receiver. */

const rupees = (n: unknown) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
export const longDay = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const line = (v: unknown, max = 400) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const list = (v: unknown, max = 14) => (Array.isArray(v) ? v : []).map((x) => line(typeof x === 'string' ? x : x?.title || x?.name || '', 160)).filter(Boolean).slice(0, max);

/** Short form of /refund-policy (components/LegalPolicyPage.tsx). Change both together. */
const COMPANY = `Ghumakkars runs group trips in India. Website: ${CONTACT.siteUrl}. All trips: ${CONTACT.siteUrl}/trips
Phone and WhatsApp: ${CONTACT.phoneDisplay} (chat link ${CONTACT.whatsappLink}). Email: ${CONTACT.supportEmail}
How to book: open the page of the trip, choose the date and the number of people, then pay in full or pay only the seat-lock amount to hold the seat. The rest is due 5 days before departure unless the trip or booking says otherwise. A seat can be locked for any open date; someone who books after that day pays the rest by the day they leave.
Cancellation by the traveller (${CONTACT.siteUrl}/refund-policy):
- The seat-lock amount is not refundable once the seat is confirmed.
- Charge on the rest of what was paid: 30 days or more before departure 25%, 15 to 29 days 50%, 7 to 14 days 75%, less than 7 days 100%. Payment gateway fees and costs already paid to suppliers can also be taken off, so the exact refund is only known after we check the booking.
- To cancel, the traveller writes to ${CONTACT.supportEmail} from the registered address or on WhatsApp, with booking ID, name, trip, departure date and reason.
- An approved refund is started within 5 to 7 working days, to the way it was paid.
- No refund for no-shows, arriving late at the pickup or leaving the trip early.
If Ghumakkars cancels a trip: full refund, or another departure, or trip credit, as the traveller likes.`;

const COMMON = new Set(['trip', 'trips', 'trek', 'weekend', 'special', 'package', 'tour', 'valley', 'escape', 'from', 'with', 'year', 'christmas', 'delhi', 'dham', 'india', 'himachal', 'himanchal', 'pradesh', 'uttarakhand', 'rajasthan', 'winter', 'summer']);
const namesOf = (t: any) => Array.from(new Set(`${t.title} ${t.destination}`.toLowerCase().match(/[a-z]{4,}/g) || [])).filter((w) => !COMMON.has(w));

const daysUntil = (d: string) => Math.round((new Date(`${d.slice(0, 10)}T00:00:00`).getTime() - todayInIndia().getTime()) / 86_400_000);

function tripFacts(t: any, full: boolean) {
  const closed = isClosedForBooking(t);
  const dates = closed ? [] : upcomingDepartures(t).slice(0, full ? 6 : 3).map((d) => {
    const left = t.is_recurring ? seatsLeftOn(t, d) : Number(t.max_participants) > 0 ? Math.max(0, t.max_participants - (t.current_participants || 0)) : null;
    const days = daysUntil(d);
    const own = ownPriceOn(t, d);
    return `${longDay(d)}${own ? ` at ${rupees(own)} per person` : ''}${days < 2 ? (days ? ' (tomorrow)' : ' (today)') : ''}${left === null ? '' : left === 0 ? ' (full)' : ` (${left} seats left)`}`;
  });
  const out = [
    `"${line(t.title)}" to ${line(t.destination, 80)}: ${closed ? 'NOT open for booking now, no dates' : 'open for booking'}`,
    `  ${rupees(t.discounted_price)} per person${Number(t.original_price) > Number(t.discounted_price) ? ` (before ${rupees(t.original_price)})` : ''}; ${line(t.duration_text, 60) || `${t.duration_days} days`}${!closed && Number(t.seat_lock_price) > 0 ? `; seat-lock amount ${rupees(t.seat_lock_price)} per person` : ''}`,
    ...(closed ? [] : [dates.length === 1 ? `  Only departure of this trip: ${dates[0]}` : `  Next departures of this trip: ${dates.join('; ') || 'no date fixed yet'}`]),
    ...(list(t.pickup_points).length ? [`  Pickup: ${list(t.pickup_points).join('; ')}`] : []),
    `  Page: ${CONTACT.siteUrl}/trips/${t.slug || t.id}`,
  ];
  if (!full) return out.join('\n');
  const more: [string, string][] = [
    ['About', line(t.short_description || t.description, 700)],
    ['Highlights', list(t.highlights).join('; ')],
    ['Included', list(t.included_features).join('; ')],
    ['Not included', list(t.excluded_features).join('; ')],
    ['Free extras', list(t.free_perks).join('; ')],
    ['Days', list(t.day_wise_itinerary).join('; ')],
    ['Early bird price', Number(t.early_bird_price) > 0 ? `${rupees(t.early_bird_price)}. ${line(t.early_bird_conditions, 200)}` : ''],
    ['Rest of the money is due', t.payment_due_days_before ? `${t.payment_due_days_before} days before departure` : ''],
  ];
  return [...out, ...more.filter(([, v]) => v).map(([k, v]) => `  ${k}: ${v}`)].join('\n');
}

/** All trips in short; the ones the mail is about with everything we know. */
async function trips(about: string) {
  const { data } = await createAdminClient().from('trips').select('*').eq('is_active', true).order('is_featured', { ascending: false });
  const live = await withSeats((data || []).filter((t: any) => t.show_on_user_side !== false) as any[]);
  const text = about.toLowerCase();
  const score = (t: any) => namesOf(t).filter((w) => text.includes(w)).length;
  const meant = [...live].filter((t) => score(t) > 0).sort((a, b) => score(b) - score(a)).slice(0, 3);
  return {
    meant: meant.map((t) => tripFacts(t, true)),
    others: live.filter((t) => !meant.includes(t)).map((t) => tripFacts(t, false)),
  };
}

const STATUS: Record<string, string> = {
  pending: 'waiting for payment or our check, NOT confirmed', seat_locked: 'seat locked, rest of the money still to pay', remaining_submitted: 'rest of the money sent, we are checking it',
  confirmed: 'confirmed', on_trip: 'on the trip now', completed: 'trip finished', cancelled: 'cancelled', rejected: 'rejected',
};

/** Name and latest bookings, if the address belongs to a registered user. */
async function customer(email: string) {
  const db = createAdminClient();
  const { data: user } = await db.from('profiles').select('id, full_name, first_name').ilike('email', email.replace(/[\\%_]/g, '\\$&')).limit(1).maybeSingle();
  if (!user) return null;
  const { data } = await db.from('bookings')
    .select('*, trips(title, destination, start_date, discounted_price), payment_transactions(amount, payment_status, amount_refunded)')
    .eq('user_id', user.id).order('created_at', { ascending: false }).limit(4);
  const bookings = (data || []).map((b: any) => {
    const trip = Array.isArray(b.trips) ? b.trips[0] : b.trips;
    const date = b.departure_date || trip?.start_date;
    const days = date ? daysUntil(date) : null;
    return [
      `Booking ${b.booking_reference || String(b.id).slice(0, 8).toUpperCase()}: "${line(trip?.title) || 'trip'}"`,
      date ? `departure ${longDay(date)} (${days! >= 0 ? `in ${days} days` : 'in the past'})` : '',
      `${b.number_of_participants || 1} traveller(s)`, STATUS[b.booking_status] || b.booking_status,
      `total ${rupees(owedOf(b, trip))}, paid ${rupees(paidOf(b))}, still to pay ${rupees(remainingOf(b, trip))}`,
      b.pickup_point || b.pickup_location ? `pickup ${line(b.pickup_point || b.pickup_location, 120)}` : '',
    ].filter(Boolean).join(', ');
  });
  return { name: line(user.full_name || user.first_name, 80), bookings, tripNames: (data || []).map((b: any) => (Array.isArray(b.trips) ? b.trips[0] : b.trips)?.title).filter(Boolean).join(' ') };
}

export async function mailFacts(email: string | null, about: string) {
  const who = email ? await customer(email) : null;
  const all = await trips(`${about} ${who?.tripNames || ''}`);
  const today = todayInIndia(), next = new Date(today);
  next.setDate(next.getDate() + 1);
  return [
    `Today is ${longDay(toDateString(today))}. Tomorrow is ${longDay(toDateString(next))}.`,
    `ABOUT US\n${COMPANY}`,
    ...(all.meant.length ? [`TRIPS THIS MAIL SEEMS TO BE ABOUT\n${all.meant.join('\n')}`] : []),
    `${all.meant.length ? 'OUR OTHER TRIPS' : 'OUR TRIPS'}\n${all.others.join('\n') || '(none)'}`,
    email ? `THE RECEIVER\n${who ? `Name: ${who.name || 'unknown'}\n${who.bookings.join('\n') || 'No bookings.'}` : 'We do not know this address. They can still have a booking under another address.'}` : '',
  ].filter(Boolean).join('\n\n');
}
