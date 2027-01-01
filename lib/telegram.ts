import { createAdminClient } from '@/lib/supabase/admin';
import { seatLockBaseOf, payableNowOf } from '@/lib/booking-money';
import { getSiteUrl } from '@/lib/site-url';

/**
 * Telegram bot integration.
 *
 * Settings (bot token, admin chat IDs, webhook secret) live in the
 * `telegram_settings` table and are managed from the admin Settings page.
 * Everything here runs server-side only (the token must never reach the client).
 */

export interface TelegramSettings {
  enabled: boolean;
  bot_token: string | null;
  bot_username: string | null;
  admin_chat_ids: string[];
  webhook_secret: string | null;
  notify_new_booking: boolean;
  notify_payments: boolean;
}

export async function getTelegramSettings(): Promise<TelegramSettings | null> {
  try {
    const admin = createAdminClient();
    const { data } = await admin.from('telegram_settings').select('*').eq('id', 1).single();
    return (data as TelegramSettings) || null;
  } catch {
    return null;
  }
}

const API = (token: string, method: string) => `https://api.telegram.org/bot${token}/${method}`;

export async function tgCall(method: string, body: Record<string, unknown>, tokenOverride?: string) {
  let token = tokenOverride;
  if (!token) {
    const s = await getTelegramSettings();
    token = s?.bot_token || undefined;
  }
  if (!token) return { ok: false, error: 'No bot token configured' };
  try {
    const res = await fetch(API(token, method), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return await res.json();
  } catch (e: any) {
    return { ok: false, error: e?.message || 'Telegram request failed' };
  }
}

export async function sendTelegramMessage(chatId: string, text: string, replyMarkup?: unknown, tokenOverride?: string) {
  return tgCall('sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
  }, tokenOverride);
}

export async function editTelegramMessage(chatId: string | number, messageId: number, text: string, tokenOverride?: string, replyMarkup?: unknown) {
  return tgCall('editMessageText', {
    chat_id: chatId,
    message_id: messageId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
  }, tokenOverride);
}

export async function answerCallbackQuery(callbackQueryId: string, text?: string, tokenOverride?: string) {
  return tgCall('answerCallbackQuery', { callback_query_id: callbackQueryId, ...(text ? { text } : {}) }, tokenOverride);
}

/**
 * Send a message to every configured admin chat.
 * `force` bypasses the enabled flag (used for the "Send test" button so you
 * can verify setup before switching alerts on).
 */
export async function sendToAdmins(text: string, replyMarkup?: unknown, force = false) {
  const s = await getTelegramSettings();
  if (!s?.bot_token || !s.admin_chat_ids?.length) return { ok: false, error: 'Missing bot token or admin chat IDs' };
  if (!s.enabled && !force) return { ok: false, error: 'disabled' };
  const results = await Promise.all(
    s.admin_chat_ids.map((id) => sendTelegramMessage(String(id).trim(), text, replyMarkup, s.bot_token!))
  );
  return { ok: true, results };
}

// ─────────────────────────── formatting helpers ───────────────────────────

export function esc(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const DIVIDER = '━━━━━━━━━━━━━━━━';
const IST = 'Asia/Kolkata';

/** "Sat, 12 Dec 2026" — tolerant of date-only strings and bad input. */
function fmtDate(d: unknown): string {
  if (!d) return '';
  const dt = new Date(String(d));
  if (Number.isNaN(dt.getTime())) return String(d);
  const part = (o: Intl.DateTimeFormatOptions) => dt.toLocaleDateString('en-IN', { ...o, timeZone: IST });
  return `${part({ weekday: 'short' })} ${part({ day: 'numeric' })} ${part({ month: 'short' })} ${part({ year: 'numeric' })}`;
}

/** "4 Dec, 10:32 am" in IST. */
function fmtStamp(d: unknown): string {
  if (!d) return '';
  const dt = new Date(String(d));
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: IST });
}

