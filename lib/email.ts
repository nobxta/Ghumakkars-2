import nodemailer from 'nodemailer';
import { renderEmail, renderPlainText, BRAND } from './email-templates';
import { getSiteUrl } from './site-url';
import { logError } from './error-log';

const smtpPort = parseInt(process.env.SMTP_PORT || '465');
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.hostinger.com',
  port: smtpPort,
  secure: smtpPort === 465,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

const FROM_NAME = process.env.FROM_NAME || 'Ghumakkars';

// Email aliases — all hosted on Hostinger under ghumakkars.in
const EMAIL_ALIASES = {
  admin: 'admin@ghumakkars.in',
  noreply: 'no-reply@ghumakkars.in',
  bookings: 'bookings@ghumakkars.in',
  offers: 'offers@ghumakkars.in',
  support: 'support@ghumakkars.in',
  hello: 'hello@ghumakkars.in',
};
const FROM_EMAIL = process.env.FROM_EMAIL || EMAIL_ALIASES.noreply;

export const ADMIN_EMAIL_SENDERS = [
  { email: EMAIL_ALIASES.admin, label: 'Administration' },
  { email: EMAIL_ALIASES.hello, label: 'General communication' },
  { email: EMAIL_ALIASES.support, label: 'Customer support' },
  { email: EMAIL_ALIASES.bookings, label: 'Booking updates' },
  { email: EMAIL_ALIASES.offers, label: 'Offers and discounts' },
  { email: EMAIL_ALIASES.noreply, label: 'Automated notifications' },
] as const;

export const ADMIN_SENDER_NAMES = [
  'Ghumakkars',
  'Ghumakkars Support',
  'Ghumakkars Bookings',
  'Ghumakkars Team',
  'Vivek from Ghumakkars',
] as const;

export function isAllowedAdminSender(email: string) {
  return ADMIN_EMAIL_SENDERS.some((sender) => sender.email === email);
}

const SITE_URL = getSiteUrl();

const fmtDate = (d?: string) => {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
};

const fmtINR = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

const shortId = (id: string) => id.slice(0, 8).toUpperCase();

// ─────────────────────────── Authentication / OTP ───────────────────────────

export async function sendLoginOTPEmail(email: string, otp: string) {
  const opts = {
    theme: 'brand' as const,
    preheader: `Your code is ${otp}. Don't share it with anyone.`,
    title: 'Your sign-in code',
    intro: 'Enter this code to log in. Don\'t share it with anyone, not even our team.',
    code: { label: 'Code', value: otp, sub: 'Valid for 10 minutes' },
    outro: "Didn't try to log in? Just ignore this email, your account is safe.",
  };
  return send({
    from: `"${FROM_NAME}" <${EMAIL_ALIASES.noreply}>`,
    to: email,
    subject: `${otp} is your Ghumakkars code`,
    html: renderEmail(opts),
    text: renderPlainText(opts),
  });
}

export async function sendSignupOTPEmail(email: string, otp: string, firstName?: string) {
  const opts = {
    theme: 'brand' as const,
    preheader: `Your verification code is ${otp}.`,
    title: 'Verify your email',
    greeting: firstName ? `Hey ${firstName},` : 'Hey there,',
    intro: 'Almost done. Enter this code on the signup page to finish creating your account.',
    code: { label: 'Code', value: otp, sub: 'Valid for 10 minutes' },
    outro: "Didn't sign up? You can ignore this email.",
  };
  return send({
    from: `"${FROM_NAME}" <${EMAIL_ALIASES.noreply}>`,
    to: email,
    subject: `${otp} is your verification code`,
    html: renderEmail(opts),
    text: renderPlainText(opts),
  });
}

type WelcomeDetails = { firstName?: string | null; referralCode?: string | null; rewardAmount?: number; friendRewardAmount?: number };

