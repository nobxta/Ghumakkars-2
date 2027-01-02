import { BRAND } from '@/lib/email-templates';
import { getSiteUrl } from '@/lib/site-url';
import type { DayPart, MailContent } from './types';

/** The words of every automatic mail. Looks are in ./themes. */
export interface Mail {
  subject: string;
  content: MailContent;
}

const SITE_URL = getSiteUrl();

const fmtDate = (d?: string | null) => {
  const date = d ? new Date(d) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
};
const fmtINR = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const shortId = (id: string) => id.slice(0, 8).toUpperCase();
const hey = (name?: string | null) => (name?.trim() ? `Hey ${name.trim()},` : 'Hey there,');
const bookingUrl = (id: string) => `${SITE_URL}/bookings/${id}`;

/** A date in pieces, for calendar pages. */
const dayParts = (d?: string | null): DayPart | undefined => {
  if (!fmtDate(d)) return undefined;
  const [day, month, year] = fmtDate(d).split(' ');
  return { day, month, year, weekday: new Date(d!).toLocaleDateString('en-IN', { weekday: 'long' }) };
};
/** Whole days from today in India. Nothing for a trip that already started. */
const daysUntil = (d?: string | null) => {
  if (!fmtDate(d)) return undefined;
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const days = Math.round((Date.parse(new Date(d!).toISOString().slice(0, 10)) - Date.parse(today)) / 86_400_000);
  return days >= 0 ? days : undefined;
};

