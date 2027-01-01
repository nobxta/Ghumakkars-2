import { sendB2BTicketEmail, sendSellerBookingEmail, sendSellerWelcomeEmail } from '@/lib/email';
import { logError } from '@/lib/error-log';
import { sendWhatsApp } from '@/lib/whatsapp';
import type { ProfileInput } from './validate';
import { b2bDb } from './db';
import { getSettings } from './settings';
import { payText } from './terms';

/** A new seller: a mail for them, a Telegram message for us. Never throws, the account is there already. */
export async function tellAboutNewSeller(seller: ProfileInput & { id: string; email: string }, invite: string | null): Promise<void> {
  const step = (process: string, work: () => Promise<unknown>) => work()
    .catch((error) => logError({ category: 'auth', process, error, userEmail: seller.email }).catch(() => {}));
  await Promise.all([
    step('B2B welcome mail', async () => sendSellerWelcomeEmail(seller.email, {
      firstName: seller.first_name, company: seller.company, email: seller.email, paying: payText(await getSettings()),
    })),
    step('B2B new seller on Telegram', async () => (await import('@/lib/telegram')).notifySellerJoined(seller, invite)),
  ]);
}

/**
 * Messages about a seller's booking. The traveller is the SELLER's customer:
 * they only hear from us when the seller chose that, only with their ticket,
 * and never with what the seller pays us. The seller always gets a mail.
 */
export async function tellAboutB2BBooking(
  booking: { id: string; b2b_account_id: string; [key: string]: any },
  trip: { title: string; destination?: string; whatsapp_group_link?: string | null; cover_image_url?: string | null; image_url?: string | null },
  dates: string,
  status: string,
  reason?: string,
): Promise<void> {
  const confirmed = status === 'confirmed' || status === 'seat_locked';
  if (!confirmed && status !== 'cancelled' && status !== 'rejected') return;

  const { data: seller, error } = await b2bDb().from('b2b_accounts')
    .select('company, first_name, email, send_tickets').eq('id', booking.b2b_account_id).single();
  if (error) throw error;

  const title = String(trip.title || 'your trip').trim();
  const photo = trip.cover_image_url || trip.image_url;
  const ref = booking.id.slice(0, 8).toUpperCase();
  // One message that fails must not stop the others.
  const step = async (process: string, work: () => Promise<unknown>) => {
    try {
      await work();
    } catch (e) {
      await logError({ category: 'booking', process, error: e, bookingId: booking.id }).catch(() => {});
    }
  };

  const jobs = [step('B2B mail to the seller', () => sendSellerBookingEmail(seller.email, {
    firstName: seller.first_name, bookingId: booking.id, reference: booking.b2b_reference, trip: title, dates,
    traveller: booking.primary_passenger_name, confirmed, ticketSent: seller.send_tickets, reason, photo,
  }))];

  if (confirmed && seller.send_tickets) {
    const { renderTicketBuffer } = await import('@/lib/ticket-pdf');
    const ticket = await renderTicketBuffer(booking.id);
    if (!ticket) throw new Error('The ticket could not be made.');
    const file = { filename: ticket.filename, base64: ticket.buffer.toString('base64') };
    const name = String(booking.primary_passenger_name || 'traveller').trim();

    jobs.push(step('B2B ticket on WhatsApp', async () => {
      const sent = await sendWhatsApp({
        to: booking.primary_passenger_phone,
        body: `Hi ${name.split(' ')[0]}! 🎉\n\n`
          + `Your booking for *${title}* is *CONFIRMED* ✅\n`
          + `🆔 Booking ${ref}\n📅 ${dates}\n`
          + (booking.pickup_point ? `📍 Pickup: ${booking.pickup_point}\n` : '')
          + `\nYou booked with ${seller.company}. Ghumakkars runs this trip, and your ticket is attached.`
          + (trip.whatsapp_group_link ? `\n\n👥 Trip group: ${trip.whatsapp_group_link}` : ''),
        mediaBase64: file.base64, mediaFilename: file.filename,
      });
      if (!sent.ok) throw new Error(sent.error);
    }));
    if (booking.primary_passenger_email) {
      jobs.push(step('B2B ticket by mail', () => sendB2BTicketEmail(booking.primary_passenger_email, {
        name, bookingId: booking.id, trip: title, destination: trip.destination || '', dates,
        pickup: booking.pickup_point, groupLink: trip.whatsapp_group_link, seller: seller.company, photo, ticket: file,
      })));
    }
  }
  await Promise.all(jobs);
}
