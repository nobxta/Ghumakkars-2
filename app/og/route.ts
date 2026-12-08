import { readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { createPublicClient } from '@/lib/supabase/public';
import { cldOptimize } from '@/lib/image';
import { fetchSelf } from '@/lib/self-fetch';

/**
 * Share card for link previews (WhatsApp, Instagram DMs, X, LinkedIn,
 * Google Discover): a 1200×630 JPEG.
 *
 *   /og?trip=<slug|id>        → the trip's cover photo with a branded strip
 *                               (logo, destination, title, duration, price)
 *   /og?title=…&subtitle=…    → general pages, over the default photo
 *
 * Built in two layers: the photo is decoded and cropped here with sharp
 * (covers are often WebP/AVIF), and the text layer is drawn by /og/overlay
 * as a transparent PNG. Composited and saved as a JPEG it stays around
 * 100–200 KB; WhatsApp tends to drop preview images much over 300 KB.
 *
 * Only ever loads a trip's own cover or the default photo, never an
 * arbitrary URL, so it can't be used as an image proxy.
 */
export const runtime = 'nodejs';

const W = 1200;
const H = 630;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Default photo for pages that aren't about one trip. Wikimedia Commons,
// CC BY-SA 3.0, so the card prints a credit (DEFAULT_BG_CREDIT in
// app/og/overlay/route.tsx). To use your own photo, change this path and
// stop passing credit=1 below.
const DEFAULT_BG = '/images/destinations/spiti/chandratal.webp';

const CACHE = 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400';

async function coverOf(idOrSlug: string): Promise<string | null> {
  const query = createPublicClient().from('trips').select('cover_image_url, image_url');
  const { data } = UUID_RE.test(idOrSlug)
    ? await query.eq('id', idOrSlug).maybeSingle()
    : await query.eq('slug', idOrSlug).maybeSingle();
  return data?.cover_image_url || data?.image_url || null;
}

async function fetchBuffer(url: string, ms: number): Promise<Buffer | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(ms) });
    return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

/**
 * Raw bytes of a photo. Site images (paths like /images/…) are read from
 * public/ on disk first: the server often can't reach its own public URL
 * from behind the proxy.
 */
async function loadPhoto(src: string, origin: string): Promise<Buffer | null> {
  if (/^https?:\/\//i.test(src)) return fetchBuffer(cldOptimize(src, 1600), 6000);
  const local = path.join(process.cwd(), 'public', path.normalize(src).replace(/^[/\\]+/, ''));
  if (local.startsWith(path.join(process.cwd(), 'public'))) {
    const fromDisk = await readFile(local).catch(() => null);
    if (fromDisk) return fromDisk;
  }
  const res = await fetchSelf(src, origin, 6000);
  return res ? Buffer.from(await res.arrayBuffer()) : null;
}

/** A photo decoded and cropped to 1200×630, or null if it can't be loaded. */
async function cropped(src: string, origin: string): Promise<Buffer | null> {
  const raw = await loadPhoto(src, origin);
  if (!raw) return null;
  try {
    return await sharp(raw).rotate().resize(W, H, { fit: 'cover', position: 'attention' }).toBuffer();
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const trip = url.searchParams.get('trip')?.slice(0, 200) || '';

  const cover = trip ? await coverOf(trip).catch(() => null) : null;
  const own = cover ? await cropped(cover, url.origin) : null;
  const photo = own || (await cropped(DEFAULT_BG, url.origin));

  // Text layer, with the photo credit only when the default photo is used.
  const overlayParams = new URLSearchParams();
  if (trip) overlayParams.set('trip', trip);
  for (const key of ['title', 'subtitle']) {
    const v = url.searchParams.get(key);
    if (v && !trip) overlayParams.set(key, v.slice(0, 160));
  }
  if (!own && photo) overlayParams.set('credit', '1');
  const overlayRes = await fetchSelf(`/og/overlay?${overlayParams}`, url.origin, 9000);
  const overlay = overlayRes ? Buffer.from(await overlayRes.arrayBuffer()) : null;

  const base = photo
    ? sharp(photo)
    : sharp({ create: { width: W, height: H, channels: 3, background: '#2e1065' } });
  const jpeg = await base
    .composite(overlay ? [{ input: overlay, top: 0, left: 0 }] : [])
    .jpeg({ quality: 80, mozjpeg: true, chromaSubsampling: '4:2:0' })
    .toBuffer();

  return new Response(new Uint8Array(jpeg), {
    headers: {
      'Content-Type': 'image/jpeg',
      // Don't let a CDN hold on to a card that's missing its text layer.
      'Cache-Control': overlay ? CACHE : 'public, max-age=60',
    },
  });
}
