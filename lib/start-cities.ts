/**
 * The cities a trip can be joined from, worked out from its pickup points.
 *
 * Pickup points are typed by hand ("DELHI", "Akshardham Metro Parking (Delhi)",
 * "Delhi ISBT (Kashmere Gate)", "GLA Univ Mathura"), which is right for a booking
 * but too long for a card. Known cities are picked out of the text; anything else
 * is shown as typed, without the part in brackets.
 */

const CITIES = [
  'Delhi', 'Gurgaon', 'Noida', 'Ghaziabad', 'Faridabad', 'Chandigarh', 'Mathura', 'Agra', 'Jaipur', 'Lucknow', 'Kanpur',
  'Haridwar', 'Rishikesh', 'Dehradun', 'Meerut', 'Aligarh', 'Panipat', 'Ambala', 'Amritsar', 'Ludhiana', 'Mumbai', 'Pune',
  'Ahmedabad', 'Bengaluru', 'Hyderabad', 'Kolkata', 'Indore', 'Bhopal', 'Gwalior', 'Udaipur', 'Shimla', 'Manali',
];
const OTHER_NAMES: Record<string, string> = { gurugram: 'Gurgaon', bangalore: 'Bengaluru', bombay: 'Mumbai' };

export function startCities(points?: (string | null)[] | null): string[] {
  const out = new Set<string>();
  (points || []).forEach((point) => {
    const text = (point || '').trim();
    if (!text) return;
    const words = text.toLowerCase().split(/[^a-z]+/);
    const city = CITIES.find((c) => words.includes(c.toLowerCase()))
      || OTHER_NAMES[words.find((w) => OTHER_NAMES[w]) || ''];
    out.add(city || text.replace(/\s*\([^)]*\)/g, '').trim() || text);
  });
  return Array.from(out);
}

/**
 * As many cities as fit on one card line: "Delhi", "Delhi, Gurgaon or Jaipur",
 * "Delhi, Chandigarh + 3 more". Empty when no pickup point is set.
 */
export function startCityLabel(points?: (string | null)[] | null, maxLetters = 28): string {
  const cities = startCities(points);
  if (cities.length <= 1) return cities[0] || '';
  const all = `${cities.slice(0, -1).join(', ')} or ${cities[cities.length - 1]}`;
  if (all.length <= maxLetters) return all;
  for (let n = cities.length - 1; n > 1; n--) {
    const some = `${cities.slice(0, n).join(', ')} + ${cities.length - n} more`;
    if (some.length <= maxLetters) return some;
  }
  return `${cities[0]} + ${cities.length - 1} more`;
}
