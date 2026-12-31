import { NextRequest } from 'next/server';
import { writeWithAi } from '@/lib/mailbox/ai';
import { MailboxError } from '@/lib/mailbox/connection';
import { mailRoute, toUid } from '@/lib/mailbox/http';
import { isMailFolder } from '@/lib/mailbox/types';
import { checkRateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

/** POST { instruction, … } → a written subject and text, and what to check in it. Nothing is sent; the admin reads it first. */
export async function POST(request: NextRequest) {
  return mailRoute(async (adminId) => {
    const b = await request.json().catch(() => ({}));
    const text = (v: unknown, max: number) => String(v ?? '').replace(/\0/g, '').trim().slice(0, max);
    const instruction = text(b.instruction, 3000);
    if (!instruction) throw new MailboxError('Tell the AI what the mail should say.', 400);
    const rate = checkRateLimit(request, `admin-mailbox-ai:${adminId}`, 40);
    if (rate.ok === false) throw new MailboxError('Too many AI requests in a short time. Wait a few minutes.', 429);
    return writeWithAi({
      instruction,
      length: text(b.length, 20), language: text(b.language, 20),
      to: text(b.to, 500), fromName: text(b.fromName, 80),
      subject: text(b.subject, 300), body: text(b.body, 8000),
      source: isMailFolder(b.source?.folder) && toUid(b.source.uid) && ['reply', 'forward'].includes(b.source.mode)
        ? { mode: b.source.mode, folder: b.source.folder, uid: b.source.uid } : null,
    });
  });
}
