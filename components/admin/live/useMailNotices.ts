'use client';

import { useEffect, useRef, useState } from 'react';
import type { MailList, MailSummary } from '@/lib/mailbox/types';
import type { ActivityEvent } from './events';

const EVERY_MS = 60_000;
const TWO_WEEKS_MS = 14 * 24 * 60 * 60_000;

const sender = (m: MailSummary) => {
  const name = m.from?.name || m.from?.address || 'unknown sender';
  return name.length > 40 ? `${name.slice(0, 39).trim()}…` : name;
};

const toEvent = (m: MailSummary): ActivityEvent => ({
  id: `m-${m.uid}`,
  type: 'mail',
  at: m.date!,
  title: `Mail from ${sender(m)}`,
  who: sender(m),
  meta: m.subject || '(No subject)',
  href: `/admin/mail?folder=inbox&mail=${m.uid}`,
  read: m.seen,
});

/**
 * New inbox mails for the bell (Spam is another folder, so it never shows).
 * Checked apart from bookings and payments: a slow mail server must not hold those up.
 */
export function useMailNotices(on: boolean, inMailbox: boolean, onNew: (notice: ActivityEvent) => void) {
  const [mails, setMails] = useState<ActivityEvent[]>([]);
  const [unreadMail, setUnreadMail] = useState(0);
  const announce = useRef(onNew);
  announce.current = onNew;
  const known = useRef<Set<number> | null>(null);
  const newest = useRef(0);
  const busy = useRef(false);

  // Runs again on entering or leaving the mailbox, so mails read there lose their dot at once.
  useEffect(() => {
    if (!on) return;
    let last = 0;
    const check = async () => {
      if (busy.current) return;
      busy.current = true;
      last = Date.now();
      try {
        const res = await fetch('/api/admin/mail?folder=inbox&limit=20', { cache: 'no-store' });
        if (!res.ok) return;
        const data: MailList = await res.json();
        const list = data.messages.filter((m) => m.date);
        setMails(list.filter((m) => Date.now() - Date.parse(m.date!) < TWO_WEEKS_MS).map(toEvent));
        setUnreadMail(data.folders.find((f) => f.folder === 'inbox')?.unseen || 0);

        // The first check only learns what is there. A mail moved back into the inbox is not new: it arrived earlier.
        const fresh = known.current ? list.filter((m) => !m.seen && !known.current!.has(m.uid) && Date.parse(m.date!) >= newest.current) : [];
        known.current ??= new Set();
        list.forEach((m) => { known.current!.add(m.uid); newest.current = Math.max(newest.current, Date.parse(m.date!)); });
        if (!fresh.length) return;
        window.dispatchEvent(new Event('gk-mail-new'));
        // Several at once make one pop-up; the bell still lists each of them.
        announce.current(fresh.length === 1 ? toEvent(fresh[0]) : {
          ...toEvent(fresh[0]), title: `${fresh.length} new mails`, meta: `From ${Array.from(new Set(fresh.map(sender))).join(', ')}`, href: '/admin/mail?folder=inbox',
        });
      } catch { /* offline: try again next time */ } finally {
        busy.current = false;
      }
    };
    check();
    const timer = setInterval(check, EVERY_MS);
    const onVisible = () => { if (document.visibilityState === 'visible' && Date.now() - last > EVERY_MS / 2) check(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [on, inMailbox]);

  // The mailbox knows first when something was read.
  useEffect(() => {
    const onCount = (e: Event) => setUnreadMail((e as CustomEvent<number>).detail);
    window.addEventListener('gk-mail-unread', onCount);
    return () => window.removeEventListener('gk-mail-unread', onCount);
  }, []);

  return { mails, unreadMail };
}
