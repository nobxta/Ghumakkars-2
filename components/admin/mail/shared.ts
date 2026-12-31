import type { MailAddress, MailDetail, MailFolder, MailSummary } from '@/lib/mailbox/types';

export const FOLDER_LABEL: Record<MailFolder, string> = { inbox: 'Inbox', sent: 'Sent', drafts: 'Drafts', junk: 'Spam', trash: 'Trash' };

export const personName = (a?: MailAddress | null) => a?.name || a?.address || 'Unknown sender';

export function initials(name: string) {
  const parts = name.replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean);
  return ((parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0]?.slice(0, 2)) || '?').toUpperCase();
}

/** "14:05" today, "27 Dec" this year, "27 Dec 2025" before. */
export function shortDate(iso: string | null) {
  if (!iso) return '';
  const d = new Date(iso), now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) });
}

export const fullDate = (iso: string | null) => iso ? new Date(iso).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';

export const fileSize = (n: number) => n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;

export const mailKey = (m: Pick<MailSummary, 'folder' | 'uid'>) => `${m.folder}-${m.uid}`;

export async function mailApi<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { cache: 'no-store', ...init });
  } catch {
    throw new Error('No internet connection. Try again.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Something went wrong. Try again.');
  return data as T;
}

// A mail that was opened before shows at once. Its text never changes; what does change comes from the list.
const opened = new Map<string, MailDetail>();
export const openedMail = (m: MailSummary): MailDetail | null => {
  const hit = opened.get(mailKey(m));
  return hit ? { ...hit, seen: m.seen, starred: m.starred, answered: m.answered } : null;
};
export function keepMail(m: MailDetail) {
  opened.set(mailKey(m), m);
  if (opened.size > 25) opened.delete(opened.keys().next().value!);
}

export const loadMail = (folder: MailFolder, uid: number) =>
  mailApi<{ mail: MailDetail }>(`/api/admin/mail/message?folder=${folder}&uid=${uid}`).then((d) => d.mail);