/** Subject + content of the welcome email (also used to preview it). */
export function welcomeEmailContent(email: string, details: WelcomeDetails) {
  const name = String(details.firstName || '').trim().split(/\s+/)[0];
  const code = String(details.referralCode || '').trim();
  const reward = Number(details.rewardAmount) || 0;
  const friendReward = Number(details.friendRewardAmount) || 0;

  const referralLine = code
    ? reward > 0
      ? `Invite friends with your code <strong>${code}</strong>. You get <strong>${fmtINR(reward)}</strong>${friendReward > 0 ? ` and they get <strong>${fmtINR(friendReward)}</strong>` : ''} in your wallets after their first booking.`
      : `Invite friends with your referral code <strong>${code}</strong>.`
    : 'Invite friends and travel together. Group trips are better with your people.';

  const opts = {
    theme: 'brand' as const,
    preheader: 'Your account is ready. Your next trip is a few taps away.',
    title: name ? `Welcome aboard, ${name}!` : 'Welcome aboard!',
    statusPill: 'Account ready',
    greeting: name ? `Hey ${name},` : 'Hey there,',
    intro:
      "Your Ghumakkars account is all set. We run budget-friendly group trips across India, so you can explore new places with a great crew without the planning stress.",
    highlight: {
      label: 'What you can do now',
      lines: [
        '🗺️ Browse upcoming trips and pick the dates that suit you',
        '🎒 Book your seat and track every payment in My Trips',
        `🎁 ${referralLine}`,
      ],
    },
    details: [
      { label: 'Signed in as', value: email },
      ...(code ? [{ label: 'Your referral code', value: code, highlight: true }] : []),
    ],
    cta: { label: 'Explore trips', url: `${SITE_URL}/trips` },
    outro: `Questions? Just reply to this email or message us on WhatsApp at ${BRAND.whatsapp}. Happy travels! — Team Ghumakkars`,
  };
  return { subject: name ? `Welcome to Ghumakkars, ${name}!` : 'Welcome to Ghumakkars!', html: renderEmail(opts), text: renderPlainText(opts) };
}

/** Sent once, when a new account is ready (email sign-up or Google sign-up). */
export async function sendWelcomeEmail(email: string, details: WelcomeDetails) {
  const { subject, html, text } = welcomeEmailContent(email, details);
  return send({
    from: `"${FROM_NAME}" <${EMAIL_ALIASES.noreply}>`,
    replyTo: EMAIL_ALIASES.support,
    to: email,
    subject,
    html,
    text,
  });
}

export async function sendOTPEmail(email: string, otp: string) {
  return sendLoginOTPEmail(email, otp);
}

export async function sendPasswordResetEmail(email: string, resetLink: string) {
  const opts = {
    theme: 'brand' as const,
    preheader: 'Tap the link to set a new password.',
    title: 'Reset your password',
    intro: 'Got a request to reset your password. Tap the button below to set a new one. Link works for 1 hour.',
    cta: { label: 'Set new password', url: resetLink },
    outro: "Didn't ask for this? Just ignore the email and your password stays the same.",
  };
  return send({
    from: `"${FROM_NAME}" <${EMAIL_ALIASES.noreply}>`,
    to: email,
    subject: 'Reset your Ghumakkars password',
    html: renderEmail(opts),
    text: renderPlainText(opts),
  });
}

// ─────────────────────────── Bookings ───────────────────────────

export async function sendBookingReceivedEmail(
  email: string,
  userName: string,
  bookingDetails: { bookingId: string; tripTitle: string; destination: string }
) {
  const opts = {
    theme: 'pending' as const,
    preheader: `We're checking your payment. You'll hear from us shortly.`,
    title: 'Got your booking',
    statusPill: 'Under review',
    greeting: `Hey ${userName},`,
    intro: `Thanks for booking ${bookingDetails.tripTitle}. We're verifying your payment now. You'll get a confirmation email once it's done, usually within a few hours.`,
    details: [
      { label: 'Trip', value: bookingDetails.tripTitle },
      { label: 'Going to', value: bookingDetails.destination },
      { label: 'Booking ID', value: shortId(bookingDetails.bookingId), highlight: true },
    ],
    cta: { label: 'See your booking', url: `${SITE_URL}/bookings/${bookingDetails.bookingId}` },
    outro: `Save this booking ID. You'll need it if you contact us about this trip.`,
  };
  return send({
    from: `"${FROM_NAME}" <${EMAIL_ALIASES.bookings}>`,
    to: email,
    subject: `Got your booking for ${bookingDetails.tripTitle}`,
    html: renderEmail(opts),
    text: renderPlainText(opts),
  });
}

