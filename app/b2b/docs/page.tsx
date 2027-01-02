import type { Metadata } from 'next';
import { Call, Code } from '@/components/b2b/Code';
import Shell from '@/components/b2b/Shell';
import Toc from '@/components/b2b/Toc';
import s from '@/components/b2b/b2b.module.css';
import { getSeller } from '@/lib/b2b/auth';
import { getSiteUrl } from '@/lib/site-url';

export const metadata: Metadata = { title: 'API guide' };

const PARTS: [string, string][] = [
  ['start', 'Start'], ['trips', 'All trips'], ['trip', 'One trip'], ['departures', 'Departures'], ['bookings', 'Bookings'], ['prices', 'Prices'], ['errors', 'Errors'],
];

/** Anyone may read this. Prices below are made up; real ones need a key. */
export default async function ApiGuidePage() {
  const seller = await getSeller();
  const base = `${getSiteUrl()}/api/v1`;
  return (
    <Shell company={seller?.company ?? null}>
      <div className={`${s.wrap} ${s.docs}`}>
        <div className={s.head}>
          <h1>API guide</h1>
          <p>Show Ghumakkars trips on your own website, with your price and your own checkout.</p>
        </div>

        <div className={s.guide}>
          <Toc parts={PARTS} />
          <div>
        <section id="start" className={s.card}>
          <h2>Start</h2>
          <p>Create a key in Settings, and send it with every call. All answers are JSON.</p>
          <Code name="Terminal">{`curl ${base}/trips \\
  -H "Authorization: Bearer gk_live_..."`}</Code>
          <h3>JavaScript, on your server</h3>
          <Code name="Node.js">{`const res = await fetch("${base}/trips", {
  headers: { Authorization: \`Bearer \${process.env.GHUMAKKARS_KEY}\` },
});
const { trips } = await res.json();`}</Code>
          <p style={{ marginTop: 12 }}>Call the API only from your server. In a web page or app, your customers could read the key and see what you pay.</p>
          <p>You can make 60 calls a minute with each key. Save the trip list for a few minutes instead of asking on every page view.</p>
        </section>

        <section id="trips" className={s.card}>
          <h2>All trips</h2>
          <Call method="GET" path="/trips" base={base} />
          <p>Every trip you can sell. The first photo is the cover.</p>
          <Code name="Answer">{`{
  "trips": [
    {
      "id": "5f0c1c1e-7a55-4c0e-9f0e-2b1d8c6f4a10",
      "slug": "manali-trip",
      "title": "Manali Trip",
      "destination": "Manali",
      "short_description": "Snow, cafes and Solang Valley.",
      "duration": "5 days, 4 nights",
      "images": ["https://.../cover.jpg", "https://.../2.jpg"],
      "currency": "INR",
      "b2b_price": 4500,
      "public_price": 5000,
      "status": "open",
      "next_departure": "2027-01-15",
      "pickup_points": ["Delhi", "Chandigarh"]
    }
  ]
}`}</Code>
          <h3>What status means</h3>
          <table className={s.table}><tbody>
            <tr><td><code>open</code></td><td>At least one date can be sold.</td></tr>
            <tr><td><code>full</code></td><td>There are dates, but no seats left.</td></tr>
            <tr><td><code>closed</code></td><td>Paused, or no dates right now. Don’t sell it.</td></tr>
          </tbody></table>
          <p style={{ marginTop: 12 }}>A trip we stop selling to you disappears from this list.</p>
        </section>

        <section id="trip" className={s.card}>
          <h2>One trip</h2>
          <Call method="GET" path="/trips/{id}" base={base} />
          <p>Use the <code>id</code> or the <code>slug</code>. You get everything from the list, and also:</p>
          <Code name="Answer">{`{
  "trip": {
    ...
    "description": "...",
    "highlights": ["Solang Valley", "Bonfire night"],
    "itinerary": [
      {
        "day": 1,
        "title": "Delhi to Manali",
        "text": "Meet the group and leave in the evening.",
        "points": ["Meet your trip captain"],
        "meals": ""
      }
    ],
    "included": ["2 nights stay"],
    "not_included": ["Lunch"],
    "extras": [],
    "departures": [
      { "date": "2027-01-15", "seats_left": 12, "status": "open", "b2b_price": 4500, "public_price": 5000 }
    ]
  }
}`}</Code>
        </section>

        <section id="departures" className={s.card}>
          <h2>Departures</h2>
          <Call method="GET" path="/trips/{id}/departures" base={base} />
          <p>Only the dates, seats and your price. Ask for this right before you take a payment.</p>
          <Code name="Answer">{`{
  "trip_id": "5f0c1c1e-7a55-4c0e-9f0e-2b1d8c6f4a10",
  "status": "open",
  "currency": "INR",
  "b2b_price": 4500,
  "departures": [
    { "date": "2027-01-15", "seats_left": 12, "status": "open", "b2b_price": 4500, "public_price": 5000 },
    { "date": "2027-01-22", "seats_left": 0, "status": "full", "b2b_price": 4500, "public_price": 5000 },
    { "date": "2027-01-29", "seats_left": null, "status": "open", "b2b_price": 5500, "public_price": 6000 }
  ]
}`}</Code>
          <p style={{ marginTop: 12 }}><code>seats_left</code> is <code>null</code> when the trip has no seat limit. This call doesn’t hold a seat. A booking does.</p>
        </section>

        <section id="bookings" className={s.card}>
          <h2>Bookings</h2>
          <Call method="POST" path="/bookings" base={base} />
          <p>Send this after your customer has paid you. It holds the seats at once, and we then check and confirm the booking.</p>
          <Code name="Terminal">{`curl ${base}/bookings \\
  -H "Authorization: Bearer gk_live_..." \\
  -H "Content-Type: application/json" \\
  -d '{
    "reference": "ORDER-1042",
    "trip_id": "5f0c1c1e-7a55-4c0e-9f0e-2b1d8c6f4a10",
    "departure_date": "2027-01-15",
    "pickup_point": "Delhi",
    "email": "asha@example.com",
    "customer_price": 12000,
    "customer_paid": 5000,
    "travellers": [
      { "name": "Asha Rao", "age": 27, "gender": "female", "phone": "9000000000" },
      { "name": "Ravi Rao", "age": 29, "gender": "male" }
    ]
  }'`}</Code>
          <p style={{ marginTop: 12 }}>The first traveller is the lead, and needs an Indian mobile number. The email is needed when we send your tickets. You choose that in Settings.</p>
          <p><code>reference</code> is your own booking number. If a call fails or times out, send it again with the same reference: you get the first booking back, and nothing is booked twice.</p>
          <Code name="Answer">{`{
  "booking": {
    "id": "0b7a2f54-6f0e-4b8e-9d55-1c2d3e4f5a6b",
    "ref": "0B7A2F54",
    "reference": "ORDER-1042",
    "status": "waiting",
    "trip": { "id": "5f0c1c1e-...", "title": "Manali Trip" },
    "departure_date": "2027-01-15",
    "travellers": [...],
    "email": "asha@example.com",
    "pickup_point": "Delhi",
    "currency": "INR",
    "total": 9000,
    "paid": 0,
    "due": 9000,
    "pay_by": null,
    "seat_lock": 2000,
    "customer_price": 12000,
    "customer_paid": 5000,
    "cancel_reason": null,
    "created_at": "2026-12-31T10:15:00+00:00"
  }
}`}</Code>
          <p style={{ marginTop: 12 }}><code>total</code>, <code>paid</code> and <code>due</code> are between you and us. Never show them to your customer.</p>
          <p><code>pay_by</code> is the last day to pay us. It is <code>null</code> when you pay before we confirm. <code>seat_lock</code> is the part of <code>total</code> we never return. Open the booking in your panel for a UPI code.</p>
          <p><code>customer_price</code> and <code>customer_paid</code> are what your customer pays you, for the whole booking. They are printed on the ticket: part paid shows as seat locked with the balance. Leave both out and the ticket shows no amounts.</p>
          <p>When your customer pays more, send <code>PATCH /bookings/{'{id}'}</code> with both amounts, then get the ticket again.</p>
          <h3>Is it confirmed?</h3>
          <p><code>GET /bookings/{'{id}'}</code> gives the same answer with today’s status. We also email you when it changes.</p>
          <table className={s.table}><tbody>
            <tr><td><code>waiting</code></td><td>The seats are held. We are checking it.</td></tr>
            <tr><td><code>confirmed</code></td><td>Your customer can travel. The ticket is ready.</td></tr>
            <tr><td><code>completed</code></td><td>The trip is over.</td></tr>
            <tr><td><code>cancelled</code></td><td>The seats are given back. Tell your customer.</td></tr>
          </tbody></table>
          <h3>Ticket</h3>
          <p><code>GET /bookings/{'{id}'}/ticket</code> gives the ticket as a PDF, with your wordmark next to ours. It never shows what you pay us. You add your wordmark in Settings.</p>
        </section>

        <section id="prices" className={s.card}>
          <h2>Prices</h2>
          <p><code>b2b_price</code> is what you pay us for one traveller. <code>public_price</code> is what we charge on our own site.</p>
          <p>Your selling price is up to you. If your price is ₹4,500 and you sell at ₹6,000, you keep ₹1,500. You take the payment with your own gateway and run your own offers. Our coupons don’t work on your sales.</p>
          <p>Some dates, such as New Year, can have their own price. Each departure tells you its <code>b2b_price</code>, and that is what you pay for that date.</p>
          <p>Prices can change, so read <code>b2b_price</code> again before each sale. Never show it to your customers.</p>
        </section>

        <section id="errors" className={s.card}>
          <h2>Errors</h2>
          <p>Every error has a code for your program and a message for you.</p>
          <Code name="Answer">{`{
  "error": {
    "code": "invalid_api_key",
    "message": "This API key is wrong or was deleted."
  }
}`}</Code>
          <table className={s.table}><tbody>
            <tr><td>401 <code>missing_api_key</code></td><td>The call had no key.</td></tr>
            <tr><td>401 <code>invalid_api_key</code></td><td>The key is wrong or was deleted.</td></tr>
            <tr><td>403 <code>account_paused</code></td><td>We paused your account. Contact us.</td></tr>
            <tr><td>404 <code>trip_not_found</code></td><td>Wrong ID, or you can’t sell this trip any more.</td></tr>
            <tr><td>400 <code>invalid_booking</code></td><td>Something is missing or wrong. The message says what.</td></tr>
            <tr><td>404 <code>booking_not_found</code></td><td>You have no booking with this ID.</td></tr>
            <tr><td>404 <code>ticket_not_ready</code></td><td>The booking isn’t confirmed yet.</td></tr>
            <tr><td>409 <code>date_not_available</code></td><td>The trip doesn’t leave on that date, or is closed.</td></tr>
            <tr><td>409 <code>bookings_paused</code></td><td>We aren’t taking new bookings right now. Try again later.</td></tr>
            <tr><td>409 <code>not_enough_seats</code></td><td>The seats were sold in the meantime.</td></tr>
            <tr><td>409 <code>unpaid_limit</code></td><td>You owe us too much to book more. Pay us first.</td></tr>
            <tr><td>409 <code>reference_in_use</code></td><td>You used this reference for a different booking.</td></tr>
            <tr><td>429 <code>too_many_requests</code></td><td>Wait for the seconds in the <code>Retry-After</code> header.</td></tr>
            <tr><td>500 <code>server_error</code></td><td>Our problem. Try again in a moment.</td></tr>
          </tbody></table>
        </section>
          </div>
        </div>
      </div>
    </Shell>
  );
}