/** "in 8 days" / "tomorrow" / "today" / "3 days ago", counted in IST calendar days. */
function countdown(d: unknown): string {
  if (!d) return '';
  const target = new Date(String(d));
  if (Number.isNaN(target.getTime())) return '';
  const dayKey = (x: Date) => x.toLocaleDateString('en-CA', { timeZone: IST }); // YYYY-MM-DD
  const diff = Math.round((Date.parse(dayKey(target)) - Date.parse(dayKey(new Date()))) / 86400000);
  if (diff === 0) return 'today';
  if (diff === 1) return 'tomorrow';
  if (diff > 1) return `in ${diff} days`;
  if (diff === -1) return 'yesterday';
  return `${-diff} days ago`;
}

function progressBar(frac: number): string {
  const f = Math.max(0, Math.min(1, frac || 0));
  const filled = Math.round(f * 10);
  return `${'▰'.repeat(filled)}${'▱'.repeat(10 - filled)} ${Math.round(f * 100)}%`;
}

/** wa.me link for an Indian phone number, or null if it doesn't look like one. */
function whatsappUrl(phone: unknown): string | null {
  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (digits.length === 10) digits = `91${digits}`;
  return digits.length >= 11 && digits.length <= 15 ? `https://wa.me/${digits}` : null;
}

function modeLabel(mode: unknown): string {
  const m = String(mode || '').toLowerCase();
  if (m === 'razorpay') return 'Razorpay';
  if (m === 'cash') return 'Cash';
  if (m === 'wallet') return 'Wallet';
  if (m === 'manual') return 'UPI / manual';
  return m ? m.replace(/_/g, ' ') : '';
}

const STATUS_LABEL: Record<string, string> = {
  pending: '🟡 Pending',
  seat_locked: '🔒 Seat locked',
  remaining_submitted: '💵 Balance submitted',
  confirmed: '🟢 Confirmed',
  rejected: '🔴 Rejected',
  cancelled: '⚫ Cancelled',
};
const statusLabel = (s: unknown) => STATUS_LABEL[String(s)] || esc(s);

/** Discount-aware money for a booking (matches the rest of the app). */
function bookingMoney(b: any, trip: any) {
  const pax = Number(b.number_of_participants) || 1;
  const coupon = parseFloat(String(b.coupon_discount || 0)) || 0;
  const wallet = parseFloat(String(b.wallet_amount_used || 0)) || 0;
  const isSeatLock = b.payment_method === 'seat_lock' || ['seat_locked', 'remaining_submitted'].includes(b.booking_status);
  const full = isSeatLock
    ? Math.max(0, seatLockBaseOf(b, trip) - coupon - wallet)
    : (parseFloat(String(b.final_amount || 0)) > 0
        ? parseFloat(String(b.final_amount))
        : Math.max(0, (parseFloat(String(b.total_price || 0)) || (Number(trip?.discounted_price) || 0) * pax) - coupon - wallet));
  const paid = (b.is_offline_booking || !b.user_id)
    ? parseFloat(String(b.amount_paid || 0))
    : (b.payment_transactions || []).filter((t: any) => t.payment_status === 'verified').reduce((s: number, t: any) => s + parseFloat(String(t.amount || 0)), 0);
  // Amount the customer has SUBMITTED but you haven't approved yet.
  const submitted = (b.payment_transactions || [])
    .filter((t: any) => t.payment_status === 'pending')
    .reduce((s: number, t: any) => s + parseFloat(String(t.amount || 0)), 0);
  return { pax, coupon, wallet, full, paid, submitted, due: Math.max(0, full - paid) };
}

function personLine(name: unknown, age: unknown, gender: unknown, lead = false): string {
  const bits = [esc(name)];
  if (age) bits.push(esc(age));
  if (gender) bits.push(esc(String(gender)[0].toUpperCase()));
  return `${lead ? '⭐' : '•'} ${bits.join(', ')}${lead ? ' <i>(lead)</i>' : ''}`;
}