export async function sendBookingConfirmedEmail(
  email: string,
  userName: string,
  bookingDetails: {
    bookingId: string;
    tripTitle: string;
    destination: string;
    startDate: string;
    endDate?: string;
    totalAmount: number;
    whatsappGroupLink?: string;
    pickupPoint?: string;
  }
) {
  const dateRange = bookingDetails.endDate
    ? `${fmtDate(bookingDetails.startDate)} to ${fmtDate(bookingDetails.endDate)}`
    : fmtDate(bookingDetails.startDate);

  const opts = {
    theme: 'success' as const,
    preheader: `Your seat is confirmed. See you on the trip.`,
    title: 'You\'re in!',
    statusPill: 'Confirmed',
    greeting: `Hey ${userName},`,
    intro: `Your seat for ${bookingDetails.tripTitle} is confirmed. We've added you to the list. Save this email, you'll need it for reference.`,
    details: [
      { label: 'Trip', value: bookingDetails.tripTitle },
      { label: 'Going to', value: bookingDetails.destination },
      { label: 'Dates', value: dateRange },
      ...(bookingDetails.pickupPoint ? [{ label: 'Pickup', value: bookingDetails.pickupPoint }] : []),
      { label: 'Booking ID', value: shortId(bookingDetails.bookingId) },
      { label: 'Amount paid', value: fmtINR(bookingDetails.totalAmount), highlight: true },
    ],
    highlight: bookingDetails.whatsappGroupLink
      ? {
          label: 'Join the trip WhatsApp group',
          lines: [
            'Meet your fellow travellers and get trip updates here:',
            `<a href="${bookingDetails.whatsappGroupLink}" style="color:#16a34a;font-weight:600;text-decoration:none;word-break:break-all;">${bookingDetails.whatsappGroupLink}</a>`,
          ],
        }
      : undefined,
    cta: { label: 'See your booking', url: `${SITE_URL}/bookings/${bookingDetails.bookingId}` },
    outro: `About a week before the trip, we'll send you the full plan: pickup point, what to pack, and your trip leader's number. Reach out anytime till then if you need anything.`,
  };
  return send({
    from: `"${FROM_NAME}" <${EMAIL_ALIASES.bookings}>`,
    to: email,
    subject: `Booking confirmed for ${bookingDetails.tripTitle}`,
    html: renderEmail(opts),
    text: renderPlainText(opts),
  });
}

export async function sendSeatLockConfirmedEmail(
  email: string,
  userName: string,
  bookingDetails: {
    bookingId: string;
    tripTitle: string;
    destination: string;
    startDate: string;
    endDate?: string;
    seatLockAmount: number;
    remainingAmount: number;
    dueDate: string;
    whatsappGroupLink?: string;
  }
) {
  const dateRange = bookingDetails.endDate
    ? `${fmtDate(bookingDetails.startDate)} to ${fmtDate(bookingDetails.endDate)}`
    : fmtDate(bookingDetails.startDate);

  const opts = {
    theme: 'warning' as const,
    preheader: `Pay ${fmtINR(bookingDetails.remainingAmount)} by ${fmtDate(bookingDetails.dueDate)} to keep your seat.`,
    title: 'Seat locked for you',
    statusPill: 'Pay balance',
    greeting: `Hey ${userName},`,
    intro: `We've held your seat for ${bookingDetails.tripTitle}. Pay the remaining amount by the due date to confirm your booking.`,
    details: [
      { label: 'Trip', value: bookingDetails.tripTitle },
      { label: 'Going to', value: bookingDetails.destination },
      { label: 'Dates', value: dateRange },
      { label: 'Booking ID', value: shortId(bookingDetails.bookingId) },
      { label: 'Paid so far', value: fmtINR(bookingDetails.seatLockAmount) },
    ],
    highlight: {
      label: 'Pay this to confirm',
      lines: [
        `<strong style="font-size:20px;color:#ea580c;">${fmtINR(bookingDetails.remainingAmount)}</strong> by <strong>${fmtDate(bookingDetails.dueDate)}</strong>`,
        `If we don't get the balance by then, your seat will be released. The lock amount can't be refunded after that.`,
      ],
    },
    cta: { label: 'Pay now', url: `${SITE_URL}/bookings/${bookingDetails.bookingId}` },
    outro: bookingDetails.whatsappGroupLink
      ? `Once you pay, we'll add you to the trip WhatsApp group: <a href="${bookingDetails.whatsappGroupLink}" style="color:#ea580c;">join here</a>.`
      : `Already paid? Ignore this. Need more time or want to switch dates? Reply to this email or ping us on WhatsApp.`,
  };
  return send({
    from: `"${FROM_NAME}" <${EMAIL_ALIASES.bookings}>`,
    to: email,
    subject: `Seat held. Pay ${fmtINR(bookingDetails.remainingAmount)} by ${fmtDate(bookingDetails.dueDate)}`,
    html: renderEmail(opts),
    text: renderPlainText(opts),
  });
}

