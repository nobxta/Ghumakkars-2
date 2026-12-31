/**
 * Turns raw error_logs rows into plain English for the admin Logs page.
 * The exact error is always shown next to this text. `why` is only filled in
 * when the error itself proves the reason: never guess here.
 * Shared by the page (client) and the summary/dashboard counts (server), so
 * "needs attention" means the same thing everywhere.
 *
 *  problem  → something on our side broke. Someone should look at it.
 *  customer → the customer's bank, network or browser failed. Nothing to fix on the site.
 *  routine  → normal activity: typos, wrong OTPs, incomplete forms, double clicks.
 */

export type LogKind = 'problem' | 'customer' | 'routine';

export interface LogLike {
  level: 'error' | 'warning';
  category: string;
  process: string;
  message: string;
  code: string | null;
  status: number | null;
  user_email?: string | null;
  details?: Record<string, any> | null;
}

export interface LogExplanation {
  kind: LogKind;
  /** Short headline, e.g. "Login tried with an unregistered email". */
  title: string;
  /** One or two sentences: what happened, without jargon. */
  summary: string;
  /** The reason, only when the error proves it. */
  why: string | null;
  /** What the admin should do about it. */
  action: string;
}

interface Rule {
  when: (l: LogLike, p: string, m: string) => boolean;
  explain: (l: LogLike) => Omit<LogExplanation, 'summary' | 'why'> & { summary?: string; why?: string };
}

const has = (text: string, ...words: string[]) => words.some((w) => text.includes(w));

