/**
 * Which part of India a trip is in, worked out from its destination and title.
 *
 * Trip destinations are typed by hand ("Manali, Himanchal Pradesh, India",
 * "Spiti Valley, Himanchal, In", "Uttarakhand, India"), so we match on known
 * place names and common spellings rather than on the exact text. Used for the
 * region chips on /trips and for "More trips nearby" on a trip page.
 */

const REGIONS: { name: string; words: string[] }[] = [
  {
    name: 'Himachal Pradesh',
    words: ['himachal', 'himanchal', 'manali', 'kasol', 'spiti', 'jibhi', 'tirthan', 'dharamshala', 'dharamsala', 'mcleodganj',
      'mcleod', 'triund', 'kullu', 'shimla', 'kasauli', 'dalhousie', 'bir billing', 'sissu', 'kheerganga', 'kinnaur', 'chitkul',
      'sangla', 'kaza', 'parvati', 'malana', 'tosh', 'solang', 'rohtang', 'chamba', 'barot'],
  },
  {
    name: 'Uttarakhand',
    words: ['uttarakhand', 'uttrakhand', 'uttaranchal', 'rishikesh', 'kedarnath', 'badrinath', 'chopta', 'tungnath', 'mussoorie',
      'nainital', 'auli', 'haridwar', 'dehradun', 'kedarkantha', 'valley of flowers', 'jim corbett', 'corbett', 'lansdowne',
      'kanatal', 'dhanaulti', 'har ki dun', 'yamunotri', 'gangotri', 'char dham', 'munsiyari', 'almora', 'ranikhet', 'binsar'],
  },
  {
    name: 'Kashmir & Ladakh',
    words: ['kashmir', 'srinagar', 'gulmarg', 'pahalgam', 'sonamarg', 'ladakh', 'leh', 'nubra', 'pangong', 'zanskar', 'jammu'],
  },
  {
    name: 'Rajasthan',
    words: ['rajasthan', 'udaipur', 'jaipur', 'jaisalmer', 'jodhpur', 'pushkar', 'mount abu', 'bikaner', 'ranthambore', 'chittorgarh'],
  },
  { name: 'Goa', words: ['goa'] },
  {
    name: 'Kerala',
    words: ['kerala', 'munnar', 'alleppey', 'alappuzha', 'kochi', 'cochin', 'varkala', 'wayanad', 'thekkady', 'kovalam'],
  },
  {
    name: 'Karnataka',
    words: ['karnataka', 'coorg', 'gokarna', 'hampi', 'chikmagalur', 'bangalore', 'bengaluru', 'mysore', 'kudremukh'],
  },
  {
    name: 'North East',
    words: ['meghalaya', 'shillong', 'cherrapunji', 'dawki', 'sikkim', 'gangtok', 'arunachal', 'tawang', 'assam', 'kaziranga',
      'nagaland', 'darjeeling'],
  },
  { name: 'Punjab', words: ['punjab', 'amritsar'] },
  { name: 'Uttar Pradesh', words: ['varanasi', 'banaras', 'agra', 'ayodhya', 'mathura', 'vrindavan', 'uttar pradesh'] },
  { name: 'Maharashtra', words: ['maharashtra', 'lonavala', 'mahabaleshwar', 'mumbai', 'pune', 'kalsubai', 'harishchandragad'] },
  { name: 'Andaman', words: ['andaman', 'havelock', 'port blair', 'neil island'] },
];

/** Region name for a trip, or null when we can't tell. */
export function regionOf(destination?: string | null, title?: string | null): string | null {
  const dest = ` ${(destination || '').toLowerCase()} `;
  // Destination first (it is the most reliable), then the title as a fallback.
  for (const text of [dest, ` ${(title || '').toLowerCase()} `]) {
    for (const r of REGIONS) {
      if (r.words.some((w) => text.includes(w))) return r.name;
    }
  }
  return null;
}

/** "Manali, Himachal Pradesh, India" → "Manali". */
export function placeOf(destination?: string | null): string {
  return (destination || '').split(',')[0].trim();
}

/** Region when known, else the first part of the destination — what a chip should say. */
export function areaOf(destination?: string | null, title?: string | null): string {
  return regionOf(destination, title) || placeOf(destination);
}