export async function sendBookingRejectedEmail(
  email: string,
  userName: string,
  bookingDetails: { bookingId: string; tripTitle: string; destination: string; reason: string }
) {
  const opts = {
    theme: 'danger' as const,
    preheader: `Sorry, we couldn't confirm your booking. Refund is on the way.`,
    title: 'Couldn\'t confirm your booking',
    statusPill: 'Not confirmed',
    greeting: `Hey ${userName},`,
    intro: `Sorry about this. We weren't able to confirm your booking for ${bookingDetails.tripTitle}.`,
    details: [
      { label: 'Trip', value: bookingDetails.tripTitle },
      { label: 'Going to', value: bookingDetails.destination },
      { label: 'Booking ID', value: shortId(bookingDetails.bookingId) },
    ],
    highlight: {
      label: 'What happened',
      lines: [bookingDetails.reason],
      tone: 'danger' as const,
    },
    cta: { label: 'See other trips', url: `${SITE_URL}/trips` },
    outro: `Any amount you paid will come back to your original payment method in 5 to 7 working days. Think this is a mistake? Just reply to this email and we'll look into it.`,
  };
  return send({
    from: `"${FROM_NAME}" <${EMAIL_ALIASES.bookings}>`,
    to: email,
    subject: `About your ${bookingDetails.tripTitle} booking`,
    html: renderEmail(opts),
    text: renderPlainText(opts),
  });
}

export async function sendBookingCancelledEmail(
  email: string,
  userName: string,
  bookingDetails: { bookingId: string; tripTitle: string; destination: string; reason?: string; refundNote?: string }
) {
  const opts = {
    theme: 'warning' as const,
    preheader: `Your booking for ${bookingDetails.tripTitle} has been cancelled.`,
    title: 'Your booking is cancelled',
    statusPill: 'Cancelled',
    greeting: `Hey ${userName},`,
    intro: `We've cancelled your booking for ${bookingDetails.tripTitle}, as requested.`,
    details: [
      { label: 'Trip', value: bookingDetails.tripTitle },
      { label: 'Going to', value: bookingDetails.destination },
      { label: 'Booking ID', value: shortId(bookingDetails.bookingId) },
    ],
    ...(bookingDetails.reason
      ? { highlight: { label: 'Reason', lines: [bookingDetails.reason], tone: 'warning' as const } }
      : {}),
    cta: { label: 'See other trips', url: `${SITE_URL}/trips` },
    outro: bookingDetails.refundNote
      || `If you had paid anything, our team will sort out the refund as per the cancellation policy. Questions? Just reply to this email or message us on WhatsApp.`,
  };
  return send({
    from: `"${FROM_NAME}" <${EMAIL_ALIASES.bookings}>`,
    to: email,
    subject: `Cancelled: your ${bookingDetails.tripTitle} booking`,
    html: renderEmail(opts),
    text: renderPlainText(opts),
  });
}

