// Catches common email typos on the signup form ("gmial.com", "gmail.con",
// "name.gmail.com@gmail.com") and suggests a fix, so the OTP doesn't go to an
// inbox that doesn't exist. Suggestion only — the user can keep what they typed.

const PROVIDERS = [
  'gmail.com',
  'yahoo.com',
  'yahoo.in',
  'yahoo.co.in',
  'hotmail.com',
  'outlook.com',
  'live.com',
  'icloud.com',
  'rediffmail.com',
  'protonmail.com',
  'proton.me',
];

// Real domains that sit close to the ones above — never "correct" these.
const REAL_LOOKALIKES = new Set([
  'mail.com', 'ymail.com', 'email.com', 'gmx.com', 'gmx.net', 'aol.com', 'msn.com',
  'me.com', 'mac.com', 'zoho.com', 'live.in', 'outlook.in', 'hotmail.in',
  'hotmail.co.uk', 'yahoo.co.uk', 'googlemail.com', 'pm.me',
]);

const PROVIDER_NAMES = Array.from(new Set(PROVIDERS.map((d) => d.split('.')[0])));

function distance(a: string, b: string): number {
  // Damerau-Levenshtein (optimal string alignment), so "gmali" → "gmail" is 1.
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
  );
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[a.length][b.length];
}

function closest(value: string, options: string[], maxDistance: number): string | null {
  let best: string | null = null;
  let bestD = maxDistance + 1;
  for (const o of options) {
    const dd = distance(value, o);
    if (dd < bestD) {
      best = o;
      bestD = dd;
    }
  }
  return bestD <= maxDistance ? best : null;
}

function fixDomain(domain: string): string {
  if (PROVIDERS.includes(domain) || REAL_LOOKALIKES.has(domain)) return domain;
  // Whole-domain match first ("gmial.com", "gmail.con", "gmailcom", "hotmial.com").
  const whole = closest(domain, PROVIDERS, 2);
  if (whole) return whole;
  // Provider name right, ending wrong ("gmail.co", "gmail.cm", "gmail.com.com").
  const name = domain.split('.')[0];
  const provider = closest(name, PROVIDER_NAMES, 1);
  if (provider) {
    const match = PROVIDERS.find((d) => d.startsWith(provider + '.'));
    if (match && name.length >= 4) return match;
  }
  return domain;
}

/** Returns a corrected address when the input looks like a typo, else null. */
export function suggestEmailFix(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  const at = email.lastIndexOf('@');
  if (at <= 0 || at === email.length - 1) return null;

  let local = email.slice(0, at);
  const domain = fixDomain(email.slice(at + 1));

  // Provider typed into the local part too: "name.gmail.com@gmail.com",
  // "name1234gmali.com@gmail.com" → "name@gmail.com" / "name1234@gmail.com".
  const tail = local.match(/^(.*?)[._-]?([a-z]+)\.(com|in|co\.in|net|me)$/);
  if (tail && tail[1].length >= 2 && closest(tail[2], PROVIDER_NAMES, 1)) {
    local = tail[1].replace(/[._-]+$/, '');
  }

  const fixed = `${local}@${domain}`;
  return fixed !== email ? fixed : null;
}
