import { getSiteUrl } from '@/lib/site-url';

/**
 * Origin to use when a route calls this same app. Behind the proxy
 * `request.nextUrl.origin` is "https://localhost:3000", but the app itself only
 * speaks http there, so https fails with ERR_SSL_WRONG_VERSION_NUMBER.
 */
export function internalOrigin(origin: string): string {
  return origin.replace(/^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(?=[:/]|$)/i, 'http://127.0.0.1').replace(/\/+$/, '');
}

/**
 * Fetch one of this app's own URLs from the server.
 *
 * Behind a reverse proxy (production: Cloudflare → the Node server) the
 * request's own origin often isn't reachable from the server itself, e.g.
 * it resolves to localhost on a port the app doesn't listen on. So try, in
 * order: an explicit INTERNAL_APP_URL, the app's loopback port, the public
 * site URL, and only then the request's origin. Works on Node and edge.
 */
export async function fetchSelf(path: string, requestOrigin: string, timeoutMs = 8000): Promise<Response | null> {
  const port = process.env.PORT || '3000';
  const bases = Array.from(
    new Set(
      [process.env.INTERNAL_APP_URL, `http://127.0.0.1:${port}`, getSiteUrl(), requestOrigin]
        .filter((b): b is string => !!b)
        .map((b) => b.replace(/\/+$/, '')),
    ),
  );

  for (const base of bases) {
    try {
      // Loopback either answers at once or refuses at once; don't let a
      // wrong guess eat the time budget of the next candidate.
      const ms = base.includes('127.0.0.1') ? Math.min(timeoutMs, 4000) : timeoutMs;
      const res = await fetch(`${base}${path}`, { signal: AbortSignal.timeout(ms), cache: 'no-store' });
      if (res.ok) return res;
    } catch {
      // try the next base
    }
  }
  return null;
}