interface TripDates { startDate?: string | null; endDate?: string | null }
const fmtShort = (d?: string | null) => (fmtDate(d) ? new Date(d!).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
/** "21 to 26 January 2027": the month and year are said once when both days share them. */
const travel = ({ startDate, endDate }: TripDates) => {
  const from = fmtDate(startDate), to = fmtDate(endDate);
  if (!from || !to || from === to) return { from: from || undefined, dates: from || undefined, first: dayParts(startDate) };
  const [day, month, year] = from.split(' '), [, month2, year2] = to.split(' ');
  const first = year !== year2 ? from : month !== month2 ? `${day} ${month}` : day;
  return { from: fmtShort(startDate), to: fmtShort(endDate), dates: `${first} to ${to}`, first: dayParts(startDate), last: dayParts(endDate) };
};
const groupLink = (url?: string | null) => (url ? { text: 'Meet your fellow travellers and get trip updates in the **WhatsApp group**.', label: 'Join the group', url } : undefined);

/* ---------- Login and account ---------- */

export function loginCodeMail(otp: string): Mail {
  return {
    subject: `${otp} is your Ghumakkars code`,
    content: {
      title: 'Your sign-in code',
      preheader: `Your code is ${otp}. Don't share it with anyone.`,
      intro: "Enter this code to log in. Don't share it with anyone, not even our team.",
      code: { label: 'Code', value: otp, note: 'Valid for 10 minutes' },
      outro: "Didn't try to log in? Just ignore this email, your account is safe.",
    },
  };
}

export function signupCodeMail(otp: string, firstName?: string): Mail {
  return {
    subject: `${otp} is your verification code`,
    content: {
      title: 'Verify your email',
      preheader: `Your verification code is ${otp}.`,
      greeting: hey(firstName),
      intro: 'Almost done. Enter this code on the sign-up page to finish creating your account.',
      code: { label: 'Code', value: otp, note: 'Valid for 10 minutes' },
      outro: "Didn't sign up? You can ignore this email.",
    },
  };
}

export function securityCodeMail(otp: string, changing: 'email' | 'password'): Mail {
  return {
    subject: `${otp} is your code to change your ${changing}`,
    content: {
      title: changing === 'email' ? 'Confirm your new email' : 'Confirm your new password',
      preheader: `Your code is ${otp}. Don't share it with anyone.`,
      intro: `Enter this code on your profile page to change your ${changing}. Don't share it with anyone, not even our team.`,
      code: { label: 'Code', value: otp, note: 'Valid for 10 minutes' },
      outro: changing === 'email'
        ? "Didn't ask for this? Just ignore this email and nothing changes."
        : "Didn't ask for this? Your password stays the same, but someone may be using your account. Please message us.",
    },
  };
}

export function passwordResetMail(resetLink: string): Mail {
  return {
    subject: 'Reset your Ghumakkars password',
    content: {
      title: 'Reset your password',
      preheader: 'Tap the button to set a new password.',
      intro: 'We got a request to reset your password. Tap the button to set a new one. It works for 1 hour.',
      cta: { label: 'Set new password', url: resetLink },
      outro: "Didn't ask for this? Just ignore this email and your password stays the same.",
    },
  };
}

export type WelcomeDetails = { firstName?: string | null; referralCode?: string | null; rewardAmount?: number; friendRewardAmount?: number };

export function welcomeMail(email: string, details: WelcomeDetails): Mail {
  const name = String(details.firstName || '').trim().split(/\s+/)[0];
  const code = String(details.referralCode || '').trim();
  const reward = Number(details.rewardAmount) || 0;
  const friendReward = Number(details.friendRewardAmount) || 0;
  const invite = !code ? 'Invite friends and travel together. Group trips are better with your people.'
    : reward > 0 ? `Invite friends with your code **${code}**. You get **${fmtINR(reward)}**${friendReward > 0 ? ` and they get **${fmtINR(friendReward)}**` : ''} in your wallets after their first booking.`
      : `Invite friends with your referral code **${code}**.`;
  return {
    subject: name ? `Welcome to Ghumakkars, ${name}!` : 'Welcome to Ghumakkars!',
    content: {
      title: name ? `Welcome aboard, ${name}!` : 'Welcome aboard!',
      preheader: 'Your account is ready. Your next trip is a few taps away.',
      intro: 'Your account is ready. We run budget-friendly group trips across India, so you can see new places with a great crew and without the planning stress.',
      rows: [{ label: 'Signed in as', value: email }, ...(code ? [{ label: 'Your referral code', value: code, strong: true }] : [])],
      box: {
        label: 'What you can do now',
        lines: ['Browse the upcoming trips and pick dates that suit you.', 'Book your seat and follow every payment in My Trips.', invite],
      },
      cta: { label: 'Explore trips', url: `${SITE_URL}/trips` },
      outro: `Questions? Message us on WhatsApp at ${BRAND.whatsapp}. Happy travels!`,
    },
  };
}

/* ---------- Bookings ---------- */

interface BookingBase { bookingId: string; tripTitle: string; destination: string; photo?: string | null }
const trip = (b: BookingBase & TripDates & { pickupPoint?: string | null }) =>
  ({ title: b.tripTitle, place: b.destination || undefined, photo: b.photo, pickup: b.pickupPoint || undefined, ...travel(b) });
const idRow = (id: string) => ({ label: 'Booking ID', value: shortId(id) });

export function bookingReceivedMail(name: string, b: BookingBase & TripDates): Mail {
  return {
    subject: `Got your booking for ${b.tripTitle}`,
    content: {
      status: 'Under review', title: 'Got your booking',
      preheader: "We're checking your payment. You'll hear from us shortly.",
      greeting: hey(name),
      intro: `Thanks for booking **${b.tripTitle}**. We're checking your payment now. You'll get a confirmation email once it's done, usually within a few hours.`,
      trip: trip(b), rows: [idRow(b.bookingId)],
      cta: { label: 'See your booking', url: bookingUrl(b.bookingId) },
      outro: "Save this booking ID. You'll need it if you contact us about this trip.",
    },
  };
}

export function bookingConfirmedMail(name: string, b: BookingBase & TripDates & { totalAmount: number; whatsappGroupLink?: string | null; pickupPoint?: string | null }): Mail {
  return {
    subject: `Booking confirmed for ${b.tripTitle}`,
    content: {
      status: 'Confirmed', title: "You're in!",
      preheader: 'Your seat is confirmed. See you on the trip.',
      greeting: hey(name),
      intro: `Your seat for **${b.tripTitle}** is confirmed. Save this email, you'll need it for reference.`,
      trip: trip(b),
      rows: [idRow(b.bookingId), { label: 'Amount paid', value: fmtINR(b.totalAmount), strong: true }],
      cta: { label: 'See your booking', url: bookingUrl(b.bookingId) },
      link: groupLink(b.whatsappGroupLink),
      outro: "About a week before the trip, we'll send you the full plan: pickup point, what to pack, and your trip leader's number. Reach out anytime till then if you need anything.",
    },
  };
}

export function seatLockedMail(name: string, b: BookingBase & TripDates & { seatLockAmount: number; remainingAmount: number; dueDate: string; whatsappGroupLink?: string | null }): Mail {
  const due = fmtDate(b.dueDate), rest = fmtINR(b.remainingAmount);
  return {
    subject: `Seat held. Pay ${rest}${due ? ` by ${due}` : ''}`,
    content: {
      status: 'Balance to pay', title: 'Seat locked for you',
      preheader: `Pay ${rest}${due ? ` by ${due}` : ''} to keep your seat.`,
      greeting: hey(name),
      intro: `We've held your seat for **${b.tripTitle}**. Pay the remaining amount by the due date to confirm your booking.`,
      trip: trip(b),
      rows: [idRow(b.bookingId), { label: 'Paid so far', value: fmtINR(b.seatLockAmount) }],
      due: dayParts(b.dueDate), paid: { done: Number(b.seatLockAmount) || 0, total: (Number(b.seatLockAmount) || 0) + (Number(b.remainingAmount) || 0) },
      amount: { label: 'Pay this to confirm', value: rest, note: `${due ? `by **${due}**. ` : ''}If we don't get it by then, your seat is released and the lock amount can't be refunded.` },
      cta: { label: 'Pay now', url: bookingUrl(b.bookingId) },
      link: groupLink(b.whatsappGroupLink),
      outro: 'Already paid? Ignore this. Need more time or want to switch dates? Reply to this email or message us on WhatsApp.',
    },
  };
}

export function paymentReminderMail(name: string, b: BookingBase & TripDates & { remainingAmount: number; dueDate: string; tripOver?: boolean }): Mail {
  const due = fmtDate(b.dueDate), rest = fmtINR(b.remainingAmount);
  return {
    subject: `Pending: ${rest} for your trip`,
    content: {
      status: 'Payment pending', title: 'A quick reminder about your payment',
      preheader: `${rest} pending.${due ? ` Pay by ${due}.` : ''}`,
      greeting: hey(name),
      intro: b.tripOver
        ? `Thank you for travelling with us on **${b.tripTitle}**. A part of your payment is still pending, please clear it when you can.`
        : `Your balance for **${b.tripTitle}** is still pending. Pay before the due date to keep your seat.`,
      trip: trip(b), rows: [idRow(b.bookingId)],
      due: dayParts(b.dueDate),
      amount: { label: 'Still to pay', value: rest, note: due ? `by **${due}**` : undefined },
      cta: { label: 'Pay now', url: bookingUrl(b.bookingId) },
      outro: 'Already paid? Give it a few minutes to show up, then you can ignore this.',
    },
  };
}

export function tripReminderMail(name: string | null | undefined, b: BookingBase & TripDates & { pickupPoint?: string | null; whatsappGroupLink?: string | null }): Mail {
  const start = fmtDate(b.startDate);
  return {
    subject: `Reminder: ${b.tripTitle}${start ? `, ${start}` : ''}`,
    content: {
      status: 'Upcoming trip', daysLeft: daysUntil(b.startDate), title: 'Your trip is coming up',
      preheader: `${b.tripTitle}${start ? ` starts on ${start}` : ''}.`,
      greeting: hey(name),
      intro: `This is a reminder about your trip **${b.tripTitle}**. Please check your dates and get your bags ready.`,
      trip: trip(b), rows: [idRow(b.bookingId)],
      cta: { label: 'See your booking', url: bookingUrl(b.bookingId) },
      link: groupLink(b.whatsappGroupLink),
      outro: 'Carry your ticket and a photo ID. If you have any questions, just reply to this email.',
    },
  };
}

export function bookingRejectedMail(name: string, b: BookingBase & { reason: string }): Mail {
  return {
    subject: `About your ${b.tripTitle} booking`,
    content: {
      status: 'Not confirmed', title: "We couldn't confirm your booking",
      preheader: "Sorry, we couldn't confirm your booking.",
      greeting: hey(name),
      intro: `Sorry about this. We weren't able to confirm your booking for **${b.tripTitle}**.`,
      trip: trip(b), rows: [idRow(b.bookingId)],
      box: { label: 'What happened', lines: [b.reason] },
      cta: { label: 'See other trips', url: `${SITE_URL}/trips` },
      outro: "Any amount you paid will come back to your original payment method in 5 to 7 working days. Think this is a mistake? Just reply to this email and we'll look into it.",
    },
  };
}

export function bookingCancelledMail(name: string, b: BookingBase & { reason?: string; refundNote?: string }): Mail {
  return {
    subject: `Cancelled: your ${b.tripTitle} booking`,
    content: {
      status: 'Cancelled', title: 'Your booking is cancelled',
      preheader: `Your booking for ${b.tripTitle} has been cancelled.`,
      greeting: hey(name),
      intro: `Your booking for **${b.tripTitle}** has been cancelled.`,
      trip: trip(b), rows: [idRow(b.bookingId)],
      box: b.reason ? { label: 'Reason', lines: [b.reason] } : undefined,
      cta: { label: 'See other trips', url: `${SITE_URL}/trips` },
      outro: b.refundNote || 'If you had paid anything, our team will sort out the refund as per the cancellation policy. Questions? Just reply to this email or message us on WhatsApp.',
    },
  };
}

/* ---------- Offers and messages ---------- */

export function couponMail(name: string, c: { couponCode: string; discountAmount: number; expiryDate: string | null; description: string }): Mail {
  const off = fmtINR(c.discountAmount), until = fmtDate(c.expiryDate);
  return {
    subject: `${off} off with code ${c.couponCode}`,
    content: {
      status: 'Coupon', title: `Here's ${off} off`, big: off,
      preheader: `Use ${c.couponCode} to save ${off} on your next trip.`,
      greeting: name ? `Hey ${name},` : undefined,
      intro: c.description || `Use this code on your next booking and save ${off}.`,
      code: { label: 'Your code', value: c.couponCode, note: until ? `Use before ${until}` : 'No expiry' },
      box: { label: 'How to use it', lines: ['1. Pick any trip you like', '2. Enter the code when you book', `3. Save **${off}** right away`] },
      cta: { label: 'See all trips', url: `${SITE_URL}/trips` },
      outro: "One-time use. Can't be combined with other offers.",
    },
  };
}

/** Written by an admin. bodyHtml must already be cleaned and styled. */
export function writtenMail(subject: string, text: string, bodyHtml: string): Mail {
  return { subject, content: { title: subject || 'A message from Ghumakkars', preheader: text.slice(0, 120), bodyHtml } };
}

/* ---------- B2B sellers ---------- */

/** The ticket of someone who booked with a B2B seller. No price in the mail: that is between them and the seller. */
export interface B2BTicket {
  name: string; bookingId: string; trip: string; destination: string; dates: string; pickup?: string | null;
  groupLink?: string | null; seller: string; photo?: string | null; ticket: { filename: string; base64: string };
}
export function b2bTicketMail(b: Omit<B2BTicket, 'ticket'>): Mail {
  return {
    subject: `Your ticket for ${b.trip}`,
    content: {
      status: 'Confirmed', title: "You're in!",
      preheader: 'Your seat is confirmed. Your ticket is attached.',
      greeting: hey(b.name),
      intro: `Your seat for **${b.trip}** is confirmed. You booked with ${b.seller}, and Ghumakkars runs this trip. Your ticket is attached to this email.`,
      trip: { title: b.trip, place: b.destination || undefined, dates: b.dates || undefined, pickup: b.pickup || undefined, photo: b.photo },
      rows: [idRow(b.bookingId)],
      cta: { label: 'Check your ticket', url: `${SITE_URL}/verify/${b.bookingId}` },
      link: groupLink(b.groupLink),
      outro: `For payments, changes or a refund, please contact ${b.seller}. Carry your ticket and a photo ID on the trip.`,
      why: `You got this email because ${b.seller} booked this trip for you.`,
    },
  };
}

/** Sent once, when a seller has made their account. */
export interface SellerWelcome { firstName: string; company: string; email: string; paying: string }
export function sellerWelcomeMail(b: SellerWelcome): Mail {
  return {
    subject: 'Your Ghumakkars seller account is ready',
    content: {
      title: 'Your seller account is ready',
      preheader: 'Log in to see your prices, dates and seats.',
      greeting: hey(b.firstName),
      intro: `**${b.company}** can now sell Ghumakkars trips at its own price. Log in with this email and the password you chose.`,
      rows: [{ label: 'Company', value: b.company }, { label: 'Log in with', value: b.email }],
      box: { label: 'Start here', lines: ['Open a trip to see what you pay us for each traveller.', 'Add your logo in Settings. It goes on every ticket.', b.paying] },
      cta: { label: 'Open your account', url: `${SITE_URL}/b2b/login` },
      link: { text: 'When you pay us, and what happens when someone cancels:', label: 'Seller rules', url: `${SITE_URL}/b2b/rules` },
      outro: 'Questions? Reply to this email or message us on WhatsApp.',
      why: 'You got this email because you created a Ghumakkars seller account.',
    },
  };
}

/** Tells a B2B seller that we confirmed or cancelled their booking. */
export interface SellerBooking {
  firstName: string; bookingId: string; reference?: string | null; trip: string; dates: string; traveller: string;
  confirmed: boolean; ticketSent: boolean; reason?: string; photo?: string | null;
}
export function sellerBookingMail(b: SellerBooking): Mail {
  const what = b.confirmed ? 'confirmed' : 'cancelled';
  return {
    subject: `Booking ${what}: ${b.traveller}, ${b.trip}`,
    content: {
      status: b.confirmed ? 'Confirmed' : 'Cancelled', title: `Booking ${what}`,
      preheader: [b.traveller, b.trip, b.dates].filter(Boolean).join(', '),
      greeting: hey(b.firstName),
      intro: `Your booking for **${b.traveller}** on **${b.trip}** is ${what}.`,
      trip: { title: b.trip, dates: b.dates || undefined, photo: b.photo },
      rows: [{ label: 'Lead traveller', value: b.traveller }, idRow(b.bookingId), ...(b.reference ? [{ label: 'Your booking number', value: b.reference }] : [])],
      box: b.reason && !b.confirmed ? { label: 'Reason', lines: [b.reason] } : undefined,
      cta: { label: 'Open the booking', url: `${SITE_URL}/b2b/bookings/${b.bookingId}` },
      outro: b.confirmed
        ? (b.ticketSent ? 'We are sending the ticket to your customer.' : 'You chose to send tickets yourself, so we did not message your customer.')
        : 'We did not message your customer. Please tell them.',
      why: 'You got this email because you sell Ghumakkars trips.',
    },
  };
}
