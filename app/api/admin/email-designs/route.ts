import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth-helpers';
import { sendSampleEmail } from '@/lib/email';
import { GROUPS, KINDS, designsOf, isKind } from '@/lib/emails/catalog';
import { getChoices, saveChoice } from '@/lib/emails/choices';
import { renderMail } from '@/lib/emails/render';
import { sampleMail, sampleTrip } from '@/lib/emails/samples';
import type { MailKind } from '@/lib/emails/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Exactly one address: a comma or bracket would let the mailer read it as several. */
const ONE_ADDRESS = /^[^\s@,;:<>()"]+@[^\s@,;:<>()"]+\.[^\s@,;:<>()"]+$/;
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** All automatic mails with their chosen designs. With ?kind=, every design of that mail drawn with sample data. */
export async function GET(request: NextRequest) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const kind = request.nextUrl.searchParams.get('kind');
  if (kind === null) {
    const { choices, problem } = await getChoices();
    return NextResponse.json({
      problem,
      me: auth.user.email ?? '',
      groups: GROUPS,
      kinds: (Object.keys(KINDS) as MailKind[]).map((id) => {
        const { name, when, group, themes } = KINDS[id];
        return { id, name, when, group, designs: Object.entries(themes).map(([design, t]) => ({ id: design, name: t.name, about: t.about })), chosen: choices[id] };
      }),
    });
  }
  if (!isKind(kind)) return bad('Unknown email.', 404);
  const { subject, content } = sampleMail(kind, await sampleTrip());
  return NextResponse.json({ subject, previews: Object.fromEntries(designsOf(kind).map((d) => [d, renderMail(kind, d, content)])) });
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const { kind, designs } = await request.json().catch(() => ({}));
  if (!isKind(kind)) return bad('Unknown email.');
  const picked = Array.isArray(designs) ? designsOf(kind).filter((d) => designs.includes(d)) : [];
  if (!picked.length) return bad('Pick at least one design.');
  try {
    await saveChoice(kind, picked);
  } catch (e) {
    return bad(`Not saved: ${e instanceof Error ? e.message : 'unknown error'}`, 500);
  }
  return NextResponse.json({ chosen: picked });
}

/** Sends the sample to the address the admin typed, or to the admin when none was typed. */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const { kind, design, to: typed } = await request.json().catch(() => ({}));
  if (!isKind(kind)) return bad('Unknown email.');
  const chosen = designsOf(kind).find((d) => d === design);
  if (!chosen) return bad('Unknown design.');
  const to = (typeof typed === 'string' && typed.trim()) || auth.user.email;
  if (!to || to.length > 254 || !ONE_ADDRESS.test(to)) return bad('Enter one valid email address.');
  try {
    await sendSampleEmail(to, kind, chosen, sampleMail(kind, await sampleTrip()));
  } catch (e) {
    return bad(e instanceof Error ? e.message : 'The test email was not sent.', 500);
  }
  return NextResponse.json({ to });
}