function passengerLines(b: any): string[] {
  const list = Array.isArray(b.passengers) ? b.passengers : [];
  const primaryName = String(b.primary_passenger_name || '').trim().toLowerCase();
  const out = [personLine(b.primary_passenger_name || '—', b.primary_passenger_age, b.primary_passenger_gender, true)];
  list.forEach((p: any) => {
    if (!p?.name) return;
    if (String(p.name).trim().toLowerCase() === primaryName) return;
    out.push(personLine(p.name, p.age, p.gender));
  });
  return out;
}

/** Load a booking with trip + transactions for messaging. */
async function loadBooking(bookingId: string) {
  const admin = createAdminClient();
  const { data: b } = await admin
    .from('bookings')
    .select('*, trips(title, destination, discounted_price, start_date, end_date, is_recurring, duration_days), payment_transactions(id, amount, payment_status, payment_mode, payment_type, payment_method, created_at)')
    .eq('id', bookingId)
    .single();
  if (!b) return null;
  let profile: any = null;
  if (b.user_id) {
    const { data: p } = await admin.from('profiles').select('first_name, last_name, email, phone').eq('id', b.user_id).single();
    profile = p;
  }
  if (b.b2b_account_id) {
    const { data: seller } = await admin.from('b2b_accounts').select('company').eq('id', b.b2b_account_id).single();
    b.b2b_company = seller?.company;
  }
  return { booking: b, trip: Array.isArray(b.trips) ? b.trips[0] : b.trips, profile };
}

function customerLine(b: any, profile: any) {
  const name = b.primary_passenger_name || (profile?.first_name ? `${profile.first_name} ${profile.last_name || ''}`.trim() : profile?.email) || 'Customer';
  const phone = b.primary_passenger_phone || b.contact_phone || profile?.phone || '';
  const email = b.primary_passenger_email || profile?.email || '';
  return { name, phone, email };
}

function methodLabel(b: any): string {
  if (b.b2b_account_id) return 'B2B price';
  if (b.is_offline_booking) return 'Offline';
  if (b.payment_mode === 'razorpay') return 'Razorpay';
  if (b.payment_mode === 'cash') return 'Cash';
  if (b.payment_method === 'seat_lock') return 'Seat lock (UPI)';
  return 'Manual / UPI';
}

function commonBlock(b: any, trip: any, profile: any): string {
  const m = bookingMoney(b, trip);
  const c = customerLine(b, profile);
  const dep = trip?.is_recurring && b.departure_date ? b.departure_date : trip?.start_date;

  // ── Trip ──
  const tripLines = [
    `🏔 <b>${esc(trip?.title || 'Trip')}</b>`,
    trip?.destination ? `📌 ${esc(trip.destination)}` : '',
    dep
      ? `📅 ${esc(fmtDate(dep))}${trip?.duration_days ? ` · ${esc(trip.duration_days)} days` : ''}${countdown(dep) ? ` · <i>${esc(countdown(dep))}</i>` : ''}`
      : '',
    b.pickup_point ? `🚌 Pickup: ${esc(b.pickup_point)}` : '',
  ];

  // ── Customer ── (phone/email in <code> so they copy with one tap)
  const customer = [
    `👤 <b>${esc(c.name)}</b>`,
    b.b2b_account_id ? `🏢 Booked by seller <b>${esc(b.b2b_company || '')}</b>` : '',
    c.phone ? `📞 <code>${esc(c.phone)}</code>` : '',
    c.email ? `✉️ <code>${esc(c.email)}</code>` : '',
  ];

  // ── Travellers ── (collapsible when the group is large)
  const pax = passengerLines(b);
  const paxBlock = `👥 <b>Travellers · ${m.pax}</b>\n<blockquote${pax.length > 4 ? ' expandable' : ''}>${pax.join('\n')}</blockquote>`;

  // ── Money ──
  const discounts = [
    b.coupon_code ? `🏷 ${esc(b.coupon_code)}${m.coupon > 0 ? ` −${inr(m.coupon)}` : ''}` : (m.coupon > 0 ? `🏷 Coupon −${inr(m.coupon)}` : ''),
    m.wallet > 0 ? `👛 Wallet −${inr(m.wallet)}` : '',
  ].filter(Boolean).join('  ·  ');
  const money = [
    `💳 <b>Payment</b> · ${esc(methodLabel(b))}`,
    `<b>${inr(m.paid)}</b> paid of ${inr(m.full)}`,
    m.full > 0
      ? `<code>${progressBar(m.paid / m.full)}</code>  ${m.due > 0 ? `<b>${inr(m.due)}</b> due` : '✨ <b>Fully paid</b>'}`
      : '',
    m.submitted > 0 ? `⏳ <b>${inr(m.submitted)}</b> submitted, <i>awaiting approval</i>` : '',
    discounts,
  ];

  const footer = `🆔 <code>${esc(String(b.id).slice(0, 8).toUpperCase())}</code> · ${statusLabel(b.booking_status)}${b.created_at ? ` · booked ${esc(fmtStamp(b.created_at))}` : ''}`;

  return [
    tripLines.filter(Boolean).join('\n'),
    customer.filter(Boolean).join('\n'),
    paxBlock,
    money.filter(Boolean).join('\n'),
    `${DIVIDER}\n${footer}`,
  ].join('\n\n');
}

