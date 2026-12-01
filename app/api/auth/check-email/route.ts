import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit } from '@/lib/rate-limit';
import { checkMailDomain, noMailMessage } from '@/lib/email-domain-check';

export const runtime = 'nodejs';

// Live check for the signup form: does this email's domain receive mail?
// Returns { status: 'ok' | 'no_mail' | 'unknown', message }.
export async function POST(request: NextRequest) {
  const limit = checkRateLimit(request, 'checkEmail', 60);
  if (limit.ok === false) return NextResponse.json({ status: 'unknown' });

  let email = '';
  try {
    ({ email } = await request.json());
  } catch {
    /* fall through */
  }
  if (typeof email !== 'string' || !email.includes('@')) {
    return NextResponse.json({ status: 'unknown' });
  }

  const normalized = email.trim().toLowerCase();
  const domain = normalized.slice(normalized.lastIndexOf('@') + 1);
  const status = await checkMailDomain(domain);

  return NextResponse.json({
    status,
    message: status === 'no_mail' ? noMailMessage(domain) : null,
  });
}
