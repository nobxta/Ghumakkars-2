import { fmtDate, renderTicket, renderTicketBuffer } from '@/lib/ticket-pdf';
import { getBooking } from './bookings';
import { listB2BTrips } from './trips';
import { getWordmark } from './wordmark';

const asPdf = (pdf: { buffer: Buffer; filename: string }, how: 'attachment' | 'inline') => new Response(new Uint8Array(pdf.buffer), {
  headers: {
    'Content-Type': 'application/pdf',
    'Content-Disposition': `${how}; filename="${pdf.filename}"`,
    'Cache-Control': 'private, no-store',
  },
});

/** The ticket PDF of a seller's own booking. Null until we have confirmed it. A cancelled one says so. */
export async function ticketFile(accountId: string, bookingId: string): Promise<Response | null> {
  const booking = await getBooking(accountId, bookingId);
  if (!booking || booking.status === 'waiting') return null;
  const pdf = await renderTicketBuffer(booking.id);
  return pdf && asPdf(pdf, 'attachment');
}

/**
 * A made-up ticket, so a seller can see their wordmark on the real thing. It says
 * TEST TICKET, and its QR code opens our "ticket not found" page: nobody can travel on it.
 */
export async function testTicket(seller: { id: string; company: string }): Promise<Response> {
  const [trips, wordmark] = await Promise.all([listB2BTrips(), getWordmark(seller.id)]);
  const trip = trips.find((t) => t.next_departure) ?? trips[0];
  const day = 24 * 60 * 60 * 1000;
  const start = trip?.next_departure ? new Date(trip.next_departure) : new Date(Date.now() + 30 * day);
  const days = Number(trip?.duration.match(/(\d+)\s*day/i)?.[1]) || 3;
  return asPdf(await renderTicket({
    bookingId: 'test',
    ref: 'TEST',
    status: 'test',
    tripTitle: trip?.title ?? 'Your trip',
    destination: trip?.destination ?? '',
    departure: fmtDate(start.toISOString()),
    ret: fmtDate(new Date(start.getTime() + (days - 1) * day).toISOString()),
    duration: trip?.duration || `${days} days`,
    travellers: 2,
    pickupPoint: trip?.pickup_points[0],
    passengers: [
      { name: 'Test Traveller', age: 28, gender: 'female', phone: '90000 00000', isPrimary: true },
      { name: 'Second Traveller', age: 30, gender: 'male', phone: '90000 00001', isPrimary: false },
    ],
    email: 'traveller@example.com',
    sellerRef: 'ORDER-1042',
    bookedOn: fmtDate(new Date().toISOString()),
    bookedWith: seller.company,
    sellerMark: wordmark ?? undefined,
    // Made-up amounts, so the seller sees how a balance looks.
    tripPrice: 12000, grandTotal: 12000, amountPaid: 5000, remaining: 7000, addons: [], addonsTotal: 0, couponDiscount: 0, walletUsed: 0, pendingCash: false,
  }), 'inline');
}