/** Someone used an invite link and is now a seller. */
export function notifySellerJoined(a: { id: string; company: string; first_name: string; last_name: string; phone: string; email: string; gst_number: string | null }, invite: string | null) {
  const chat = whatsappUrl(a.phone);
  return sendToAdmins([
    `🏢 <b>New seller: ${esc(a.company)}</b>`,
    [`👤 ${esc(a.first_name)} ${esc(a.last_name)}`, `📞 <code>${esc(a.phone)}</code>`, `✉️ <code>${esc(a.email)}</code>`, a.gst_number && `🧾 GST <code>${esc(a.gst_number)}</code>`, invite && `🔗 Your invite: ${esc(invite)}`].filter(Boolean).join('\n'),
    [chat && `<a href="${chat}">WhatsApp</a>`, `<a href="${getSiteUrl()}/admin/b2b/sellers/${a.id}">Open in admin</a>`].filter(Boolean).join('  ·  '),
  ].join('\n\n'));
}

/** Buttons that every booking message carries: admin link + WhatsApp the customer. */
function linkButtons(b: any, profile: any): Array<Array<Record<string, string>>> {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  const wa = whatsappUrl(customerLine(b, profile).phone);
  const row: Array<Record<string, string>> = [];
  if (appUrl) row.push({ text: '🔗 Open in admin', url: `${appUrl}/admin/bookings/${b.id}` });
  if (wa) row.push({ text: '💬 WhatsApp', url: wa });
  return row.length ? [row] : [];
}

/**
 * Rebuild a booking message from fresh data with a new header (used by the
 * webhook after Approve / Reject so the edited message keeps its formatting
 * and shows the updated paid / due figures).
 */
export async function buildBookingMessage(bookingId: string, header: string) {
  const loaded = await loadBooking(bookingId);
  if (!loaded) return null;
  const { booking, trip, profile } = loaded;
  const rows = linkButtons(booking, profile);
  return {
    text: `${header}\n${DIVIDER}\n\n${commonBlock(booking, trip, profile)}`,
    replyMarkup: rows.length ? { inline_keyboard: rows } : undefined,
  };
}

/**
 * Notify admins that a payment is waiting for approval. If the booking has a
 * pending transaction, the message carries inline Approve / Reject buttons.
 */
