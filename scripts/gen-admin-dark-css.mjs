/**
 * Builds app/admin/admin-dark.css — the admin panel's dark theme.
 *
 * The admin UI is written with light Tailwind colours (bg-white, text-slate-900,
 * bg-purple-50 …). Rather than adding `dark:` to thousands of class names, this
 * script scans the admin source for every colour utility it uses and writes a
 * dark equivalent, scoped to <html data-admin-theme="dark">.
 *
 *   npm run gen:admin-dark      (re-run after adding new colour classes)
 *
 * Neutrals (white / slate / gray …) become a dark slate scale, light tints
 * (purple-50, red-100 …) become translucent tints, and dark text shades
 * (text-red-700 …) become light ones. Saturated fills (bg-purple-600 …) stay.
 */
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(join(process.cwd(), 'package.json'));
const tw = require('tailwindcss/colors');

const ROOT = process.cwd();
const SCAN = ['app/admin', 'components/admin', 'components/ui/Skeleton.tsx', 'components/AddonIcon.tsx', 'components/BrandWordmark.tsx'];
const OUT = 'app/admin/admin-dark.css';
const SCOPE = 'html[data-admin-theme="dark"]';

/* ───────────── palette ───────────── */

const brandPurple = { 50: '#F8F6FF', 100: '#F3F0FF', 200: '#E9D5FF', 300: '#DDD6FE', 400: '#C4B5FD', 500: '#A78BFA', 600: '#8B5CF6', 700: '#7C3AED', 800: '#6D28D9', 900: '#5B21B6', 950: '#4C1D95' };
const NEUTRAL = ['slate', 'gray', 'zinc', 'neutral', 'stone'];
const COLORS = ['red', 'orange', 'amber', 'yellow', 'lime', 'green', 'emerald', 'teal', 'cyan', 'sky', 'blue', 'indigo', 'violet', 'purple', 'fuchsia', 'pink', 'rose', 'primary'];
const palette = (c) => (c === 'purple' || c === 'primary' ? { ...tw.violet, ...brandPurple } : tw[c]);

/* Dark surfaces */
const PAGE = '#0b1018';
const SURFACE = '#121822';

const N_BG = { white: SURFACE, 50: '#171e29', 100: '#1c2430', 200: '#263040', 300: '#334055', 400: '#4a566c', 800: '#2f3a4d', 900: '#2b3546', 950: '#252e3d' };
const N_TEXT = { black: '#eef2f7', 950: '#f3f6fa', 900: '#eef2f7', 800: '#e1e7ef', 700: '#cdd5e0', 600: '#b0bac8', 500: '#949eaf', 400: '#7c8799', 300: '#5a6579', 200: '#3f495c', 100: '#2d3647', 50: '#232b39' };
const N_LINE = { white: '#222b3a', 50: '#1b222e', 100: '#1f2734', 200: '#273142', 300: '#354055', 400: '#4b576d', 500: '#5f6b80', 600: '#8a94a6', 700: '#cdd5e0', 800: '#cdd5e0', 900: '#cdd5e0', 950: '#cdd5e0' };
const TINT_BG = { 50: 0.1, 100: 0.16, 200: 0.24, 300: 0.34 };
const TINT_LINE = { 50: 0.14, 100: 0.2, 200: 0.28, 300: 0.4, 400: 0.55 };
const TEXT_LIGHTEN = { 950: 200, 900: 200, 800: 200, 700: 300, 600: 400 };

/* ───────────── colour helpers ───────────── */

const hexRgb = (h) => {
  let s = h.replace('#', '');
  if (s.length === 3) s = s.split('').map((c) => c + c).join('');
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
};
const rgba = (hex, a) => (a >= 1 ? hex : `rgb(${hexRgb(hex).join(' ')} / ${+a.toFixed(3)})`);
const hsl = (hex) => {
  const [r, g, b] = hexRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
};

