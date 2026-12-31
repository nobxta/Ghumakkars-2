/**
 * Turns an opened mail dark without taking its design away. Light paper becomes
 * dark and dark text becomes light; coloured banners, buttons and pictures stay
 * as the sender made them. It works on what the browser really shows, so it does
 * not matter how the mail sets its colours. Running it twice changes nothing.
 */

type Rgb = [number, number, number];
interface Colour { rgb: Rgb; a: number }
/** What lies behind an element: before, and now. null = a picture, so nobody knows. */
interface Ground { was: Rgb; now: Rgb }

// The same colours as mail-theme.css, so a white mail melts into the page.
const CARD: Rgb = [18, 24, 34], SUNK: Rgb = [13, 19, 28], RAISED: Rgb = [34, 43, 57], LINE: Rgb = [42, 53, 71], EDGE: Rgb = [70, 82, 104];
const WHITE: Rgb = [255, 255, 255];
/** From here on a colour counts as light paper. */
const LIGHT = 0.72;
const LIMIT = 12000;

const COLOUR = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)/g;

function read(value: string): Colour | null {
  COLOUR.lastIndex = 0;
  const m = COLOUR.exec(value);
  if (!m) return null;
  const a = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : Number(m[4]);
  return { rgb: [Number(m[1]), Number(m[2]), Number(m[3])], a };
}
const write = ([r, g, b]: Rgb, a = 1) => `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${a})`;
const mix = (top: Rgb, a: number, under: Rgb): Rgb => [0, 1, 2].map((i) => top[i] * a + under[i] * (1 - a)) as Rgb;

