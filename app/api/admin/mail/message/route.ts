import { NextRequest } from 'next/server';
import { MailboxError } from '@/lib/mailbox/connection';
import { mailRoute, toUid } from '@/lib/mailbox/http';
import { readConversation, readMail } from '@/lib/mailbox/read';
import { isMailFolder } from '@/lib/mailbox/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET ?folder&uid → the mail. With &conversation=1 → the other mails of its conversation. */
export async function GET(request: NextRequest) {
  return mailRoute(async () => {
    const p = request.nextUrl.searchParams;
    const folder = p.get('folder');
    const uid = toUid(p.get('uid'));
    if (!isMailFolder(folder) || !uid) throw new MailboxError('This mail link is not valid.', 400);
    return p.get('conversation') ? { messages: await readConversation(folder, uid) } : { mail: await readMail(folder, uid) };
  });
}