/** Original (light) value of a colour token, as hex. */
function original(color, shade) {
  if (color === 'white') return '#ffffff';
  if (color === 'black') return '#000000';
  if (color.startsWith('#')) return color;
  return palette(color)?.[shade] || null;
}

/** kind: 'bg' | 'text' | 'line'. Returns the dark value as [hex, alpha] or null to leave it alone. */
function darken(kind, color, shade) {
  // Arbitrary hex: judge by lightness.
  if (color.startsWith('#')) {
    const [h, s, l] = hsl(color);
    if (kind === 'bg') {
      if (l < 0.85) return null;
      if (s < 0.3) return [l > 0.95 ? '#171e29' : '#232b39', 1];
      return [hslHex(h, 0.8, 0.65), 0.14];
    }
    if (kind === 'text') {
      if (l < 0.3) return ['#eef2f7', 1];
      if (l < 0.7 && s > 0.3) return [hslHex(h, Math.min(s, 0.85), 0.76), 1];
      // Mid greys (secondary text) would vanish on a dark surface: lift them.
      if (l < 0.42) return [N_TEXT[600], 1];
      if (l < 0.6) return [N_TEXT[500], 1];
      return null;
    }
    if (l < 0.8) return null;
    return s < 0.3 ? ['#273142', 1] : [hslHex(h, 0.7, 0.6), 0.3];
  }
  if (color === 'black') return kind === 'text' ? [N_TEXT.black, 1] : null;
  if (color === 'white') return kind === 'bg' ? [N_BG.white, 1] : kind === 'line' ? [N_LINE.white, 1] : null;

  if (NEUTRAL.includes(color)) {
    const v = (kind === 'bg' ? N_BG : kind === 'text' ? N_TEXT : N_LINE)[shade];
    return v ? [v, 1] : null;
  }
  if (!COLORS.includes(color)) return null;
  const p = palette(color);
  const base = color === 'purple' || color === 'primary' ? p[600] : p[500];
  if (kind === 'bg') return TINT_BG[shade] ? [base, TINT_BG[shade]] : null;
  if (kind === 'line') return TINT_LINE[shade] ? [base, TINT_LINE[shade]] : null;
  const to = TEXT_LIGHTEN[shade];
  return to ? [(color === 'purple' || color === 'primary' ? tw.violet : p)[to], 1] : null;
}

function hslHex(h, s, l) {
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
  return '#' + [f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, '0')).join('');
}

/* ───────────── utilities ───────────── */

const GRAD_FROM = (v) => `--tw-gradient-from: ${v} var(--tw-gradient-from-position)`;
const UTIL = {
  bg: { kind: 'bg', decl: (v) => `background-color: ${v}` },
  text: { kind: 'text', decl: (v) => `color: ${v}` },
  border: { kind: 'line', decl: (v) => `border-color: ${v}` },
  'border-t': { kind: 'line', decl: (v) => `border-top-color: ${v}` },
  'border-b': { kind: 'line', decl: (v) => `border-bottom-color: ${v}` },
  'border-l': { kind: 'line', decl: (v) => `border-left-color: ${v}` },
  'border-r': { kind: 'line', decl: (v) => `border-right-color: ${v}` },
  'border-x': { kind: 'line', decl: (v) => `border-left-color: ${v}; border-right-color: ${v}` },
  'border-y': { kind: 'line', decl: (v) => `border-top-color: ${v}; border-bottom-color: ${v}` },
  divide: { kind: 'line', decl: (v) => `border-color: ${v}`, suffix: ' > :not([hidden]) ~ :not([hidden])' },
  ring: { kind: 'line', decl: (v) => `--tw-ring-color: ${v}` },
  'ring-offset': { kind: 'bg', decl: (v) => `--tw-ring-offset-color: ${v}` },
  outline: { kind: 'line', decl: (v) => `outline-color: ${v}` },
  from: { kind: 'bg', decl: GRAD_FROM },
  via: { kind: 'bg', decl: (v) => `--tw-gradient-stops: var(--tw-gradient-from), ${v} var(--tw-gradient-via-position), var(--tw-gradient-to)` },
  to: { kind: 'bg', decl: (v) => `--tw-gradient-to: ${v} var(--tw-gradient-to-position)` },
};

