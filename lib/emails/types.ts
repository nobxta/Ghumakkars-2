/** What an automatic mail says, without any look. A design (./themes) turns it into a mail. */
export interface DayPart { day: string; month: string; year: string; weekday: string }

export interface MailContent {
  /** One or two words: Confirmed, Cancelled. */
  status?: string;
  /** The grey line next to the subject in the inbox. */
  preheader: string;
  title: string;
  greeting?: string;
  /** In all texts below, **two stars** make words bold. Everything else is shown as typed. */
  intro?: string;
  code?: { label: string; value: string; note?: string };
  trip?: { title: string; place?: string; dates?: string; from?: string; to?: string; pickup?: string; photo?: string | null; first?: DayPart; last?: DayPart };
  rows?: { label: string; value: string; strong?: boolean }[];
  /** The one amount that matters in this mail. */
  amount?: { label: string; value: string; note?: string };
  box?: { label: string; lines: string[] };
  /** Last day to pay. */
  due?: DayPart;
  /** Money paid so far, out of the full price. */
  paid?: { done: number; total: number };
  /** Days until the trip starts. 0 = today. */
  daysLeft?: number;
  /** The offer in one figure, for example ₹500. */
  big?: string;
  cta?: { label: string; url: string };
  /** A second, quieter button. */
  link?: { text: string; label: string; url: string };
  outro?: string;
  /** Text written by an admin in an editor: already safe HTML. */
  bodyHtml?: string;
  /** Why the person got this mail, when they did not book or sign up themselves. */
  why?: string;
  /** Link to stop these mails. Only for mails sent to many people. */
  unsubscribe?: string;
}

/** Names a design inside its own mail: every mail has its own set. */
export type DesignId = string;

export type MailKind =
  | 'login_code' | 'signup_code' | 'security_code' | 'password_reset' | 'welcome'
  | 'booking_received' | 'booking_confirmed' | 'seat_locked' | 'payment_reminder' | 'trip_reminder'
  | 'booking_rejected' | 'booking_cancelled'
  | 'coupon' | 'message'
  | 'seller_welcome' | 'b2b_ticket' | 'seller_confirmed' | 'seller_cancelled';