export async function notifyPaymentForApproval(bookingId: string) {
  const s = await getTelegramSettings();
  if (!s?.enabled || (!s.notify_payments && !s.notify_new_booking)) return;
  const loaded = await loadBooking(bookingId);
  if (!loaded) return;
  const { booking, trip, profile } = loaded;

  const pending = (booking.payment_transactions || [])
    .filter((t: any) => t.payment_status === 'pending')
    .sort((a: any, c: any) => new Date(c.created_at).getTime() - new Date(a.created_at).getTime())[0];

  // If nothing is pending review, only the "new booking" heads-up applies —
  // and only for a genuinely new, unreviewed booking. Admin actions that land
  // on seat_locked/confirmed (e.g. recording a cash payment) must NOT fire a
  // spurious "NEW BOOKING" alert.
  if (!pending && booking.booking_status !== 'pending') return;
  // Respect the two Telegram toggles in Admin → Settings.
  if (pending && !s.notify_payments) return;
  if (!pending && !s.notify_new_booking) return;

  const { text, replyMarkup } = approvalMessage(booking, trip, profile, pending);
  const sent: any = await sendToAdmins(text, replyMarkup);
  // Remember where the Approve/Reject buttons went, so a decision made on the
  // website (or by another admin) can update every copy of this alert.
  if (pending && sent?.ok) await rememberApprovalMessages(pending.id, booking.id, s.admin_chat_ids, sent.results);
}

/** "Needs approval" (with Approve/Reject) or "New booking" message. */
function approvalMessage(booking: any, trip: any, profile: any, pending: any) {
  const isRemaining = booking.booking_status === 'remaining_submitted';
  let header: string;
  if (pending) {
    const amt = parseFloat(String(pending.amount || 0)) || 0;
    const mode = modeLabel(pending.payment_mode);
    header = [
      isRemaining ? '💵 <b>BALANCE PAYMENT · needs approval</b>' : '🟡 <b>PAYMENT · needs approval</b>',
      `<b>${inr(amt)}</b>${mode ? ` via ${esc(mode)}` : ''} · ${esc(fmtStamp(pending.created_at))}`,
    ].join('\n');
  } else {
    header = '🆕 <b>NEW BOOKING</b>';
  }

  const text = `${header}\n${DIVIDER}\n\n${commonBlock(booking, trip, profile)}`;

  const links = linkButtons(booking, profile);
  const replyMarkup = pending
    ? {
        inline_keyboard: [
          [
            { text: '✅ Approve', callback_data: `approve:${pending.id}` },
            { text: '❌ Reject', callback_data: `reject:${pending.id}` },
          ],
          ...links,
        ],
      }
    : (links.length ? { inline_keyboard: links } : undefined);
  return { text, replyMarkup };
}

// ─────────────────────── approval alerts kept in sync ───────────────────────

async function rememberApprovalMessages(transactionId: string, bookingId: string, chatIds: string[], results: any[]) {
  const rows = (results || [])
    .map((r: any, i: number) => (r?.ok && r.result?.message_id
      ? { transaction_id: transactionId, booking_id: bookingId, chat_id: String(chatIds[i]).trim(), message_id: r.result.message_id }
      : null))
    .filter(Boolean);
  if (!rows.length) return;
  try {
    await createAdminClient().from('telegram_alert_messages').insert(rows);
  } catch (e) {
    console.error('Telegram: could not remember alert messages', e);
  }
}

/**
 * A pending payment was approved or rejected (website or Telegram): rewrite
 * every Telegram alert that still shows Approve/Reject for it, so nobody acts
 * on it twice. Returns how many messages were updated. Never throws.
 */
export async function resolveApprovalAlerts(
  transactionId: string,
  decision: 'verified' | 'rejected',
  reviewer?: string | null,
): Promise<number> {
  try {
    const s = await getTelegramSettings();
    if (!s?.bot_token) return 0;
    const admin = createAdminClient();
    const { data: rows } = await admin
      .from('telegram_alert_messages')
      .select('id, booking_id, chat_id, message_id')
      .eq('transaction_id', transactionId);
    if (!rows?.length) return 0;

    const stamp = fmtStamp(new Date());
    const by = reviewer ? ` by ${esc(reviewer)}` : '';
    const header = decision === 'verified'
      ? `✅ <b>APPROVED</b>${by} · ${esc(stamp)}`
      : `❌ <b>REJECTED</b>${by} · ${esc(stamp)}`;
    const built = await buildBookingMessage(rows[0].booking_id, header);
    if (!built) return 0;

    let updated = 0;
    for (const r of rows) {
      const res: any = await editTelegramMessage(r.chat_id, Number(r.message_id), built.text, s.bot_token, built.replyMarkup);
      if (res?.ok || /not modified/i.test(String(res?.description || ''))) updated++;
    }
    await admin.from('telegram_alert_messages').delete().in('id', rows.map((r: any) => r.id));
    return updated;
  } catch (e) {
    console.error('Telegram: could not update approval alerts', e);
    return 0;
  }
}

