import { regionOf } from './regions';
import { startCities } from './start-cities';

/**
 * Search for the /trips list.
 *
 * Trips are typed by hand ("Himanchal", "MCLEODGANJ") and visitors type their
 * own way ("mcleod ganj", "kasol manali", "trips from delhi"), so this matches
 * word by word in any order, treats common spellings as the same, and knows
 * which state a trip is in. If nothing matches, it tries again allowing a typo.
 */

export interface SearchableTrip {
  title: string;
  destination: string;
  description?: string | null;
  short_description?: string | null;
  pickup_points?: (string | null)[] | null;
}

const NOT_LETTERS = new RegExp('[^\\p{L}\\p{M}\\p{N}]+', 'gu');

function plain(text: string): string {
  return text
    .toLowerCase()
    .replace(NOT_LETTERS, ' ')
    .replace(/himanchal/g, 'himachal')
    .replace(/uttrakhand|uttaranchal/g, 'uttarakhand')
    .trim();
}

/** Words that say nothing about which trip: "trips in himachal" means "himachal". */
const FILLER = new Set(['trip', 'trips', 'tour', 'tours', 'package', 'packages', 'to', 'in', 'from', 'for', 'the', 'and', 'of', 'near', 'se']);

export interface TripSearchIndex {
  names: string;        // title, places and state — matched anywhere in a word
  nameWords: string[];  // the same as separate words, without pickup points, for typos
  text: string;         // descriptions — matched from the start of a word only
}

export function indexTrip(trip: SearchableTrip): TripSearchIndex {
  const places = plain([trip.title, trip.destination, regionOf(trip.destination, trip.title)].filter(Boolean).join(' '));
  const pickups = (trip.pickup_points || []).filter(Boolean) as string[];
  return {
    names: `${places} ${plain([...pickups, ...startCities(pickups)].join(' '))}`,
    nameWords: Array.from(new Set(places.split(' '))),
    text: ` ${plain(`${trip.short_description || ''} ${trip.description || ''}`)}`,
  };
}

/** Can `a` become `b` with at most `max` letters added, dropped or changed? */
function within(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length] <= max;
}

function similar(word: string, names: string[]): boolean {
  if (word.length < 5) return false; // too short to guess
  const max = word.length >= 9 ? 2 : 1;
  return names.some((n) => n.length >= 5 && n[0] === word[0] && within(word, n, max));
}

/** Which of these trips match? `null` means nothing was searched, so show everything. */
export function searchTrips<K>(query: string, index: Map<K, TripSearchIndex>): Set<K> | null {
  if (!query.trim()) return null;
  const all = plain(query).split(' ').filter(Boolean);
  if (!all.length) return new Set(); // only symbols
  const words = all.filter((w) => !FILLER.has(w));
  if (!words.length) return null; // just "trips" or "tour packages"

  const pick = (test: (t: TripSearchIndex) => boolean) => {
    const found = new Set<K>();
    index.forEach((t, key) => { if (test(t)) found.add(key); });
    return found;
  };
  const exact = (t: TripSearchIndex, w: string) => t.names.includes(w) || t.text.includes(` ${w}`);

  const found = pick((t) => words.every((w) => exact(t, w)));
  if (found.size) return found;
  const joined = words.join(''); // "mcleod gunj" → "mcleodgunj"
  return pick((t) => similar(joined, t.nameWords) || words.every((w) => exact(t, w) || similar(w, t.nameWords)));
}
