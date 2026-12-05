import { createHash, randomBytes } from 'crypto';

/**
 * "Sign in with Google" done by the website itself (OpenID Connect,
 * authorization-code flow with PKCE). Only needs GOOGLE_CLIENT_ID and
 * GOOGLE_CLIENT_SECRET in the environment — nothing is configured in Supabase.
 */

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

export const GOOGLE_FLOW_COOKIE = 'gk_google_flow';
export const GOOGLE_CALLBACK_PATH = '/api/auth/google/callback';

export type GoogleFlow = {
  state: string;
  verifier: string;
  nonce: string;
  next: string;
  ref: string;
};

export type GoogleProfile = {
  sub: string;
  email: string;
  name: string;
  givenName: string;
  familyName: string;
  picture: string | null;
};

export function googleConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

const b64url = (buf: Buffer) => buf.toString('base64url');

export function newGoogleFlow(next: string, ref: string): GoogleFlow {
  return {
    state: b64url(randomBytes(24)),
    verifier: b64url(randomBytes(48)),
    nonce: b64url(randomBytes(24)),
    next,
    ref,
  };
}

export function googleAuthUrl(clientId: string, redirectUri: string, flow: GoogleFlow): string {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state: flow.state,
    nonce: flow.nonce,
    code_challenge: b64url(createHash('sha256').update(flow.verifier).digest()),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });
  return `${AUTH_URL}?${params.toString()}`;
}

export function encodeFlow(flow: GoogleFlow): string {
  return Buffer.from(JSON.stringify(flow)).toString('base64url');
}

export function decodeFlow(raw: string | undefined): GoogleFlow | null {
  if (!raw) return null;
  try {
    const flow = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    if (typeof flow?.state === 'string' && typeof flow?.verifier === 'string' && typeof flow?.nonce === 'string') {
      return {
        state: flow.state,
        verifier: flow.verifier,
        nonce: flow.nonce,
        next: typeof flow.next === 'string' ? flow.next : '/',
        ref: typeof flow.ref === 'string' ? flow.ref : '',
      };
    }
  } catch {
    // fall through
  }
  return null;
}

/** Same-site path only (no open redirects), never back into /auth or /api. */
export function safeNextPath(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return '/';
  if (raw.startsWith('/auth/') || raw.startsWith('/api/')) return '/';
  return raw.slice(0, 500);
}

/**
 * Swap the one-time code for Google's ID token and read the user from it.
 * The token comes straight from Google's token endpoint over TLS, authenticated
 * with our client secret, so per OpenID Connect its claims can be trusted
 * after checking issuer, audience, expiry and nonce.
 */
export async function exchangeGoogleCode(
  code: string,
  redirectUri: string,
  flow: GoogleFlow,
): Promise<GoogleProfile> {
  const config = googleConfig();
  if (!config) throw new Error('Google sign-in is not configured');

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
      code_verifier: flow.verifier,
    }),
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || typeof data.id_token !== 'string') {
    throw new Error(`Google token exchange failed: ${data.error || res.status} ${data.error_description || ''}`.trim());
  }

  const parts = data.id_token.split('.');
  if (parts.length !== 3) throw new Error('Malformed Google ID token');
  const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));

  const now = Math.floor(Date.now() / 1000);
  if (!ISSUERS.includes(claims.iss)) throw new Error('Google ID token has wrong issuer');
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.includes(config.clientId)) throw new Error('Google ID token has wrong audience');
  if (typeof claims.exp !== 'number' || claims.exp < now - 60) throw new Error('Google ID token expired');
  if (claims.nonce !== flow.nonce) throw new Error('Google ID token nonce mismatch');
  if (typeof claims.email !== 'string' || !claims.email) throw new Error('Google account has no email');
  if (claims.email_verified !== true && claims.email_verified !== 'true') {
    throw new Error('Google email is not verified');
  }

  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  return {
    sub: str(claims.sub),
    email: claims.email.toLowerCase().trim(),
    name: str(claims.name),
    givenName: str(claims.given_name),
    familyName: str(claims.family_name),
    picture: str(claims.picture) || null,
  };
}
