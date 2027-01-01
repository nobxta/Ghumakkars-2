import { b2bDb } from './db';

/** The seller's wordmark for the ticket PDF. Kept as a small PNG, whatever they upload. */

export const MAX_UPLOAD_MB = 4;
const TYPES = ['png', 'jpeg', 'webp', 'svg'];

export async function getWordmark(accountId: string): Promise<string | null> {
  const { data, error } = await b2bDb().from('b2b_accounts').select('wordmark').eq('id', accountId).single();
  if (error) throw error;
  return data.wordmark;
}

export async function hasWordmark(accountId: string): Promise<boolean> {
  const { data, error } = await b2bDb().from('b2b_accounts').select('id').eq('id', accountId).not('wordmark', 'is', null).maybeSingle();
  if (error) throw error;
  return !!data;
}

/** Cuts the empty edges off, and says no to what would look bad on a white page. */
export async function readWordmark(file: Buffer): Promise<{ png: string } | { error: string }> {
  const sharp = (await import('sharp')).default;
  const limits = { limitInputPixels: 40_000_000 };
  const type = await sharp(file, limits).metadata().then((m) => m.format as string, () => '');
  if (!TYPES.includes(type)) return { error: 'We can’t read this file. Use a PNG, JPG, WebP or SVG.' };
  try {
    const cut = await sharp(file, { ...limits, ...(type === 'svg' && { density: 300 }) })
      .rotate().ensureAlpha().trim({ threshold: 12 }).png().toBuffer({ resolveWithObject: true });
    if (cut.info.width < 200 && cut.info.height < 120) return { error: 'This picture is too small and would print blurred. Use one at least 200 pixels wide.' };
    const small = sharp(cut.data).resize(900, 300, { fit: 'inside', withoutEnlargement: true });

    // White or very light letters can't be seen on the ticket.
    const pixels = await small.clone().raw().toBuffer();
    let seen = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const light = 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2];
      if (pixels[i + 3] > 128 && light < 232) seen++;
    }
    if (seen < (pixels.length / 4) * 0.01) return { error: 'This wordmark is white or very light, so it can’t be seen on the white ticket. Use a dark or coloured one.' };

    return { png: `data:image/png;base64,${(await small.png({ palette: true, compressionLevel: 9 }).toBuffer()).toString('base64')}` };
  } catch {
    return { error: 'We can’t use this picture. Try another file.' };
  }
}

type Colour = [number, number, number];
const OURS: Colour = [109, 40, 217];

/** The main colour of a logo, dark enough for white text. Our purple when it is black or grey, or missing. */
export async function brandColour(png?: string | null): Promise<Colour> {
  if (!png) return OURS;
  try {
    const sharp = (await import('sharp')).default;
    const { data } = await sharp(Buffer.from(png.split(',')[1], 'base64')).resize(120, 120, { fit: 'inside' })
      .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const hues = Array.from({ length: 24 }, () => [0, 0, 0, 0]);
    let inked = 0;
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
      const max = Math.max(r, g, b), chroma = max - Math.min(r, g, b);
      if (a < 128 || Math.min(r, g, b) > 235) continue;
      inked++;
      if (chroma < 40) continue;
      const hue = (max === r ? (g - b) / chroma + 6 : max === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4) % 6;
      const at = hues[Math.floor(hue * 4) % 24];
      at[0] += r * chroma; at[1] += g * chroma; at[2] += b * chroma; at[3] += chroma;
    }
    const top = hues.reduce((best, h) => (h[3] > best[3] ? h : best));
    if (top[3] < inked * 6) return OURS;
    let colour = [0, 1, 2].map((i) => top[i] / top[3]);
    const light = (c: number[]) => c.reduce((sum, v, i) => sum + [0.2126, 0.7152, 0.0722][i] * (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4), 0);
    while (1.05 / (light(colour) + 0.05) < 4.6) colour = colour.map((v) => v * 0.95);
    return colour.map(Math.round) as Colour;
  } catch {
    return OURS;
  }
}

export async function saveWordmark(accountId: string, png: string): Promise<void> {
  const { error } = await b2bDb().from('b2b_accounts').update({ wordmark: png, updated_at: new Date().toISOString() }).eq('id', accountId);
  if (error) throw error;
}
