import { NextRequest } from 'next/server';
import { isAllowedAdminSender } from '@/lib/email';
import { MailboxError } from '@/lib/mailbox/connection';
import { mailRoute, toUid } from '@/lib/mailbox/http';
import { changeMail, listMail, unreadCount } from '@/lib/mailbox/read';
import { isMailFolder, MAIL_ACTIONS } from '@/lib/mailbox/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET ?summary=1 → unread count. Otherwise the folder counts and one page of mails. */
export async function GET(request: NextRequest) {
  return mailRoute(async () => {
    const p = request.nextUrl.searchParams;
    if (p.get('summary')) return { unread: await unreadCount() };
    const folder = p.get('folder') || 'inbox';
    if (!isMailFolder(folder)) throw new MailboxError('Unknown folder.', 400);
    const address = (p.get('address') || '').toLowerCase();
    if (address && !isAllowedAdminSender(address) && address !== 'contact@ghumakkars.in') throw new MailboxError('Unknown address.', 400);
    const filter = p.get('filter');
    return listMail({
      folder,
      address: address || undefined,
      query: (p.get('q') || '').replace(/[\r\n\0]/g, ' ').trim().slice(0, 100) || undefined,
      filter: filter === 'unread' || filter === 'starred' ? filter : undefined,
      limit: Math.min(Math.max(Number(p.get('limit')) || 30, 1), 300),
    });
  });
}

/** PATCH { folder, uids, action } → mark or move mails. */
export async function PATCH(request: NextRequest) {
  return mailRoute(async () => {
    const body = await request.json().catch(() => ({}));
    const uids = Array.isArray(body.uids) ? body.uids.slice(0, 300).map(toUid) : [];
    if (!isMailFolder(body.folder) || !MAIL_ACTIONS.includes(body.action) || !uids.length || uids.includes(null)) {
      throw new MailboxError('Something is missing in this request.', 400);
    }
    return changeMail(body.folder, uids, body.action);
  });
}