// ─────────────────────────── info alerts ───────────────────────────

function payMethodLabel(m: unknown): string {
  const v = String(m || '').toLowerCase();
  return ({ upi: 'UPI', card: 'Card', netbanking: 'Net banking', wallet: 'Wallet', emi: 'EMI', paylater: 'Pay later' } as Record<string, string>)[v] || '';
}

function paymentTypeLabel(t: unknown): string {
  const v = String(t || '').toLowerCase();
  if (v === 'seat_lock') return 'Seat-lock deposit';
  if (v === 'remaining') return 'Balance payment';
  if (v === 'full') return 'Full payment';
  return 'Payment';
}

/** Header for a Razorpay payment: what came in, what for, and what's left. */
function razorpayHeader(b: any, trip: any): string {
  const txn = (b.payment_transactions || [])
    .filter((t: any) => t.payment_status === 'verified' && t.payment_mode === 'razorpay')
    .sort((a: any, c: any) => new Date(c.created_at).getTime() - new Date(a.created_at).getTime())[0];
  const m = bookingMoney(b, trip);
  const lines = ['🟢 <b>RAZORPAY PAYMENT RECEIVED</b>'];
  if (txn) {
    const how = payMethodLabel(txn.payment_method);
    lines.push(`<b>${inr(parseFloat(String(txn.amount || 0)) || 0)}</b> · ${paymentTypeLabel(txn.payment_type)}${how ? ` · ${how}` : ''}`);
  }
  if (m.due <= 0) lines.push('✨ <b>Now fully paid</b>');
  return lines.join('\n');
}

/** Plain info notification (no action needed), e.g. Razorpay auto-confirm. */
export async function notifyBookingInfo(bookingId: string, kind: 'razorpay_confirmed' | 'confirmed' | 'rejected' | 'cancelled') {
  const s = await getTelegramSettings();
  if (!s?.enabled) return;
  if (kind === 'razorpay_confirmed' && !s.notify_payments && !s.notify_new_booking) return;
  const loaded = await loadBooking(bookingId);
  if (!loaded) return;
  const { text, replyMarkup } = infoMessage(loaded.booking, loaded.trip, loaded.profile, kind);
  await sendToAdmins(text, replyMarkup);
}

type InfoKind = 'razorpay_confirmed' | 'confirmed' | 'rejected' | 'cancelled';

function infoMessage(booking: any, trip: any, profile: any, kind: InfoKind) {
  const head = kind === 'razorpay_confirmed' ? razorpayHeader(booking, trip)
    : kind === 'confirmed' ? '🟢 <b>BOOKING CONFIRMED</b>'
    : kind === 'rejected' ? '🔴 <b>BOOKING REJECTED</b>'
    : '⚫ <b>BOOKING CANCELLED</b>';
  const rows = linkButtons(booking, profile);
  return {
    text: `${head}\n${DIVIDER}\n\n${commonBlock(booking, trip, profile)}`,
    replyMarkup: rows.length ? { inline_keyboard: rows } : undefined,
  };
}

/**
 * A customer started a Razorpay checkout and didn't finish (window closed, or
 * the 30-minute sweep found it unpaid). A warm lead: worth a WhatsApp now.
 * Skipped when the same customer already has another live booking for the trip
 * (they retried and it went through). Never throws.
 */
export async function notifyAbandonedCheckout(bookingId: string, reason: string) {
  try {
    const s = await getTelegramSettings();
    if (!s?.enabled || !s.notify_new_booking) return;
    const loaded = await loadBooking(bookingId);
    if (!loaded) return;
    const { booking, trip, profile } = loaded;

    if (booking.user_id && booking.trip_id) {
      const { count } = await createAdminClient()
        .from('bookings')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', booking.user_id)
        .eq('trip_id', booking.trip_id)
        .neq('id', booking.id)
        .in('booking_status', ['confirmed', 'seat_locked', 'remaining_submitted'])
        .gte('created_at', booking.created_at);
      if ((count || 0) > 0) return;
    }

    const { text, replyMarkup } = abandonedMessage(booking, trip, profile, reason);
    await sendToAdmins(text, replyMarkup);
  } catch (e) {
    console.error('Telegram: abandoned checkout alert failed', e);
  }
}

