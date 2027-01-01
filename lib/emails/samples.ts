import { styleRichText } from '@/lib/email-templates';
import { createAdminClient } from '@/lib/supabase/admin';
import * as mail from './content';
import type { MailKind } from './types';

/** Made-up bookings for the previews and test mails, on a real trip so the photo and the name are real. */
export interface SampleTrip { title: string; destination: string; photo: string | null }

export async function sampleTrip(): Promise<SampleTrip> {
  const { data } = await createAdminClient({ fresh: true }).from('trips')
    .select('title, destination, cover_image_url, image_url').eq('status', 'active').not('cover_image_url', 'is', null)
    .order('created_at', { ascending: false }).limit(1).maybeSingle();
  return data
    ? { title: String(data.title).trim(), destination: data.destination || '', photo: data.cover_image_url || data.image_url }
    : { title: 'Winter Spiti', destination: 'Himachal Pradesh', photo: null };
}

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

export function sampleMail(kind: MailKind, t: SampleTrip): mail.Mail {
  const booking = { bookingId: '4f7a92c1-0000-4000-8000-000000000000', tripTitle: t.title, destination: t.destination, photo: t.photo, startDate: inDays(21), endDate: inDays(26) };
  const name = 'Sample Traveller', group = 'https://chat.whatsapp.com/sample';
  const seller = { firstName: 'Seller', bookingId: booking.bookingId, reference: 'AB-1024', trip: t.title, dates: '12 Feb 2027 to 17 Feb 2027', traveller: name, ticketSent: true, photo: t.photo };
  switch (kind) {
    case 'login_code': return mail.loginCodeMail('482913');
    case 'signup_code': return mail.signupCodeMail('482913', 'Sample');
    case 'security_code': return mail.securityCodeMail('482913', 'password');
    case 'password_reset': return mail.passwordResetMail('https://www.ghumakkars.in/auth/login');
    case 'welcome': return mail.welcomeMail('traveller@example.com', { firstName: 'Sample', referralCode: 'SAMPLE50', rewardAmount: 100, friendRewardAmount: 50 });
    case 'booking_received': return mail.bookingReceivedMail(name, booking);
    case 'booking_confirmed': return mail.bookingConfirmedMail(name, { ...booking, totalAmount: 8999, whatsappGroupLink: group, pickupPoint: 'Kashmere Gate, Delhi, 9:00 PM' });
    case 'seat_locked': return mail.seatLockedMail(name, { ...booking, seatLockAmount: 1000, remainingAmount: 7999, dueDate: inDays(16), whatsappGroupLink: group });
    case 'payment_reminder': return mail.paymentReminderMail(name, { ...booking, remainingAmount: 7999, dueDate: inDays(16) });
    case 'trip_reminder': return mail.tripReminderMail('Sample', { ...booking, pickupPoint: 'Kashmere Gate, Delhi, 9:00 PM', whatsappGroupLink: group });
    case 'booking_rejected': return mail.bookingRejectedMail(name, { ...booking, reason: 'We could not find this payment in our account.' });
    case 'booking_cancelled': return mail.bookingCancelledMail(name, { ...booking, reason: 'The traveller asked us to cancel.' });
    case 'coupon': return mail.couponMail('Sample', { couponCode: 'SAMPLE500', discountAmount: 500, expiryDate: inDays(30), description: 'A small thank you for travelling with us. Use this code on your next booking.' });
    case 'message': return mail.writtenMail('About your trip', 'Thanks for your message.', styleRichText('<p>Hey Sample,</p><p>Thanks for your message. This is how a mail looks when you write to someone from their user page.</p><ul><li>Lists look like this</li><li>And <a href="https://www.ghumakkars.in/trips">links</a> like this</li></ul><p>See you soon!</p>'));
    case 'seller_welcome': return mail.sellerWelcomeMail({ firstName: 'Sample', company: 'Sample Travels', email: 'seller@example.com', paying: 'You pay us the full B2B price first. Then we confirm the booking.' });
    case 'b2b_ticket': return mail.b2bTicketMail({ name, bookingId: booking.bookingId, trip: t.title, destination: t.destination, dates: seller.dates, pickup: 'Kashmere Gate, Delhi, 9:00 PM', groupLink: group, seller: 'Sample Travels', photo: t.photo });
    case 'seller_confirmed': return mail.sellerBookingMail({ ...seller, confirmed: true });
    case 'seller_cancelled': return mail.sellerBookingMail({ ...seller, confirmed: false, reason: 'All seats for this date are taken.' });
  }
}