const PSEUDO = {
  hover: ':hover', focus: ':focus', 'focus-visible': ':focus-visible', 'focus-within': ':focus-within',
  active: ':active', disabled: ':disabled', 'group-hover': 'GROUP', placeholder: '::placeholder',
};
const MEDIA = { sm: 640, md: 768, lg: 1024, xl: 1280, '2xl': 1536 };

const TOKEN = new RegExp(
  String.raw`^((?:(?:[a-z0-9-]+|\[&[^\]\s]+\]):)*)(${Object.keys(UTIL).sort((a, b) => b.length - a.length).join('|')})-` +
    String.raw`(white|black|(?:${[...NEUTRAL, ...COLORS].join('|')})-(?:50|[1-9]00|950)|\[#[0-9a-fA-F]{3,6}\])(?:/(\d{1,3}))?$`,
);

const esc = (s) => s.replace(/([^a-zA-Z0-9_-])/g, '\\$1');

function ruleFor(cls) {
  const m = TOKEN.exec(cls);
  if (!m) return null;
  const [, variantStr, util, colorTok, alphaStr] = m;
  const variants = variantStr ? variantStr.match(/(\[[^\]]+\]|[a-z0-9-]+):/g).map((v) => v.slice(0, -1)) : [];
  let media = null, pseudo = '', group = false, arbitrary = null;
  for (const v of variants) {
    if (v.startsWith('[&')) arbitrary = v.slice(1, -1).replace(/_/g, ' '); // [&>*] → "&>*"
    else if (MEDIA[v]) media = MEDIA[v];
    else if (PSEUDO[v] === 'GROUP') group = true;
    else if (PSEUDO[v]) pseudo += PSEUDO[v];
    else return null; // dark:, data-[…], peer- … not handled
  }
  let color, shade;
  if (colorTok.startsWith('[')) color = colorTok.slice(1, -1).toLowerCase();
  else if (colorTok === 'white' || colorTok === 'black') color = colorTok;
  else [color, shade] = [colorTok.slice(0, colorTok.lastIndexOf('-')), +colorTok.slice(colorTok.lastIndexOf('-') + 1)];

  const u = UTIL[util];
  const alpha = alphaStr ? +alphaStr / 100 : 1;
  const d = darken(u.kind, color, shade);
  let value;
  if (d) value = rgba(d[0], d[1] * alpha);
  else if (variants.length) {
    // A state variant must still beat the dark base rule on the same element.
    const o = original(color, shade);
    if (!o) return null;
    value = rgba(o, alpha);
  } else return null;

  const self = `.${esc(cls)}${pseudo}`;
  const sel = `${SCOPE} ${group ? '.group:hover ' : ''}${arbitrary ? arbitrary.replace('&', self) : self}${u.suffix || ''}`;
  const rule = `${sel} { ${u.decl(value)} }`;
  return { rule, media, weight: variants.filter((v) => !MEDIA[v]).length };
}

/* ───────────── scan ───────────── */

function walk(p, out) {
  const full = join(ROOT, p);
  if (statSync(full).isDirectory()) readdirSync(full).forEach((f) => walk(join(p, f), out));
  else if (['.ts', '.tsx'].includes(extname(p))) out.push(full);
  return out;
}

