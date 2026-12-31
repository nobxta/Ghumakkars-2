import { NextRequest } from 'next/server';
import { MailboxError } from '@/lib/mailbox/connection';
import { mailRoute, toUid } from '@/lib/mailbox/http';
import { previewMail, saveDraft, sendMail, type OutgoingMail } from '@/lib/mailbox/send';
import { isMailDesign, isMailFolder, MAX_MAIL_BYTES, type ComposeMode } from '@/lib/mailbox/types';
import { checkRateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// The same key twice (double click, retry after a lost answer) gives the first result instead of a second mail.
const sent = new Map<string, { at: number; result: Promise<{ warning: string | null }> }>();

/** POST form data: the mail, its files and `draft=1` to save it, or `preview=1` to only see it. */
export async function POST(request: NextRequest) {
  return mailRoute(async (adminId) => {
    if (Number(request.headers.get('content-length')) > MAX_MAIL_BYTES * 1.5) throw new MailboxError('The attached files are bigger than 20 MB together.', 413);
    const form = await request.formData();
    const text = (key: string) => String(form.get(key) ?? '');
    let meta: any = {};
    try { meta = JSON.parse(text('meta') || '{}'); } catch { throw new MailboxError('Something is missing in this request.', 400); }

    const mail: OutgoingMail = {
      fromEmail: text('fromEmail').toLowerCase(),
      fromName: text('fromName'),
      to: text('to'), cc: text('cc'), bcc: text('bcc'),
      subject: text('subject'),
      html: text('html'),
      text: text('text'),
      files: await Promise.all(form.getAll('files').filter((f): f is File => typeof f !== 'string').slice(0, 30).map(async (f) => ({
        filename: f.name.replace(/[\r\n\0]/g, ' ').slice(0, 200) || 'file',
        contentType: f.type || 'application/octet-stream',
        content: Buffer.from(await f.arrayBuffer()),
      }))),
      keep: (Array.isArray(meta.keep) ? meta.keep : []).filter((k: any) => isMailFolder(k?.folder) && toUid(k.uid) && Number.isInteger(k.index) && k.index >= 0),
      source: isMailFolder(meta.source?.folder) && toUid(meta.source.uid) && ['reply', 'forward'].includes(meta.source.mode)
        ? { mode: meta.source.mode as ComposeMode, folder: meta.source.folder, uid: meta.source.uid }
        : null,
      draftUid: toUid(meta.draftUid),
      design: ((d) => (isMailDesign(d) ? d : 'brand'))(text('design')),
    };

    if (text('preview') === '1') return previewMail(mail);
    if (text('draft') === '1') return saveDraft(mail);

    const key = `${adminId}:${text('key').slice(0, 80)}`;
    for (const [k, v] of sent) if (Date.now() - v.at > 10 * 60_000) sent.delete(k);
    const before = sent.get(key);
    if (before) return before.result;
    const rate = checkRateLimit(request, `admin-mailbox-send:${adminId}`, 60);
    if (rate.ok === false) throw new MailboxError('Too many mails in a short time. Wait a few minutes.', 429);
    const result = sendMail(mail);
    sent.set(key, { at: Date.now(), result });
    // A failed send may be tried again.
    result.catch(() => sent.delete(key));
    return result;
  });
}