const RULES: Rule[] = [
  // ---------- Payments ----------
  {
    // Written when the server (webhook or a check with Razorpay) confirmed a
    // payment instead of the customer's browser. Only a problem when it
    // revived a booking that had been auto-cancelled as unpaid.
    when: (_, p) => has(p, 'razorpay payment found by server'),
    explain: (l) => (l.details?.was_cancelled
      ? {
          kind: 'problem',
          title: 'Paid booking was restored after auto-cancel',
          action: 'Open the booking and check its wallet and coupon discount; they were given back when it was cancelled.',
        }
      : {
          kind: 'routine',
          title: 'Payment confirmed by the server',
          summary: "The customer paid, but their browser didn't report it (often the UPI app switch reloads the page). The website checked with Razorpay and confirmed the booking itself.",
          action: 'Nothing to do. The booking is confirmed.',
        }),
  },
  {
    when: (_, p) => has(p, 'record successful payment'),
    explain: () => ({
      kind: 'problem',
      title: 'Payment received but not saved on the booking',
      summary: 'Razorpay took the money, but the website could not update the booking. The customer may think their booking failed.',
      action: 'Open Payments, find this payment and press Sync. Then check the booking shows as paid.',
    }),
  },
  {
    when: (_, p) => has(p, 'record failed payment'),
    explain: () => ({
      kind: 'problem',
      title: 'Could not record a failed payment',
      summary: 'Razorpay told us a payment failed, but the website could not save that update.',
      action: 'Usually harmless. If the booking looks stuck, open it and check its payment status.',
    }),
  },
  {
    when: (_, p) => has(p, 'refund failed'),
    explain: () => ({
      kind: 'problem',
      title: 'A refund did not go through',
      action: 'Open the payment in Razorpay and retry the refund, or refund the customer another way.',
    }),
  },
  {
    when: (_, p) => has(p, 'load razorpay checkout'),
    explain: () => ({
      kind: 'customer',
      title: "Payment window didn't open for a customer",
      summary: "The Razorpay payment screen couldn't load on the customer's device, usually because of a weak network, an ad blocker or an office firewall.",
      action: 'Nothing to fix on the website. If they still want to book, ask them to try mobile data or another browser.',
    }),
  },
  {
    // Razorpay also answers our own bad requests with these codes; those are 5xx and are our problem.
    when: (l, p) => has(p, 'razorpay checkout', 'razorpay payment failed')
      || ((l.status ?? 0) < 500 && (l.code === 'GATEWAY_ERROR' || l.code === 'BAD_REQUEST_ERROR')),
    explain: (l) => ({
      kind: 'customer',
      title: l.details?.reason === 'payment_timed_out' ? "Customer didn't finish the payment in time" : "Customer's payment did not go through",
      summary: l.message,
      why: razorpayReason(l),
      action: 'Nothing to fix on the website. If the booking matters, contact the customer and suggest UPI or a different card.',
    }),
  },
  {
    when: (_, p, m) => has(p, 'validate coupon') || (has(p, 'coupon') && has(m, 'coupon')),
    explain: () => ({
      kind: 'routine',
      title: 'Coupon code was rejected',
      action: 'Nothing to do, unless a customer says a coupon you gave them is not working.',
    }),
  },
  {
    when: (_, p) => has(p, 'use wallet'),
    explain: (l) => ({
      kind: (l.status ?? 500) >= 500 ? 'problem' : 'routine',
      title: (l.status ?? 500) >= 500 ? 'Wallet payment failed' : 'Wallet could not be used',
      action: (l.status ?? 500) >= 500 ? 'Check the customer wallet balance and the booking.' : 'Nothing to do. Usually not enough wallet balance.',
    }),
  },

  // ---------- Login / OTP ----------
  {
    when: (_, p, m) => has(p, 'otp', 'login') && has(m, 'no account', 'not found', 'not registered'),
    explain: () => ({
      kind: 'routine',
      title: 'Login tried with an email that has no account',
      summary: "Someone tried to log in with an email that isn't registered. Usually a typo, or a person who hasn't signed up yet.",
      action: 'Nothing to do. If the same person keeps trying, they may need help signing up.',
    }),
  },
  {
    when: (_, p, m) => has(p, 'otp') && has(m, 'invalid', 'incorrect', 'wrong', 'expired', 'mismatch'),
    explain: () => ({
      kind: 'routine',
      title: 'Wrong or expired OTP entered',
      summary: 'Someone typed an OTP that was wrong or too old. They can request a new one.',
      action: 'Nothing to do, unless one customer keeps failing. Then check they are getting the emails.',
    }),
  },
  {
    when: (_, p, m) => has(p, 'sign up') && has(m, 'already', 'exists', 'registered'),
    explain: () => ({
      kind: 'routine',
      title: 'Sign-up tried with an email that already has an account',
      action: 'Nothing to do. The person should log in instead.',
    }),
  },
  {
    when: (_, p) => has(p, 'change password', 'reset password', 'password reset', 'reset link'),
    explain: (l) => ({
      kind: (l.status ?? 500) >= 500 ? 'problem' : 'routine',
      title: (l.status ?? 500) >= 500 ? 'Password change failed' : 'Password change was refused',
      action: (l.status ?? 500) >= 500 ? 'If customers report it, check the email settings and Supabase Auth.' : 'Nothing to do. Usually a wrong current password or an old reset link.',
    }),
  },

  // ---------- Email ----------
  {
    when: (l) => l.category === 'email',
    explain: (l) => ({
      kind: 'problem',
      title: l.process === 'Mailbox: send mail' ? 'A mail from the admin mailbox was not sent' : `Email not sent: ${l.process.replace(/^Email:\s*/i, '')}`,
      summary: 'The website tried to send this email and the mail server did not accept it.',
      action: 'If the customer needed this email, send the information by hand.',
    }),
  },

  // ---------- Instagram / webhooks ----------
  {
    when: (_, __, m) => has(m, 'instagram_app_secret'),
    explain: () => ({
      kind: 'problem',
      title: 'Instagram auto-replies are switched off',
      summary: 'Instagram sent us a new message or comment, but the website ignored it because a required setting is missing.',
      action: 'Add INSTAGRAM_APP_SECRET to the environment variables in Coolify, then redeploy.',
    }),
  },
  {
    when: (_, __, m) => has(m, 'already running'),
    explain: () => ({
      kind: 'routine',
      title: 'Sync was already running',
      summary: 'The sync button was pressed while a sync was still in progress, so the second one was skipped.',
      action: 'Nothing to do.',
    }),
  },
  {
    when: (l) => l.category === 'webhook',
    explain: (l) => ({
      kind: 'problem',
      title: `${l.process.replace(/webhook/i, '').trim() || 'Webhook'} update was not processed`,
      summary: 'An outside service (Razorpay, Instagram or Telegram) sent the website an update and it could not be handled.',
      action: 'If payments or messages look out of date, use the Sync buttons on that page.',
    }),
  },

  // ---------- Bookings ----------
  {
    when: (_, p, m) => has(p, 'cancel unpaid booking') && has(m, 'not found'),
    explain: () => ({
      kind: 'routine',
      title: 'Unpaid booking was already gone',
      summary: 'A customer closed the payment screen, but their unpaid booking had already been removed.',
      action: 'Nothing to do.',
    }),
  },
  {
    when: (_, p) => has(p, 'notification'),
    explain: () => ({
      kind: 'problem',
      title: 'Customer was not sent their booking message',
      summary: 'The booking itself was saved, but the email and WhatsApp message about it were not sent.',
      action: 'Open the booking and message the customer yourself.',
    }),
  },
];

