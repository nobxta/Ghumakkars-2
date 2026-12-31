import type { MailAddress, MailFolder } from './types';

/** Decides on the page which mails probably wait for an answer. A guess from sender, age and words; nothing is stored in the mail. */

// Machines that nobody can answer.
const AUTOMATIC = /(^|[._+-])(no-?reply|do-?not-?reply|notifications?|notify|alerts?|mailer-daemon|postmaster|bounces?|newsletters?|marketing|updates?|news|deals|offers?|promo(tions)?|automated|system)([._+-]|$)/i;
const BULK = /unsubscribe|verification code|verify your|one.time password|\botp\b|security alert|automatically generated|system generated/i;
const DAYS = 7;

export function needsReply(m: { folder: MailFolder; from: MailAddress | null; date: string | null; answered: boolean; subject: string; snippet?: string; text?: string }) {
  if (m.folder !== 'inbox' || m.answered || !m.from?.address || !m.date) return false;
  const [local, domain = ''] = m.from.address.split('@');
  if (domain === 'ghumakkars.in' || AUTOMATIC.test(local)) return false;
  if (Date.now() - new Date(m.date).getTime() > DAYS * 86_400_000) return false;
  return !BULK.test(`${m.subject} ${m.snippet ?? (m.text || '').slice(0, 4000)}`);
}
