import { ImageResponse } from 'next/og';
import { priceRange } from '@/lib/trip-price';
import { createPublicClient } from '@/lib/supabase/public';
import { fetchSelf } from '@/lib/self-fetch';

/**
 * Text layer of the share card: logo, destination, title, duration and price
 * on a transparent 1200×630 PNG with the shading gradient. /og lays it over
 * the photo with sharp and serves the result as a small JPEG. Not linked
 * from pages directly.
 *
 *   /og/overlay?trip=<slug|id>[&credit=1]
 *   /og/overlay?title=…&subtitle=…[&credit=1]
 *
 * Edge runtime: Next's Node build of the renderer can't load its bundled
 * font on Windows, which breaks local dev.
 */
export const runtime = 'edge';

const W = 1200;
const H = 630;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAST = ['completed', 'cancelled', 'postponed'];

// Credit for the default photo (DEFAULT_BG in app/og/route.ts), which is
// Wikimedia Commons CC BY-SA 3.0. /og asks for it with credit=1.
const DEFAULT_BG_CREDIT = 'Photo: Lodhra / Wikimedia Commons, CC BY-SA 3.0';

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

function toBase64(buf: ArrayBuffer) {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

async function logoDataUrl(origin: string): Promise<string | null> {
  try {
    const res = await fetchSelf('/icon-192.png', origin, 4000);
    return res ? `data:image/png;base64,${toBase64(await res.arrayBuffer())}` : null;
  } catch {
    return null;
  }
}

/**
 * Poppins from Google Fonts, subset to exactly the characters on the card
 * (keeps it tiny and includes ₹). Returns null if Google is unreachable, in
 * which case the card falls back to the built-in font.
 */
async function poppins(weight: number, text: string): Promise<ArrayBuffer | null> {
  try {
    const css = await fetch(
      `https://fonts.googleapis.com/css2?family=Poppins:wght@${weight}&text=${encodeURIComponent(text)}`,
      { signal: AbortSignal.timeout(4000) },
    ).then((r) => r.text());
    const file = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
    if (!file) return null;
    const res = await fetch(file, { signal: AbortSignal.timeout(4000) });
    return res.ok ? res.arrayBuffer() : null;
  } catch {
    return null;
  }
}

type Card = {
  eyebrow: string;
  title: string;
  subtitle?: string;
  chip?: string;
  price?: { now: string; was?: string; note: string } | null;
  status?: string;
  /** Call-to-action button text (none for past trips). */
  cta?: string;
  credit?: string;
};

async function tripCard(idOrSlug: string): Promise<Omit<Card, 'photo'> | null> {
  const supabase = createPublicClient();
  const query = supabase
    .from('trips')
    .select('title, destination, discounted_price, original_price, seat_lock_price, duration_text, duration_days, status, is_recurring, recurrence_day, recurrence_weeks_ahead, custom_dates, date_settings, max_participants, current_participants');
  const { data: trip } = UUID_RE.test(idOrSlug)
    ? await query.eq('id', idOrSlug).maybeSingle()
    : await query.eq('slug', idOrSlug).maybeSingle();
  if (!trip) return null;

  const past = PAST.includes(trip.status || '');
  const duration = trip.duration_text?.trim() || (trip.duration_days ? `${trip.duration_days} days` : '');
  const { from: now, varies } = priceRange(trip);
  const was = Number(trip.original_price) || 0;
  const lock = Number(trip.seat_lock_price) || 0;

  return {
    eyebrow: trip.destination || 'Group trip',
    title: trip.title,
    subtitle: past ? undefined : lock > 0 ? `Lock your seat for just ${inr(lock)}` : 'Small group · stays, travel & plans sorted',
    chip: duration || undefined,
    price: !past && now > 0 ? { now: inr(now), was: was > now ? inr(was) : undefined, note: varies ? 'per person, onwards' : 'per person' } : null,
    cta: past ? undefined : 'Book now',
    status: past ? (trip.status === 'completed' ? 'Trip completed' : trip.status === 'postponed' ? 'Postponed' : 'Cancelled') : undefined,
  };
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = url.origin;
  const tripParam = url.searchParams.get('trip');

  const tripKey = tripParam?.slice(0, 200);
  const [trip, logo] = await Promise.all([
    tripKey ? tripCard(tripKey).catch(() => null) : Promise.resolve(null),
    logoDataUrl(origin),
  ]);
  const credit = url.searchParams.get('credit') === '1' ? DEFAULT_BG_CREDIT : undefined;

  const card: Card = trip
    ? { ...trip, credit }
    : {
        eyebrow: 'Small groups · Honest prices',
        title: (url.searchParams.get('title') || 'Group trips across India, done right').slice(0, 110),
        subtitle: (url.searchParams.get('subtitle') || 'Manali · Goa · Rishikesh · Kashmir & more').slice(0, 120),
        chip: 'www.ghumakkars.in',
        cta: 'Explore trips',
        credit,
      };

  const allText = [
    'Ghumakkars', card.eyebrow.toUpperCase(), card.title, card.subtitle, card.chip,
    card.price?.now, card.price?.was, card.price?.note, 'from', card.status, card.cta, card.credit,
  ].filter(Boolean).join(' ');
  const [bold, medium] = await Promise.all([poppins(700, allText), poppins(500, allText)]);
  const fonts = [
    ...(bold ? [{ name: 'Poppins', data: bold, weight: 700 as const, style: 'normal' as const }] : []),
    ...(medium ? [{ name: 'Poppins', data: medium, weight: 500 as const, style: 'normal' as const }] : []),
  ];
  // Without Poppins the built-in font has no ₹ glyph.
  const t = (s?: string) => (s && !bold ? s.replace(/₹\s?/g, 'Rs. ') : s);

  const titleSize = card.title.length > 55 ? 50 : card.title.length > 32 ? 58 : 66;

  return new ImageResponse(
    (
      <div style={{ width: W, height: H, display: 'flex', position: 'relative', fontFamily: 'Poppins' }}>

        {/* Shade: light at the top for the logo, deep purple at the bottom for the text */}
        <div
          style={{
            position: 'absolute', top: 0, left: 0, width: W, height: H, display: 'flex',
            backgroundImage:
              'linear-gradient(180deg, rgba(17,6,40,0.55) 0%, rgba(17,6,40,0) 26%, rgba(17,6,40,0) 40%, rgba(24,8,56,0.82) 70%, rgba(24,8,56,0.96) 100%)',
          }}
        />

        {/* Top row: brand + chip */}
        <div style={{ position: 'absolute', top: 36, left: 44, right: 44, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', background: '#ffffff', borderRadius: 999, padding: '8px 22px 8px 8px' }}>
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo} width={44} height={44} style={{ borderRadius: 999 }} />
            ) : (
              <div style={{ width: 44, height: 44, borderRadius: 999, background: '#6d28d9', display: 'flex' }} />
            )}
            <div style={{ marginLeft: 12, fontSize: 26, fontWeight: 700, color: '#4c1d95', letterSpacing: -0.5 }}>Ghumakkars</div>
          </div>
          {card.status ? (
            <div style={{ display: 'flex', background: '#1d4ed8', color: '#fff', borderRadius: 999, padding: '10px 22px', fontSize: 22, fontWeight: 700 }}>
              {card.status}
            </div>
          ) : card.chip ? (
            <div
              style={{
                display: 'flex', background: 'rgba(255,255,255,0.18)', border: '1.5px solid rgba(255,255,255,0.45)',
                color: '#fff', borderRadius: 999, padding: '10px 22px', fontSize: 22, fontWeight: 500,
              }}
            >
              {t(card.chip)}
            </div>
          ) : null}
        </div>

        {/* Bottom: destination, title, subtitle — and the price card */}
        <div style={{ position: 'absolute', left: 56, right: 48, bottom: card.credit ? 54 : 46, display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexDirection: 'column', maxWidth: card.price ? 760 : 1060 }}>
            <div style={{ display: 'flex', alignItems: 'center', marginBottom: 10 }}>
              <div style={{ width: 12, height: 12, borderRadius: 999, background: '#c084fc', marginRight: 12 }} />
              <div style={{ fontSize: 22, fontWeight: 700, color: '#e9d5ff', letterSpacing: 3 }}>{card.eyebrow.toUpperCase()}</div>
            </div>
            <div style={{ fontSize: titleSize, fontWeight: 700, color: '#ffffff', lineHeight: 1.08, letterSpacing: -1.5 }}>{t(card.title)}</div>
            {card.subtitle ? (
              <div style={{ marginTop: 14, fontSize: 26, fontWeight: 500, color: '#ddd6fe' }}>{t(card.subtitle)}</div>
            ) : null}
            {card.cta && !card.price ? (
              <div style={{ display: 'flex', marginTop: 22 }}>
                <div
                  style={{
                    display: 'flex', background: '#ffffff', color: '#5b21b6', borderRadius: 999,
                    padding: '12px 30px', fontSize: 24, fontWeight: 700, boxShadow: '0 10px 30px rgba(0,0,0,0.3)',
                  }}
                >
                  {card.cta}
                </div>
              </div>
            ) : null}
          </div>

          {card.price ? (
            <div
              style={{
                display: 'flex', flexDirection: 'column', alignItems: 'flex-start', background: '#ffffff',
                borderRadius: 26, padding: '18px 28px 20px', marginLeft: 24, boxShadow: '0 12px 40px rgba(0,0,0,0.35)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', fontSize: 20, fontWeight: 500, color: '#6b7280' }}>
                from
                {card.price.was ? (
                  <span style={{ marginLeft: 10, textDecoration: 'line-through', color: '#9ca3af' }}>{t(card.price.was)}</span>
                ) : null}
              </div>
              <div style={{ fontSize: 54, fontWeight: 700, color: '#5b21b6', lineHeight: 1.05, letterSpacing: -1 }}>{t(card.price.now)}</div>
              <div style={{ fontSize: 18, fontWeight: 500, color: '#6b7280' }}>{card.price.note}</div>
              {card.cta ? (
                <div
                  style={{
                    display: 'flex', alignSelf: 'stretch', justifyContent: 'center', marginTop: 14,
                    background: '#6d28d9', color: '#ffffff', borderRadius: 999, padding: '10px 26px',
                    fontSize: 22, fontWeight: 700,
                  }}
                >
                  {card.cta}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {card.credit ? (
          <div style={{ position: 'absolute', right: 20, bottom: 12, display: 'flex', fontSize: 14, fontWeight: 500, color: 'rgba(255,255,255,0.6)' }}>
            {card.credit}
          </div>
        ) : null}
      </div>
    ),
    {
      width: W,
      height: H,
      fonts: fonts.length ? fonts : undefined,
      headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=86400' },
    },
  );
}