/** Razorpay tells us exactly who stopped the payment and at which step. */
function razorpayReason(l: LogLike): string | undefined {
  const d = l.details || {};
  if (!d.reason && !d.source) return undefined;
  const words = (v: unknown) => String(v).replace(/_/g, ' ');
  return [
    `Razorpay's reason: ${words(d.reason || 'not given')}.`,
    d.source && `Stopped by: ${words(d.source)}.`,
    d.step && `Step: ${words(d.step)}.`,
    d.method && `Paying with: ${String(d.method).toUpperCase()}.`,
  ].filter(Boolean).join(' ');
}

interface Reason { why: string; fix?: string }

/** Error text → its meaning. Each entry must follow from the error itself. */
function reasonOf(l: LogLike): Reason | null {
  const d = l.details || {};
  const causes = Array.isArray(d.causes) ? d.causes : [];
  const text = [l.message, d.smtpResponse, ...causes.map((c: any) => c?.message)].filter(Boolean).join(' | ');
  const codes = [l.code, ...causes.map((c: any) => c?.code)].filter((c) => c != null).map(String);
  const code = (...list: string[]) => list.some((c) => codes.includes(c) || new RegExp(`\\b${c}\\b`).test(text));
  const url = typeof d.url === 'string' ? d.url : '';
  const target = url ? url.replace(/^(https?:\/\/[^/]+).*$/, '$1') : 'another service';

  // The site calling itself
  if (code('ERR_SSL_WRONG_VERSION_NUMBER') || (/fetch failed/i.test(text) && /^https:\/\/(localhost|127\.0\.0\.1)/.test(url))) {
    return {
      why: `The website called ${target} over https, but that address only accepts http, so the connection was refused straight away. This is a bug in the website, not the customer's or the network's fault.`,
      fix: 'A developer has to correct the address in the code.',
    };
  }
  if (/notification$/i.test(l.process) && code('401', '403')) {
    return d.internalSecretSet === false
      ? { why: 'INTERNAL_API_SECRET is not set on the server, so the website refused its own request.', fix: 'Add INTERNAL_API_SECRET in Coolify, then redeploy.' }
      : { why: 'The website refused its own request to send the message.' };
  }

  // Email
  if (l.category === 'email') {
    const reply = d.smtpResponse ? ` The mail server's reply was "${d.smtpResponse}".` : '';
    if (code('EAUTH', '535')) return { why: `The mail server refused our login.${reply}`, fix: 'Check SMTP_USER and SMTP_PASS in Coolify.' };
    if (/no such user|user unknown|unknown user|5\.1\.1\b|mailbox (not found|does not exist)|recipient.*does not exist/i.test(text)) {
      const to = d.to || l.user_email;
      return { why: `The email address it was sent to${to ? ` (${to})` : ''} does not exist.${reply}`, fix: 'Check the address for typing mistakes and send it again.' };
    }
    if (/sender.*(rejected|denied|not allowed)|not owned by/i.test(text) || d.smtpCommand === 'MAIL FROM') {
      return { why: `The mail server does not let us send from ${d.from || 'this address'}.${reply}`, fix: 'Add that address as an alias in Hostinger.' };
    }
    if (/quota|rate limit|too many|limit exceeded/i.test(text)) return { why: `The email provider's sending limit was reached.${reply}`, fix: 'Wait, or raise the limit of the email plan.' };
    if (/recipients were rejected/i.test(text)) return { why: `The mail server refused the recipient.${reply}` };
  }

  // Connections
  if (code('ECONNREFUSED')) return { why: `Nothing answered at ${target}: the connection was refused.` };
  if (code('ENOTFOUND', 'EAI_AGAIN', 'EDNS')) return { why: `The address of ${target} could not be found (DNS).` };
  if (code('ECONNRESET', 'UND_ERR_SOCKET')) return { why: `The connection to ${target} was cut off halfway.` };
  if (code('ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT') || /operation was aborted due to timeout/i.test(text)) {
    return { why: `${url ? target : 'The other service'} took too long to answer.` };
  }

  // Database
  if (code('23505')) return { why: 'The same record already exists, so the database refused a second one.' };
  if (code('23503')) return { why: 'It points to a record that does not exist (or is still used elsewhere), so the database refused it.' };
  if (code('23502')) return { why: 'A required value was empty, so the database refused to save it.' };
  if (code('23514')) return { why: 'A value is not one the database allows.' };
  if (code('42501')) return { why: 'The database does not allow this action for this user.' };
  if (code('42P01', '42703', 'PGRST204', 'PGRST205')) {
    return { why: 'The code uses a table or column that the database does not have.', fix: 'A database migration probably still has to be run.' };
  }
  if (code('57014')) return { why: 'The database query took too long and was stopped.' };

  if (/cannot read propert|is not a function|is not defined|is not iterable/i.test(text)) {
    return { why: 'This is a bug in the website code.', fix: 'Press "Copy for developer" and send it on.' };
  }
  return null;
}