function abandonedMessage(booking: any, trip: any, profile: any, reason: string) {
    const m = bookingMoney(booking, trip);
    const c = customerLine(booking, profile);
    const dep = trip?.is_recurring && booking.departure_date ? booking.departure_date : trip?.start_date;
    const tried = booking.payment_method === 'seat_lock' ? 'seat-lock deposit' : 'payment';
    const text = [
      '🛒 <b>CHECKOUT NOT COMPLETED</b>',
      `Started a <b>${inr(payableNowOf(booking, trip) || m.full)}</b> ${tried} on Razorpay but didn't pay.`,
      `<i>${esc(reason)}</i>`,
      DIVIDER,
      '',
      `🏔 <b>${esc(trip?.title || 'Trip')}</b>`,
      dep ? `📅 ${esc(fmtDate(dep))}${countdown(dep) ? ` · <i>${esc(countdown(dep))}</i>` : ''}` : null,
      `👥 ${m.pax} traveller${m.pax === 1 ? '' : 's'}${booking.coupon_code ? ` · 🏷 ${esc(booking.coupon_code)}` : ''}`,
      '',
      `👤 <b>${esc(c.name)}</b>`,
      c.phone ? `📞 <code>${esc(c.phone)}</code>` : null,
      c.email ? `✉️ <code>${esc(c.email)}</code>` : null,
      '',
      '💡 <i>Message them while they\'re still interested.</i>',
      `🆔 <code>${esc(String(booking.id).slice(0, 8).toUpperCase())}</code> · ${esc(fmtStamp(booking.created_at))}`,
    ].filter((l) => l !== null).join('\n');

    const rows = linkButtons(booking, profile);
    return { text, replyMarkup: rows.length ? { inline_keyboard: rows } : undefined };
}

// ─────────────────────────── previews ───────────────────────────

export type AlertKind = 'approval' | 'new_booking' | InfoKind | 'abandoned' | 'approved' | 'rejected_payment';

/**
 * Build any alert for a booking WITHOUT sending it or checking settings, for
 * previews. Approve/Reject buttons are swapped for harmless ones.
 */
export async function previewAlert(kind: AlertKind, bookingId: string) {
  const loaded = await loadBooking(bookingId);
  if (!loaded) return null;
  const { booking, trip, profile } = loaded;
  let out: { text: string; replyMarkup?: any };
  if (kind === 'approval' || kind === 'new_booking') {
    const pending = kind === 'approval'
      ? ((booking.payment_transactions || [])[0] || { id: 'preview', amount: 0, payment_mode: 'manual', created_at: new Date().toISOString() })
      : null;
    out = approvalMessage(booking, trip, profile, pending);
  } else if (kind === 'abandoned') {
    out = abandonedMessage(booking, trip, profile, 'Payment not completed (window closed or timed out).');
  } else if (kind === 'approved' || kind === 'rejected_payment') {
    const header = kind === 'approved'
      ? `✅ <b>APPROVED</b> by Admin (website) · ${esc(fmtStamp(new Date()))}`
      : `❌ <b>REJECTED</b> by Admin (website) · ${esc(fmtStamp(new Date()))}`;
    out = (await buildBookingMessage(bookingId, header))!;
  } else {
    out = infoMessage(booking, trip, profile, kind);
  }
  const kb = out.replyMarkup?.inline_keyboard?.map((row: any[]) =>
    row.map((b: any) => (b.callback_data ? { text: b.text, callback_data: 'menu:help' } : b)));
  return { text: out.text, replyMarkup: kb ? { inline_keyboard: kb } : undefined };
}