/** Regions people usually combine or consider together — used to fill "Trips nearby". */
const NEIGHBOURS: Record<string, string[]> = {
  'Himachal Pradesh': ['Uttarakhand', 'Kashmir & Ladakh', 'Punjab'],
  'Uttarakhand': ['Himachal Pradesh', 'Uttar Pradesh'],
  'Kashmir & Ladakh': ['Himachal Pradesh', 'Punjab'],
  'Punjab': ['Himachal Pradesh', 'Kashmir & Ladakh', 'Rajasthan'],
  'Uttar Pradesh': ['Uttarakhand', 'Rajasthan'],
  'Rajasthan': ['Punjab', 'Uttar Pradesh', 'Maharashtra'],
  'Goa': ['Karnataka', 'Maharashtra', 'Kerala'],
  'Karnataka': ['Goa', 'Kerala', 'Maharashtra'],
  'Kerala': ['Karnataka', 'Goa'],
  'Maharashtra': ['Goa', 'Karnataka', 'Rajasthan'],
  'North East': [],
  'Andaman': [],
};

export function neighboursOf(region: string | null): string[] {
  return region ? NEIGHBOURS[region] || [] : [];
}

/**
 * Tidy place line for a card: "Spiti Valley, Himanchal, In" → "Spiti Valley, Himachal Pradesh",
 * "Uttarakhand, India" → "Uttarakhand". Only changes what is shown, never the stored text.
 */
export function placeLine(destination?: string | null, title?: string | null): string {
  const place = placeOf(destination);
  const region = regionOf(destination, title);
  if (!region) return (destination || '').replace(/,\s*(india|in)\s*$/i, '').trim();
  if (!place || regionOf(place) === region && place.toLowerCase().replace(/\s+/g, '') === region.toLowerCase().replace(/\s+/g, '')) return region;
  // "Himachal Pradesh, India" / "Himanchal" etc. — the place itself is the state.
  if (/^(himachal|himanchal|uttarakhand|uttrakhand|rajasthan|goa|kerala|kashmir|ladakh|punjab)\b/i.test(place)) return region;
  return `${place}, ${region}`;
}

/** "JIBHI & TIRTHAN VALLEY 2D/3N TRIP" → "Jibhi & Tirthan Valley 2D/3N Trip". Mixed-case titles are left alone. */
export function tidyTitle(title?: string | null): string {
  const t = (title || '').trim().replace(/\s+/g, ' ');
  const letters = t.replace(/[^a-z]/gi, '');
  if (!letters || letters !== letters.toUpperCase()) return t;
  return t.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase())
    // keep short codes like 2D/3N, 4N, 5D upper-case
    .replace(/\b(\d+)([dn])\b/gi, (_, n, x) => `${n}${x.toUpperCase()}`);
}

/**
 * One duration format for every card: "8N 9D" / "3 Night / 4 Days" / "4N 5D" → "9D / 8N";
 * "6D/5N And 5D/4N" → "5–6 days". Falls back to duration_days.
 */
export function durationLabel(text?: string | null, days?: number | null): string {
  const s = (text || '').toLowerCase();
  const ds = Array.from(s.matchAll(/(\d+)\s*(?:d\b|days?\b)/g)).map((m) => Number(m[1]));
  const ns = Array.from(s.matchAll(/(\d+)\s*(?:n\b|nights?\b)/g)).map((m) => Number(m[1]));
  const uniq = Array.from(new Set(ds)).sort((a, b) => a - b);
  if (uniq.length > 1) return `${uniq[0]}–${uniq[uniq.length - 1]} days`;
  if (uniq.length === 1) return ns.length ? `${uniq[0]}D / ${ns[0]}N` : `${uniq[0]} ${uniq[0] === 1 ? 'day' : 'days'}`;
  if (ns.length) return `${ns[0] + 1}D / ${ns[0]}N`;
  if (days) return `${days} ${days === 1 ? 'day' : 'days'}`;
  return (text || '').trim();
}

/** Shortest and longest trip length in days, from the duration text ("6D/5N And 5D/4N" → 5–6) or duration_days. */
export function daysRange(text?: string | null, days?: number | null): { min: number; max: number } | null {
  const s = (text || '').toLowerCase();
  let ds = Array.from(s.matchAll(/(\d+)\s*(?:d\b|days?\b)/g)).map((m) => Number(m[1]));
  if (!ds.length) ds = Array.from(s.matchAll(/(\d+)\s*(?:n\b|nights?\b)/g)).map((m) => Number(m[1]) + 1);
  if (!ds.length && days) ds = [days];
  if (!ds.length) return null;
  return { min: Math.min(...ds), max: Math.max(...ds) };
}
