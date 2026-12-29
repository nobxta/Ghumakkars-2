import { durationLabel } from './regions';

/**
 * Makes text typed by different people look like one hand wrote it: no emojis,
 * Markdown stars, shouting capitals or "DAY 02 –" in front of a day's title.
 * Only changes what is shown, never the stored text.
 */

const EMOJI = new RegExp('\\p{Extended_Pictographic}|[\\u{FE0F}\\u{200D}\\u{20E3}\\u{1F3FB}-\\u{1F3FF}]', 'gu');
const SMALL = new Set(['a', 'an', 'and', 'as', 'at', 'by', 'for', 'from', 'in', 'of', 'on', 'or', 'per', 'the', 'to', 'via', 'with']);
const SHORT_NAMES = new Set(['ac', 'atv', 'dj', 'gla', 'tv', 'upi', 'wifi']);

export function plain(text?: string | null): string {
  return (text || '')
    .replace(/\r/g, '')
    .replace(EMOJI, '')
    .replace(/\*\*|__/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** "DELHI TO SHIMLA" → "Delhi to Shimla". Text that isn't all capitals is left alone. */
export function calmCaps(text: string): string {
  const letters = text.replace(/[^a-z]/gi, '');
  if (letters.length < 4 || letters !== letters.toUpperCase()) return text;
  let first = true;
  return text.toLowerCase().replace(/[a-z][a-z']*/g, (word) => {
    const start = first;
    first = false;
    if (SHORT_NAMES.has(word)) return word.toUpperCase();
    return !start && SMALL.has(word) ? word : word[0].toUpperCase() + word.slice(1);
  }).replace(/\b\d+[dn]\b/gi, (m) => m.toUpperCase());
}

/** One line of a list: no bullet in front, no full stop at the end. */
export function listItem(text?: string | null): string {
  const t = calmCaps(plain(text)
    .replace(/\n+/g, ' ')
    .replace(/^[\s\-–—•·✓✔✗✘×>*]+/, '')
    .replace(/\s*:-\s*/g, ': ')
    .replace(/\(\s+/g, '(').replace(/\s+\)/g, ')')
    .replace(/(etc\.)$|([^.])\.$/i, '$1$2')
    .trim());
  return t ? t[0].toUpperCase() + t.slice(1) : '';
}

export function listItems(items?: (string | null)[] | null): string[] {
  return Array.isArray(items) ? items.map(listItem).filter(Boolean) : [];
}

/** "DAY 02 – MCLEODGANJ EXPLORATION | SIGHTSEEING" → "Mcleodganj Exploration – Sightseeing". Empty when nothing is left. */
export function dayTitle(title?: string | null): string {
  return listItem(plain(title)
    .replace(/^day\s*\d+\s*[|:–—-]*\s*/i, '')
    .replace(/\s*\|\s*/g, ' – ')
    .replace(/\s*[•·]\s*/g, ', '));
}

const SLOGAN = /^ghumakkars\s*[–—-]\s*adventures beyond limits[.!]*$/i;
const MEALS = /^(?:meals?:?\s*)?((?:breakfast|lunch|dinner)(?:(?:\s*(?:,|&|\+|\band\b)\s*)(?:breakfast|lunch|dinner))*)$/i;

/** A day's text: whole paragraphs, or points when it was typed line by line. */
export function dayText(description?: string | null, activities?: (string | null)[] | null): { text: string[]; points: string[]; meals: string } {
  const lines = plain(description).split('\n').filter((l) => l && !SLOGAN.test(l));
  const typedAsList = lines.length > 1 && lines.reduce((n, l) => n + l.length, 0) / lines.length < 150;
  const points = typedAsList ? listItems(lines) : [];
  const extra = listItems(activities);
  // "Dinner" as the only activity is the meals of that day.
  const meals = extra.length === 1 ? MEALS.exec(extra[0])?.[1] || '' : '';
  const seen = new Set(points.map((p) => p.toLowerCase()));
  return {
    text: typedAsList ? [] : lines.map(calmCaps),
    points: [...points, ...(meals ? [] : extra.filter((a) => !seen.has(a.toLowerCase())))],
    meals: meals && meals[0].toUpperCase() + meals.slice(1).toLowerCase(),
  };
}

export type Block = { kind: 'text' | 'heading'; text: string } | { kind: 'list'; items: string[] };

/**
 * The description in blocks. Leaves out what the page already shows: heading
 * lines at the start (name and length), a "Trip highlights" list and the slogan.
 */
export function blocks(text?: string | null): Block[] {
  const isHeading = (l: string) => l.length < 100 && !/[.!?…,;]$/.test(l) && !/^[-•*]\s/.test(l);
  const lines = plain(text).split('\n').map(calmCaps)
    .filter((l) => l && !SLOGAN.test(l) && !/^\d+\s*(?:nights?|days?|n|d)\b.*\|/i.test(l));
  let from = 0;
  while (from < lines.length - 1 && isHeading(lines[from])) from++;

  const out: Block[] = [];
  let skipping = false;
  lines.slice(from).forEach((line) => {
    if (/^[-•*]\s/.test(line)) {
      if (skipping) return;
      const last = out[out.length - 1];
      if (last?.kind === 'list') last.items.push(listItem(line));
      else out.push({ kind: 'list', items: [listItem(line)] });
      return;
    }
    skipping = /^trip highlights?:?$/i.test(line);
    if (skipping) return;
    out.push({ kind: isHeading(line) ? 'heading' : 'text', text: line.replace(/:$/, '') });
  });
  return out;
}

/** "9 days, 8 nights", "5–6 days". */
export function lengthInWords(text?: string | null, days?: number | null): string {
  const label = durationLabel(text, days);
  const m = /^(\d+)D \/ (\d+)N$/.exec(label);
  if (!m) return label;
  return `${m[1]} ${m[1] === '1' ? 'day' : 'days'}, ${m[2]} ${m[2] === '1' ? 'night' : 'nights'}`;
}

/** Pickup points one by one: what to show, and the stored text the booking needs. Doubles and blanks are dropped. */
export function pickupPoints(points?: (string | null)[] | null): { value: string; label: string }[] {
  const seen = new Set<string>();
  return (Array.isArray(points) ? points : []).flatMap((value) => {
    const label = listItem(value).replace(/(\S)\(/g, '$1 (');
    if (!value || !label || seen.has(label.toLowerCase())) return [];
    seen.add(label.toLowerCase());
    return [{ value, label }];
  });
}