const tokens = new Set();
for (const f of SCAN.flatMap((p) => walk(p, []))) {
  for (const t of readFileSync(f, 'utf8').split(/[\s"'`{}(),;=?]+/)) if (t.includes('-')) tokens.add(t.replace(/^!/, ''));
}
// Plain neutrals/tints, so newly written classes mostly work without regenerating.
for (const c of [...NEUTRAL, ...COLORS]) for (const s of [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]) for (const u of ['bg', 'text', 'border']) tokens.add(`${u}-${c}-${s}`);
['bg-white', 'text-black', 'border-white'].forEach((t) => tokens.add(t));

const rules = [...tokens].sort().map(ruleFor).filter(Boolean);
// Base rules first, then state variants, then responsive ones — so later wins at equal specificity.
rules.sort((a, b) => (a.media || 0) - (b.media || 0) || a.weight - b.weight);

let css = `/* Generated by scripts/gen-admin-dark-css.mjs — do not edit by hand. */\n\n`;
css += `${SCOPE} { color-scheme: dark; }\n`;
css += `${SCOPE} body { background: ${PAGE}; }\n`;
css += `${SCOPE} body .gk-admin { background-color: ${PAGE}; color: ${N_TEXT[900]}; }\n`;
css += `${SCOPE} .sk { background-color: rgb(255 255 255 / 0.07); }\n`;
css += `${SCOPE} .sk::after { background: linear-gradient(90deg, transparent, rgb(255 255 255 / 0.06), transparent); }\n`;
css += `${SCOPE} .sk-soft { background-color: rgb(255 255 255 / 0.05); }\n`;
css += `${SCOPE} .sk-purple { background-color: rgb(139 92 246 / 0.16); }\n`;
css += `${SCOPE} ::selection { background: rgb(139 92 246 / 0.4); }\n`;
// The shared form classes of app/globals.css. :where() keeps them weak, so a page's own colours still win.
css += `${SCOPE} :where(.field) { border-color: ${N_LINE[300]}; background-color: ${SURFACE}; color: ${N_TEXT[900]}; }\n`;
css += `${SCOPE} :where(.field)::placeholder { color: ${N_TEXT[400]}; }\n`;
css += `${SCOPE} :where(.field):focus { border-color: #a78bfa; --tw-ring-color: rgb(167 139 250 / 0.24); }\n`;
css += `${SCOPE} :where(.field)[aria-invalid='true'] { border-color: #fb7185; background-color: rgb(244 63 94 / 0.08); --tw-ring-color: rgb(244 63 94 / 0.24); }\n`;
css += `${SCOPE} :where(.field-label) { color: ${N_TEXT[700]}; }\n`;
css += `${SCOPE} :where(.field-hint) { color: ${N_TEXT[500]}; }\n`;
css += `${SCOPE} :where(.field-error, .btn-danger) { color: #fda4af; }\n`;
css += `${SCOPE} :where(.btn-secondary) { border-color: ${N_LINE[300]}; background-color: ${SURFACE}; color: ${N_TEXT[700]}; }\n`;
css += `${SCOPE} :where(.btn-secondary):hover { border-color: ${N_LINE[400]}; background-color: ${N_BG[100]}; }\n`;
css += `${SCOPE} :where(.btn-ghost, .btn-add) { color: #c4b5fd; }\n`;
css += `${SCOPE} :where(.btn-ghost, .btn-add):hover { background-color: rgb(139 92 246 / 0.12); }\n`;
css += `${SCOPE} :where(.btn-add) { border-color: rgb(139 92 246 / 0.3); }\n`;
css += `${SCOPE} :where(.btn-danger):hover { background-color: rgb(244 63 94 / 0.12); }\n`;

let open = null;
for (const r of rules) {
  if (r.media !== open) {
    if (open) css += '}\n';
    if (r.media) css += `@media (min-width: ${r.media}px) {\n`;
    open = r.media;
  }
  css += (open ? '  ' : '') + r.rule + '\n';
}
if (open) css += '}\n';

writeFileSync(join(ROOT, OUT), css);
console.log(`${OUT}: ${rules.length} rules from ${tokens.size} tokens`);