function hsl([r, g, b]: Rgb): [number, number, number] {
  const max = Math.max(r, g, b) / 255, min = Math.min(r, g, b) / 255, d = max - min, l = (max + min) / 2;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r / 255 ? ((g - b) / 255 / d + 6) % 6 : max === g / 255 ? (b - r) / 255 / d + 2 : (r - g) / 255 / d + 4;
  return [h * 60, s, l];
}
function rgb(h: number, s: number, l: number): Rgb {
  const f = (n: number) => { const k = (n + h / 30) % 12; return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
  return [f(0), f(8), f(4)];
}
const chroma = (c: Rgb) => (Math.max(...c) - Math.min(...c)) / 255;
const lightness = (c: Rgb) => (Math.max(...c) + Math.min(...c)) / 510;

function brightness(c: Rgb) {
  const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: Rgb, b: Rgb) {
  const x = brightness(a), y = brightness(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

function darkPaper(c: Rgb): Rgb {
  const l = lightness(c);
  if (l < LIGHT) return c;
  // A soft yellow or green box keeps its colour, only deep. The paler it was, the quieter it gets.
  const tone = chroma(c);
  if (tone >= 0.06) return rgb(hsl(c)[0], Math.min(tone * 2, 0.42), 0.1 + Math.min(tone, 0.2) * 0.35);
  return l >= 0.985 ? CARD : l >= 0.93 ? SUNK : RAISED;
}

function lightInk(c: Rgb, on: Rgb): Rgb {
  const [h, s, l] = hsl(c);
  let next = Math.max(l, 0.94 - 0.5 * Math.min(l, 0.7));
  // Pure greys get the slight blue of the page.
  const soft = chroma(c) < 0.06;
  let out = rgb(soft ? 215 : h, soft ? 0.16 : Math.min(s, 0.9), next);
  while (contrast(out, on) < 4.5 && next < 0.98) { next += 0.02; out = rgb(soft ? 215 : h, soft ? 0.16 : Math.min(s, 0.9), next); }
  return out;
}

/** Only for pictures inside the mail itself: the browser does not let us look into others. */
function inkOf(img: HTMLImageElement): { black: boolean; mean: Rgb } | null {
  if (!img.src.startsWith('data:') || !img.complete || !img.naturalWidth) return null;
  try {
    const c = document.createElement('canvas');
    c.width = 48; c.height = 24;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, 48, 24);
    const px = g.getImageData(0, 0, 48, 24).data;
    let sum = 0, grey = 0;
    const mean: Rgb = [0, 0, 0];
    for (let i = 0; i < px.length; i += 4) {
      const a = px[i + 3] / 255;
      sum += a;
      for (let k = 0; k < 3; k++) mean[k] += px[i + k] * a;
      if (Math.max(px[i], px[i + 1], px[i + 2]) < 95) grey += a;
    }
    if (!sum) return null;
    const out = mean.map((v) => v / sum) as Rgb;
    return { black: sum < 48 * 24 * 0.85 && grey / sum > 0.75 && chroma(out) < 0.2, mean: out };
  } catch { return null; }
}

const SIDES = ['top', 'right', 'bottom', 'left'] as const;

export function darkenMail(d: Document) {
  const view = d.defaultView;
  if (!view || !d.body) return;
  const all = [d.documentElement, d.body, ...Array.from(d.body.querySelectorAll<HTMLElement>('*'))].slice(0, LIMIT) as HTMLElement[];
  const grounds = new Map<Element, Ground | null>();
  const changes: [HTMLElement, string, string][] = [];

  // First everything is read, then everything is written: one layout instead of thousands.
  for (const el of all) {
    if (/^(style|script|head|meta|title|br|source)$/i.test(el.tagName)) continue;
    const style = view.getComputedStyle(el);
    const parent = el.parentElement ? grounds.get(el.parentElement) : { was: WHITE, now: CARD };
    let ground: Ground | null = parent === undefined ? { was: WHITE, now: CARD } : parent;

    const image = style.backgroundImage;
    const paper = read(style.backgroundColor);
    if (image.includes('url(')) ground = null; // text on a picture stays as it is
    else {
      if (paper && paper.a > 0.05) {
        const next = darkPaper(paper.rgb);
        if (next !== paper.rgb) changes.push([el, 'background-color', write(next, paper.a)]);
        ground = {
          was: mix(paper.rgb, paper.a, ground?.was || WHITE),
          now: mix(next, paper.a, ground?.now || CARD),
        };
      }
      if (image.includes('gradient(')) {
        const stops = Array.from(image.matchAll(COLOUR)).map((m) => read(m[0])!).filter((c) => c.a > 0.05);
        if (stops.length) {
          const middle = (list: Rgb[]) => [0, 1, 2].map((i) => list.reduce((n, c) => n + c[i], 0) / list.length) as Rgb;
          const light = stops.every((c) => lightness(c.rgb) >= LIGHT);
          if (light) changes.push([el, 'background-image', image.replace(COLOUR, (m) => { const c = read(m)!; return write(darkPaper(c.rgb), c.a); })]);
          const was = middle(stops.map((c) => c.rgb));
          ground = { was, now: light ? middle(stops.map((c) => darkPaper(c.rgb))) : was };
        }
      }
    }
    grounds.set(el, ground);

    // Lines belong to what is around the element, or to the element itself.
    for (const side of SIDES) {
      if (style.getPropertyValue(`border-${side}-style`) === 'none' || !parseFloat(style.getPropertyValue(`border-${side}-width`))) continue;
      const line = read(style.getPropertyValue(`border-${side}-color`));
      if (!line || line.a < 0.05) continue;
      const near = ground && ground.now !== ground.was && contrast(ground.now, ground.was) > 1.5;
      if (!near) continue;
      const l = lightness(line.rgb), grey = chroma(line.rgb) < 0.08;
      if (l > 0.7) changes.push([el, `border-${side}-color`, write(grey ? LINE : rgb(hsl(line.rgb)[0], 0.35, 0.34), line.a)]);
      else if (grey || l < 0.25) changes.push([el, `border-${side}-color`, write(EDGE, line.a)]);
    }

    const speaks = el.tagName === 'LI' || Array.from(el.childNodes).some((n) => n.nodeType === 3 && !!n.nodeValue?.trim());
    if (speaks && ground) {
      const ink = read(style.color);
      if (ink && ink.a > 0.05) {
        const seen = mix(ink.rgb, ink.a, ground.was);
        const before = contrast(seen, ground.was), after = contrast(mix(ink.rgb, ink.a, ground.now), ground.now);
        // Text the sender made invisible (the preview line many mails carry) stays invisible.
        if (before < 1.15) { if (after > 1.15) changes.push([el, 'color', write(ground.now)]); }
        else if (after < Math.min(before, 4.5) - 0.05) changes.push([el, 'color', write(lightInk(seen, ground.now))]);
      }
    }

    // A dark logo without a background would vanish. A black one turns white; one we cannot look into gets a thin light edge.
    if (el.tagName === 'IMG' && ground && contrast(ground.now, ground.was) > 1.5) {
      const img = el as HTMLImageElement;
      if (img.offsetHeight > 6 && img.offsetHeight <= 130 && img.offsetWidth <= 420 && !/\.jpe?g($|\?)|^data:image\/jpe?g/i.test(img.src)) {
        const ink = inkOf(img);
        if (ink?.black) changes.push([el, 'filter', 'invert(1) hue-rotate(180deg) brightness(.95)']);
        else if (!ink || contrast(ink.mean, ground.now) < 2) changes.push([el, 'filter', 'drop-shadow(0 0 .6px rgba(255,255,255,.9)) drop-shadow(0 0 .6px rgba(255,255,255,.6))']);
      }
    }
  }
  changes.forEach(([el, name, value]) => el.style.setProperty(name, value, 'important'));
}