export async function sendPaymentReminderEmail(
  email: string,
  userName: string,
  bookingDetails: {
    bookingId: string;
    tripTitle: string;
    destination: string;
    startDate: string;
    remainingAmount: number;
    dueDate: string;
  }
) {
  const opts = {
    theme: 'warning' as const,
    preheader: `${fmtINR(bookingDetails.remainingAmount)} pending. Pay by ${fmtDate(bookingDetails.dueDate)}.`,
    title: 'Quick reminder about your payment',
    statusPill: 'Payment pending',
    greeting: `Hey ${userName},`,
    intro: `Just a heads up. Your balance for ${bookingDetails.tripTitle} is still pending. Pay before the due date to keep your seat.`,
    details: [
      { label: 'Trip', value: bookingDetails.tripTitle },
      { label: 'Going to', value: bookingDetails.destination },
      { label: 'Departure', value: fmtDate(bookingDetails.startDate) },
      { label: 'Booking ID', value: shortId(bookingDetails.bookingId) },
    ],
    highlight: {
      label: 'Pending',
      lines: [
        `<strong style="font-size:20px;color:#ea580c;">${fmtINR(bookingDetails.remainingAmount)}</strong> by <strong>${fmtDate(bookingDetails.dueDate)}</strong>`,
      ],
    },
    cta: { label: 'Pay now', url: `${SITE_URL}/bookings/${bookingDetails.bookingId}` },
    outro: `Already paid? Give it a few minutes to show up, then you can ignore this. Anything else, just reply to this email or message us on WhatsApp.`,
  };
  return send({
    from: `"${FROM_NAME}" <${EMAIL_ALIASES.bookings}>`,
    to: email,
    subject: `Pending: ${fmtINR(bookingDetails.remainingAmount)} for your trip`,
    html: renderEmail(opts),
    text: renderPlainText(opts),
  });
}

// ─────────────────────────── Offers / Coupons ───────────────────────────

export async function sendCouponEmail(
  email: string,
  userName: string,
  couponDetails: {
    couponCode: string;
    discountAmount: number;
    expiryDate: string | null;
    description: string;
  }
) {
  const opts = {
    theme: 'offer' as const,
    preheader: `Use ${couponDetails.couponCode} to save ${fmtINR(couponDetails.discountAmount)} on your next trip.`,
    title: `Here's ${fmtINR(couponDetails.discountAmount)} off`,
    statusPill: 'Coupon',
    greeting: userName ? `Hey ${userName},` : undefined,
    intro: couponDetails.description || `Use this code on your next booking and save ${fmtINR(couponDetails.discountAmount)}.`,
    code: {
      label: 'Your code',
      value: couponDetails.couponCode,
      sub: couponDetails.expiryDate ? `Use before ${fmtDate(couponDetails.expiryDate)}` : 'No expiry',
    },
    highlight: {
      label: 'How to use it',
      lines: [
        '1. Pick any trip you like',
        '2. Paste the code at checkout',
        `3. Save <strong>${fmtINR(couponDetails.discountAmount)}</strong> right away`,
      ],
    },
    cta: { label: 'See all trips', url: `${SITE_URL}/trips` },
    outro: `One-time use. Can't be combined with other offers.`,
  };
  return send({
    from: `"${FROM_NAME}" <${EMAIL_ALIASES.offers}>`,
    to: email,
    subject: `${fmtINR(couponDetails.discountAmount)} off with code ${couponDetails.couponCode}`,
    html: renderEmail(opts),
    text: renderPlainText(opts),
  });
}

// ─────────────────────────── Generic / catch-all ───────────────────────────

export async function sendEmail(options: { to: string; subject: string; html: string; text?: string }) {
  return send({
    from: `"${FROM_NAME}" <${EMAIL_ALIASES.support}>`,
    to: options.to,
    subject: options.subject,
    html: options.html,
    text: options.text || options.html.replace(/<[^>]*>/g, ''),
  });
}

export async function sendAdminComposedEmail(options: {
  to: string;
  fromEmail: string;
  fromName: string;
  subject: string;
  text: string;
  html?: string;
  attachments?: Array<{ filename: string; content: string; encoding: 'base64'; contentType: string }>;
  replyTo?: string;
}) {
  if (!isAllowedAdminSender(options.fromEmail)) {
    throw new Error('Sender address is not allowed');
  }

  const safeName = sanitizeHeaderValue(options.fromName || FROM_NAME).slice(0, 80);
  const safeSubject = sanitizeHeaderValue(options.subject).slice(0, 160);
  const text = String(options.text || '').slice(0, 12000);
  const html = options.html?.trim() ? richTextToHtmlEmail(options.html, text, safeSubject) : textToHtmlEmail(text, safeSubject);

  return send({
    from: `"${safeName}" <${options.fromEmail}>`,
    to: options.to,
    subject: safeSubject,
    html,
    text,
    replyTo: options.replyTo || (options.fromEmail === EMAIL_ALIASES.noreply ? EMAIL_ALIASES.support : options.fromEmail),
    attachments: options.attachments,
  });
}

