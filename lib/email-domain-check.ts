import { promises as dns } from 'dns';

// Checks that an email's domain can actually receive mail (has MX records, or
// at least an address record). Catches typos on ANY domain — custom company
// and college domains included — that the client-side typo list can't know.
// Fails open: if DNS is slow or errors oddly we say 'unknown' and let it through.

export type DomainStatus = 'ok' | 'no_mail' | 'unknown';

const TIMEOUT_MS = 3000;
const cache = new Map<string, { status: DomainStatus; at: number }>();
const CACHE_MS = 60 * 60 * 1000;

const NOT_FOUND = new Set(['ENOTFOUND', 'ENODATA', 'NXDOMAIN']);

function withTimeout<T>(p: Promise<T>): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) => setTimeout(() => reject(Object.assign(new Error('timeout'), { code: 'ETIMEOUT' })), TIMEOUT_MS)),
  ]);
}

async function hasAddress(domain: string): Promise<boolean | null> {
  try {
    const a = await withTimeout(dns.resolve4(domain));
    if (a.length) return true;
  } catch (e: any) {
    if (!NOT_FOUND.has(e?.code)) return null;
  }
  try {
    const aaaa = await withTimeout(dns.resolve6(domain));
    return aaaa.length > 0;
  } catch (e: any) {
    return NOT_FOUND.has(e?.code) ? false : null;
  }
}

export async function checkMailDomain(rawDomain: string): Promise<DomainStatus> {
  const domain = rawDomain.trim().toLowerCase().replace(/\.$/, '');
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain)) return 'no_mail';

  const hit = cache.get(domain);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.status;

  let status: DomainStatus;
  try {
    const mx = await withTimeout(dns.resolveMx(domain));
    // A "null MX" (single record pointing at ".") means the domain takes no mail.
    const real = mx.filter((r) => r.exchange && r.exchange !== '.');
    status = real.length ? 'ok' : mx.length ? 'no_mail' : 'unknown';
  } catch (e: any) {
    if (NOT_FOUND.has(e?.code)) {
      // No MX: mail falls back to the domain's own address record (RFC 5321).
      const addr = await hasAddress(domain);
      status = addr === true ? 'ok' : addr === false ? 'no_mail' : 'unknown';
    } else {
      status = 'unknown';
    }
  }

  if (status !== 'unknown') cache.set(domain, { status, at: Date.now() });
  return status;
}

export function noMailMessage(domain: string): string {
  return `"${domain}" can't receive email. Please check the part after the @.`;
}
