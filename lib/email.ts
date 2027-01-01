import { randomUUID } from 'node:crypto';
import nodemailer from 'nodemailer';
import { styleRichText } from './email-templates';
import { pickDesign } from './emails/choices';
import * as mail from './emails/content';
import { plainMail, renderMail } from './emails/render';
import type { DesignId, MailKind } from './emails/types';
import { logError } from './error-log';

const smtpPort = parseInt(process.env.SMTP_PORT || '465');
export const transporter = nodemailer.createTransport({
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

type Attachment = { filename: string; content: string; encoding: 'base64'; contentType: string };
interface SendOptions { from?: string; fromName?: string; replyTo?: string; attachments?: Attachment[]; design?: DesignId; text?: string }

/** Draws the mail in the design chosen in Settings → Emails and sends it. */
async function sendMail(kind: MailKind, to: string, { subject, content }: mail.Mail, options: SendOptions = {}) {
  const from = options.from || EMAIL_ALIASES.noreply;
  const { html, pictures } = attachPictures(renderMail(kind, options.design || await pickDesign(kind), content));
  return send({
    from: `"${options.fromName || FROM_NAME}" <${from}>`,
    // The no-reply address is not for answers, so replies to it go to support.
    replyTo: options.replyTo || (from === EMAIL_ALIASES.noreply ? EMAIL_ALIASES.support : undefined),
    to, subject, html,
    text: options.text || plainMail(content),
    attachments: [...pictures, ...(options.attachments || [])],
  });
}

/** A sample of one automatic mail, so an admin can see it in a real inbox. */
export function sendSampleEmail(to: string, kind: MailKind, design: DesignId, sample: mail.Mail) {
  return sendMail(kind, to, { ...sample, subject: `Test: ${sample.subject}` }, { design });
}

// ─────────────────────────── Login and account ───────────────────────────

export const sendLoginOTPEmail = (email: string, otp: string) => sendMail('login_code', email, mail.loginCodeMail(otp));

export const sendSignupOTPEmail = (email: string, otp: string, firstName?: string) => sendMail('signup_code', email, mail.signupCodeMail(otp, firstName));

/** The code for changing the email address or the password of an account. */
export const sendSecurityCodeEmail = (email: string, otp: string, changing: 'email' | 'password') =>
  sendMail('security_code', email, mail.securityCodeMail(otp, changing));

export const sendPasswordResetEmail = (email: string, resetLink: string) => sendMail('password_reset', email, mail.passwordResetMail(resetLink));

/** Sent once, when a new account is ready (email sign-up or Google sign-up). */
export const sendWelcomeEmail = (email: string, details: mail.WelcomeDetails) => sendMail('welcome', email, mail.welcomeMail(email, details));

// ─────────────────────────── Bookings ───────────────────────────

const bookings = { from: EMAIL_ALIASES.bookings };
type Details<F extends (name: string, details: any) => mail.Mail> = Parameters<F>[1];

export const sendBookingReceivedEmail = (email: string, name: string, b: Details<typeof mail.bookingReceivedMail>) =>
  sendMail('booking_received', email, mail.bookingReceivedMail(name, b), bookings);

export const sendBookingConfirmedEmail = (email: string, name: string, b: Details<typeof mail.bookingConfirmedMail>) =>
  sendMail('booking_confirmed', email, mail.bookingConfirmedMail(name, b), bookings);

export const sendSeatLockConfirmedEmail = (email: string, name: string, b: Details<typeof mail.seatLockedMail>) =>
  sendMail('seat_locked', email, mail.seatLockedMail(name, b), bookings);

export const sendBookingRejectedEmail = (email: string, name: string, b: Details<typeof mail.bookingRejectedMail>) =>
  sendMail('booking_rejected', email, mail.bookingRejectedMail(name, b), bookings);

export const sendBookingCancelledEmail = (email: string, name: string, b: Details<typeof mail.bookingCancelledMail>) =>
  sendMail('booking_cancelled', email, mail.bookingCancelledMail(name, b), bookings);

export const sendPaymentReminderEmail = (email: string, name: string, b: Details<typeof mail.paymentReminderMail>) =>
  sendMail('payment_reminder', email, mail.paymentReminderMail(name, b), bookings);

export const sendTripReminderEmail = (email: string, name: string, b: Details<typeof mail.tripReminderMail>) =>
  sendMail('trip_reminder', email, mail.tripReminderMail(name, b), bookings);

/** The ticket of someone who booked with a B2B seller. No price in the mail: that is between them and the seller. */
export const sendB2BTicketEmail = (email: string, b: mail.B2BTicket) =>
  sendMail('b2b_ticket', email, mail.b2bTicketMail(b), {
    ...bookings,
    attachments: [{ filename: b.ticket.filename, content: b.ticket.base64, encoding: 'base64', contentType: 'application/pdf' }],
  });

/** Sent once, when a seller has made their account. */
export const sendSellerWelcomeEmail = (email: string, b: mail.SellerWelcome) => sendMail('seller_welcome', email, mail.sellerWelcomeMail(b));

/** Tells a B2B seller that we confirmed or cancelled their booking. */
export const sendSellerBookingEmail = (email: string, b: mail.SellerBooking) =>
  sendMail(b.confirmed ? 'seller_confirmed' : 'seller_cancelled', email, mail.sellerBookingMail(b), bookings);

// ─────────────────────────── Offers and messages ───────────────────────────

export const sendCouponEmail = (email: string, name: string, c: Details<typeof mail.couponMail>) =>
  sendMail('coupon', email, mail.couponMail(name, c), { from: EMAIL_ALIASES.offers });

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

  const subject = sanitizeHeaderValue(options.subject).slice(0, 160);
  const text = String(options.text || '').slice(0, 12000);
  const html = options.html?.trim() || text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`).join('');

  return sendMail('message', options.to, mail.writtenMail(subject, text, styleRichText(html)), {
    from: options.fromEmail,
    fromName: sanitizeHeaderValue(options.fromName || FROM_NAME).slice(0, 80),
    replyTo: options.replyTo || (options.fromEmail === EMAIL_ALIASES.noreply ? EMAIL_ALIASES.support : options.fromEmail),
    attachments: options.attachments,
    text,
  });
}

// ─────────────────────────── Internal helpers ───────────────────────────

function sanitizeHeaderValue(value: string) {
  return String(value || '').replace(/[\r\n]/g, ' ').trim();
}

function escapeHtml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}

/** Pictures inside the page become attached pictures: Gmail does not show "data:" ones. */
export function attachPictures(html: string) {
  const ids = new Map<string, string>();
  const pictures: (Attachment & { cid: string; contentDisposition: 'inline' })[] = [];
  const out = html.replace(/(<img\b[^>]*?\bsrc\s*=\s*)(["'])data:(image\/[\w.+-]+);base64,([^"']+)\2/gi, (_, head, quote, contentType, content) => {
    let cid = ids.get(content);
    if (!cid) {
      cid = `${randomUUID()}@ghumakkars.in`;
      ids.set(content, cid);
      pictures.push({ cid, content, encoding: 'base64', contentType, contentDisposition: 'inline', filename: `picture-${pictures.length + 1}.${contentType.split('/')[1].replace(/\W.*$/, '')}` });
    }
    return `${head}${quote}cid:${cid}${quote}`;
  });
  return { html: out, pictures };
}

async function send(mailOptions: { from: string; to: string; subject: string; html: string; text: string; replyTo?: string; attachments?: Attachment[] }) {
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
    throw new Error('Failed to send email. Please try again in a few minutes.', { cause: error });
  }
}

export function smtpErrorHint(error: any): string {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) return 'SMTP_USER / SMTP_PASS env vars are missing on this server';
  if (error?.code === 'EAUTH' || error?.responseCode === 535) return 'SMTP login rejected: check SMTP_USER / SMTP_PASS';
  if (error?.code === 'EENVELOPE' || [550, 553, 554].includes(error?.responseCode)) {
    const reply = error?.response || error?.message || 'no reason given';
    // Some servers only complain about the sender once the recipient is given, so read the reply first.
    if (error?.command === 'MAIL FROM' || /sender.*(rejected|denied|not allowed)|not owned by/i.test(reply)) {
      return `The "from" address was refused, the mail server said "${reply}". Add it as an alias of SMTP_USER in Hostinger`;
    }
    if (error?.command === 'RCPT TO') return `The recipient's address was refused, the mail server said "${reply}". Check it for typing mistakes`;
    return `The mail server refused the mail and said "${reply}"`;
  }
  if (['ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'EDNS'].includes(error?.code)) return 'Could not reach SMTP server: check SMTP_HOST / SMTP_PORT';
  return 'Unknown SMTP error';
}