/** File the error came from, read from the stack: 'app/api/payment/verify-razorpay-payment/route.ts'. */
export function whereInCode(log: LogLike): string | null {
  const stack = typeof log.details?.stack === 'string' ? log.details.stack : '';
  for (const line of stack.split('\n')) {
    const dev = line.match(/\/\.\/((?:app|lib|components)\/[^?:)]+\.tsx?)/);
    if (dev) return dev[1];
    const built = line.match(/[\\/]server[\\/](app[\\/].+?)\.js:\d/);
    if (built) return `${built[1].replace(/\\/g, '/')}.ts`;
  }
  return null;
}

const STATUS_WORDS: Record<number, string> = {
  400: 'the information sent was incomplete or wrong',
  404: 'what they were looking for no longer exists',
  409: 'it clashed with something already in progress',
  422: 'the information sent was not valid',
  429: 'there were too many attempts in a short time',
};

export function explainLog(log: LogLike): LogExplanation {
  const p = log.process.toLowerCase();
  const m = log.message.toLowerCase();
  const message = log.message.replace(/^Error:\s*/i, '');
  const reason = reasonOf(log);
  const why = reason?.why || null;

  for (const rule of RULES) {
    if (rule.when(log, p, m)) {
      const r = rule.explain(log);
      return {
        ...r,
        summary: r.summary || message,
        why: r.why || why,
        action: r.kind === 'problem' && reason?.fix ? `${reason.fix} ${r.action}` : r.action,
      };
    }
  }

  const name = log.process.replace(/\s*\(browser\)$/i, '');
  const status = log.status ?? (log.code && /^\d{3}$/.test(log.code) ? Number(log.code) : null);

  if (status === 429) {
    return {
      kind: 'routine',
      title: `${name}: too many attempts`,
      summary: 'Someone tried this too many times in a row, so the website paused them for a bit. This is a safety feature.',
      why: null,
      action: 'Nothing to do.',
    };
  }

  // Admin form validations, 4xx and other warnings are routine activity.
  if (log.level === 'warning' || (status != null && status >= 400 && status < 500)) {
    return {
      kind: 'routine',
      title: log.category === 'admin' ? `${name}: not saved` : `${name}: request refused`,
      summary: status && STATUS_WORDS[status] && log.category !== 'admin'
        ? `${message.replace(/\.?$/, '.')} (In short: ${STATUS_WORDS[status]}.)`
        : message,
      why,
      action: log.category === 'admin'
        ? 'Nothing broke. The form was missing something. Check the message above and try again.'
        : 'Nothing to do, unless the same person keeps hitting it.',
    };
  }

  return {
    kind: 'problem',
    title: `${name} failed`,
    summary: typeof log.details?.shown_to_user === 'string'
      ? `The website could not finish this. The person saw: "${log.details.shown_to_user}"`
      : 'The website hit an error and could not finish this.',
    why,
    action: reason?.fix || 'Press "Copy for developer" and send it to your developer.',
  };
}

export const KIND_META: Record<LogKind, { label: string; short: string; description: string }> = {
  problem: {
    label: 'Needs attention',
    short: 'Problem',
    description: 'Something on the website broke. Someone should look at it.',
  },
  customer: {
    label: 'Customer-side',
    short: 'Customer',
    description: "A customer's bank, network or browser failed. Nothing is broken on the website.",
  },
  routine: {
    label: 'Routine activity',
    short: 'Routine',
    description: 'Normal things like typos, wrong OTPs and incomplete forms. No action needed.',
  },
};

/** Groups repeats of the same thing together (ignores emails, IDs and numbers in the message). */
export function issueKey(log: LogLike): string {
  const normalized = log.message
    .toLowerCase()
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '#')
    .replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, '#')
    .replace(/\b(pay|order|rfnd)_\w+/g, '#')
    .replace(/\d+/g, '#');
  return `${log.category}|${log.process}|${normalized}`;
}

/** Number of open problems for the sidebar badge and dashboard. Repeats count once, like on the Logs page. */
export function countOpenProblems(logs: (LogLike & { resolved?: boolean })[]): number {
  return new Set(logs.filter((l) => !l.resolved && explainLog(l).kind === 'problem').map(issueKey)).size;
}
