/** Shared by the newsletter page and the server. No server code in here. */

export type TemplateId =
  | 'new_year' | 'republic_day' | 'holi' | 'eid' | 'independence_day' | 'diwali' | 'christmas'
  | 'birthday' | 'new_trips' | 'offer' | 'message';

/** Everything an admin can change in a mail. {name} becomes the first name, **two stars** make words bold. */
export interface Words {
  subject: string;
  /** The grey line next to the subject in the inbox. */
  preheader: string;
  title: string;
  /** An empty line starts a new paragraph. */
  body: string;
  boxTitle: string;
  /** One point per line. */
  boxLines: string;
  /** Only in the offer mail. */
  code: string;
  codeNote: string;
  button: string;
  buttonUrl: string;
  sign: string;
}

export interface TripCard { id: string; title: string; place: string; days: string; price: number; photo: string | null; url: string }

export interface TemplateInfo {
  id: TemplateId;
  name: string;
  when: string;
  designs: { id: string; name: string; about: string }[];
  words: Words;
}

export type Group = 'subscribers' | 'users' | 'everyone' | 'birthday' | 'selected';
export type BirthdaySpan = 'today' | 'week' | 'month';

export interface Audience {
  group: Group;
  birthday: BirthdaySpan;
  /** For "selected": the addresses that were ticked. */
  emails: string[];
  /** Also send to people who already got this mail in the last 60 days. */
  repeat: boolean;
}

export interface Person {
  email: string;
  name: string;
  first: string;
  user: boolean;
  subscriber: boolean;
  /** Unsubscribed: never gets a newsletter. */
  out: boolean;
  /** MM-DD */
  birthday: string | null;
  /** Mails from this page in the last 60 days. */
  got: TemplateId[];
}

export type CampaignStatus = 'sending' | 'paused' | 'done';

export interface Campaign {
  id: string;
  template: TemplateId;
  design: string;
  subject: string;
  from_email: string;
  audience: Audience;
  status: CampaignStatus;
  /** Why it stopped by itself. */
  problem: string | null;
  total: number;
  sent: number;
  failed: number;
  waiting: number;
  skipped: number;
  created_at: string;
  finished_at: string | null;
}

export const SENDERS = [
  { email: 'hello@ghumakkars.in', label: 'hello@ghumakkars.in, for wishes and news' },
  { email: 'offers@ghumakkars.in', label: 'offers@ghumakkars.in, for offers' },
] as const;

export const MAX_TRIPS = 3;
/** Gmail cuts a longer mail and hides the rest behind a link. Pictures do not count. */
export const GMAIL_LIMIT_KB = 102;

/** Days from today (YYYY-MM-DD, in India) until the next birthday. */
function daysUntil(birthday: string, today: string): number {
  const [y, m, d] = today.split('-').map(Number), [bm, bd] = birthday.split('-').map(Number);
  const now = Date.UTC(y, m - 1, d);
  const next = Date.UTC(y, bm - 1, bd);
  return Math.round(((next < now ? Date.UTC(y + 1, bm - 1, bd) : next) - now) / 86_400_000);
}

export function hasBirthday(p: Person, span: BirthdaySpan, today: string): boolean {
  if (!p.birthday) return false;
  if (span === 'month') return p.birthday.slice(0, 2) === today.slice(5, 7);
  return daysUntil(p.birthday, today) <= (span === 'today' ? 0 : 6);
}

/** Who gets the mail, and how many are left out. The page and the server both use this, so they always agree. */
export function choosePeople(people: Person[], a: Audience, template: TemplateId, today: string) {
  const picked = new Set(a.emails);
  const inGroup = people.filter((p) => {
    switch (a.group) {
      case 'subscribers': return p.subscriber;
      case 'users': return p.user;
      case 'everyone': return p.user || p.subscriber;
      case 'birthday': return hasBirthday(p, a.birthday, today);
      case 'selected': return picked.has(p.email);
    }
  });
  const allowed = inGroup.filter((p) => !p.out);
  const fresh = a.repeat ? allowed : allowed.filter((p) => !p.got.includes(template));
  return {
    send: fresh,
    unsubscribed: inGroup.length - allowed.length,
    already: allowed.filter((p) => p.got.includes(template)).length,
  };
}
