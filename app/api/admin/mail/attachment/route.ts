import { NextRequest } from 'next/server';
import { MailboxError } from '@/lib/mailbox/connection';
import { mailRoute, toUid } from '@/lib/mailbox/http';
import { readFile } from '@/lib/mailbox/read';
import { isMailFolder } from '@/lib/mailbox/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Only these may open in the browser. Anything else (HTML, SVG…) could run code on our site, so it is downloaded.
const VIEWABLE = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'application/pdf'];

/** GET ?folder&uid&index → the file. With &view=1 pictures and PDFs open in the browser. */
export async function GET(request: NextRequest) {
  return mailRoute(async () => {
    const p = request.nextUrl.searchParams;
    const folder = p.get('folder');
    const uid = toUid(p.get('uid'));
    const index = Number(p.get('index') ?? NaN);
    if (!isMailFolder(folder) || !uid || !Number.isInteger(index) || index < 0) throw new MailboxError('This file link is not valid.', 400);
    const file = await readFile({ folder, uid, index });
    const view = p.get('view') === '1' && VIEWABLE.includes(file.type.toLowerCase());
    const plain = file.name.replace(/[^\x20-\x7e]|["\\]/g, '_');
    return new Response(new Uint8Array(file.content), {
      headers: {
        'Content-Type': view ? file.type : 'application/octet-stream',
        'Content-Disposition': `${view ? 'inline' : 'attachment'}; filename="${plain}"; filename*=UTF-8''${encodeURIComponent(file.name)}`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      },
    });
  });
}