// ─────────────────────────── Internal helper ───────────────────────────

function sanitizeHeaderValue(value: string) {
  return String(value || '').replace(/[\r\n]/g, ' ').trim();
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function textToHtmlEmail(text: string, subject: string) {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map((paragraph) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.65;color:#334155;">${escapeHtml(paragraph).replace(/\n/g, '<br>')}</p>`)
    .join('');

  return renderEmail({
    theme: 'brand',
    preheader: text.slice(0, 120),
    title: subject || 'A message from Ghumakkars',
    bodyHtml: paragraphs || '<p style="margin:0;font-size:15px;line-height:1.65;color:#334155;">Message body was empty.</p>',
  });
}

function richTextToHtmlEmail(html: string, text: string, subject: string) {
  const styled = html
    .replace(/<p(?:\s[^>]*)?>/gi, '<p style="margin:0 0 16px;font-size:15px;line-height:1.65;color:#334155;">')
    .replace(/<h2(?:\s[^>]*)?>/gi, '<h2 style="margin:20px 0 10px;font-size:22px;line-height:1.3;color:#111827;">')
    .replace(/<h3(?:\s[^>]*)?>/gi, '<h3 style="margin:18px 0 8px;font-size:18px;line-height:1.4;color:#111827;">')
    .replace(/<a\s/gi, '<a style="color:#7040dd;text-decoration:underline;" ')
    .replace(/<(ul|ol)(?:\s[^>]*)?>/gi, '<$1 style="margin:0 0 16px;padding-left:24px;color:#334155;">')
    .replace(/<li(?:\s[^>]*)?>/gi, '<li style="margin:5px 0;font-size:15px;line-height:1.6;">');
  return renderEmail({ theme: 'brand', preheader: text.slice(0, 120), title: subject || 'A message from Ghumakkars', bodyHtml: styled });
}

async function send(mailOptions: { from: string; to: string; subject: string; html: string; text: string; replyTo?: string; attachments?: Array<{ filename: string; content: string; encoding: 'base64'; contentType: string }> }) {
  try {
    const info = await transporter.sendMail(mailOptions);
    return { success: true, messageId: info.messageId };
  } catch (error: any) {
    console.error(`[Email] Failed to send "${mailOptions.subject}" to ${mailOptions.to}`, {
      from: mailOptions.from,
      smtpHost: process.env.SMTP_HOST || 'smtp.hostinger.com',
      smtpUser: process.env.SMTP_USER || '(not set)',
      smtpPassSet: !!process.env.SMTP_PASS,
      code: error?.code, // e.g. EAUTH, ECONNECTION, ETIMEDOUT, EENVELOPE
      command: error?.command,
      responseCode: error?.responseCode,
      response: error?.response,
      message: error?.message,
      hint: smtpErrorHint(error),
    });
    await logError({
      category: 'email',
      process: `Email: ${mailOptions.subject.replace(/\b\d{4,8}\b/g, '••••••')}`,
      error,
      code: error?.responseCode ?? error?.code,
      userEmail: mailOptions.to,
      details: {
        hint: smtpErrorHint(error),
        from: mailOptions.from,
        smtpHost: process.env.SMTP_HOST || 'smtp.hostinger.com',
        smtpUser: process.env.SMTP_USER || '(not set)',
        smtpCommand: error?.command,
        smtpResponse: error?.response,
      },
    });
    throw new Error('Failed to send email. Please try again in a few minutes.');
  }
}

function smtpErrorHint(error: any): string {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) return 'SMTP_USER / SMTP_PASS env vars are missing on this server';
  if (error?.code === 'EAUTH' || error?.responseCode === 535) return 'SMTP login rejected: check SMTP_USER / SMTP_PASS';
  if (error?.code === 'EENVELOPE' || [550, 553, 554].includes(error?.responseCode)) {
    return 'Sender or recipient rejected: the "from" address may not be allowed for SMTP_USER (add it as an alias in Hostinger)';
  }
  if (['ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'EDNS'].includes(error?.code)) return 'Could not reach SMTP server: check SMTP_HOST / SMTP_PORT';
  return 'Unknown SMTP error';
}
