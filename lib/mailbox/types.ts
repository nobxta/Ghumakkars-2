/** Shapes shared by the mailbox API and the admin Mail page. No server code here. */

export const MAIL_FOLDERS = ['inbox', 'sent', 'drafts', 'junk', 'trash'] as const;
export type MailFolder = (typeof MAIL_FOLDERS)[number];

export const isMailFolder = (v: unknown): v is MailFolder => MAIL_FOLDERS.includes(v as MailFolder);

export interface MailAddress { name: string; address: string }

export interface MailSummary {
  folder: MailFolder;
  uid: number;
  subject: string;
  from: MailAddress | null;
  to: MailAddress[];
  date: string | null;
  seen: boolean;
  starred: boolean;
  answered: boolean;
  hasAttachments: boolean;
  snippet: string;
}

export interface MailAttachment {
  /** Position of the file inside the mail; used to download or re-attach it. */
  index: number;
  name: string;
  type: string;
  size: number;
}

/** How a written mail looks. What each one is: lib/mailbox/designs.ts */
export const MAIL_DESIGN_IDS = ['brand', 'logo', 'postcard', 'night', 'plain', 'booking', 'itinerary', 'offer', 'support', 'payment', 'newsletter'] as const;
export type MailDesign = (typeof MAIL_DESIGN_IDS)[number];
export const isMailDesign = (v: unknown): v is MailDesign => MAIL_DESIGN_IDS.includes(v as MailDesign);

export type ComposeMode = 'new' | 'reply' | 'forward';

export interface MailDetail extends Omit<MailSummary, 'snippet' | 'hasAttachments'> {
  cc: MailAddress[];
  bcc: MailAddress[];
  replyTo: MailAddress[];
  html: string | null;
  text: string;
  attachments: MailAttachment[];
  /** Set on drafts written in this mailbox, so a reply stays a reply when it is reopened. */
  draftOf: { mode: ComposeMode; folder: MailFolder; uid: number } | null;
  draftDesign: MailDesign | null;
}

export interface MailFolderCount { folder: MailFolder; total: number; unseen: number }

export interface MailList {
  account: string;
  folders: MailFolderCount[];
  messages: MailSummary[];
  total: number;
}

/** A file that already sits in a mail on the server (forwarding, reopened drafts). */
export interface MailFileRef { folder: MailFolder; uid: number; index: number }

export const MAIL_ACTIONS = ['read', 'unread', 'star', 'unstar', 'trash', 'junk', 'inbox'] as const;
export type MailAction = (typeof MAIL_ACTIONS)[number];

/** A registered user who can be picked as receiver. */
export interface MailPerson { id: string; name: string; email: string; phone: string | null }

export const MAX_MAIL_BYTES = 20 * 1024 * 1024;
