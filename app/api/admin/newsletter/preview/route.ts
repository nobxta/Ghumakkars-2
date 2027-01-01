import { NextRequest } from 'next/server';
import { attachPictures } from '@/lib/email';
import { newsRoute, readMail } from '@/lib/newsletter/http';
import { drawNewsletter, wordsProblem } from '@/lib/newsletter/render';
import { defaultWords } from '@/lib/newsletter/templates';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Draws a mail. Without `words`, the standard text is used (for the small pictures of the designs). */
export async function POST(request: NextRequest) {
  return newsRoute(async () => {
    const body = await request.json().catch(() => null);
    const mail = await readMail(body);
    if (!body.words) mail.words = defaultWords(mail.template);
    const m = drawNewsletter(mail.template, mail.design, mail.words, mail.trips, {
      first: String(body.first || '').slice(0, 30), unsubscribe: '#', why: 'You get this email because you have an account at ghumakkars.in.',
    });
    return { subject: m.subject, html: m.html, kb: Math.ceil(Buffer.byteLength(attachPictures(m.html).html) / 1024), problem: wordsProblem(mail.template, mail.words) };
  });
}
