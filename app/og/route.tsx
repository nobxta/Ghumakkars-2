import { ImageResponse } from 'next/og';

// Share card for link previews (WhatsApp, Instagram DMs, X, LinkedIn, Google
// Discover). Pages pass their own headline via ?title=…&subtitle=…; with no
// params it renders the site-wide card. Cached hard at the CDN since the
// output depends only on the query string.
export const runtime = 'edge';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  // The built-in card font has no ₹ glyph, so spell it out.
  const rupee = (s: string) => s.replace(/₹\s?/g, 'Rs. ');
  const title = rupee(searchParams.get('title') || 'Group trips across India, done right').slice(0, 120);
  const subtitle = rupee(
    searchParams.get('subtitle') ||
    'Manali · Goa · Rishikesh · Kashmir & more — small groups, honest prices, everything planned.'
  ).slice(0, 140);

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 72px',
          background: 'linear-gradient(135deg, #2e1065 0%, #5b21b6 55%, #7c3aed 100%)',
          color: '#ffffff',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 18,
              background: '#ffffff',
              color: '#5b21b6',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 40,
              fontWeight: 800,
            }}
          >
            G
          </div>
          <div style={{ fontSize: 36, fontWeight: 700, letterSpacing: -0.5 }}>Ghumakkars</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
          <div
            style={{
              fontSize: title.length > 60 ? 58 : 72,
              fontWeight: 800,
              lineHeight: 1.05,
              letterSpacing: -2,
              maxWidth: 1000,
            }}
          >
            {title}
          </div>
          <div style={{ fontSize: 28, lineHeight: 1.35, color: '#ddd6fe', maxWidth: 980 }}>{subtitle}</div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 24, color: '#c4b5fd' }}>
          <div>www.ghumakkars.in</div>
          <div
            style={{
              display: 'flex',
              background: '#ffffff',
              color: '#5b21b6',
              padding: '10px 22px',
              borderRadius: 999,
              fontWeight: 700,
            }}
          >
            Book with a small seat-lock
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400' },
    },
  );
}
