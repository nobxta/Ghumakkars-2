import { NextRequest } from 'next/server';
import { isAddress } from '@/lib/newsletter/data';
import { newsRoute, readMail, Refused } from '@/lib/newsletter/http';
import { wordsProblem } from '@/lib/newsletter/render';
import { sendTest } from '@/lib/newsletter/send';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** One real mail to one address, so the admin sees it in a real inbox. */
export async function POST(request: NextRequest) {
  return newsRoute(async (user) => {
    const body = await request.json().catch(() => null);
    const mail = await readMail(body);
    const problem = wordsProblem(mail.template, mail.words);
    if (problem) throw new Refused(problem);
    const to = String(body.to || user.email || '').trim();
    if (!isAddress(to)) throw new Refused('Enter one valid email address.');
    await sendTest(mail, to, String(body.first || '').slice(0, 30));
    return { to };
  });
}
