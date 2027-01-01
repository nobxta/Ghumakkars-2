import { randomUUID } from 'node:crypto';
import nodemailer, { type Transporter } from 'nodemailer';
import { attachPictures, smtpErrorHint } from '@/lib/email';
import { BRAND } from '@/lib/email-templates';
import { logError } from '@/lib/error-log';
import { db } from './data';
import { drawNewsletter } from './render';
import { templateName } from './templates';
import type { TemplateId, TripCard, Words } from './types';

/** Pause between two mails. A slow, steady flow is what mail providers expect from a small sender. */
const PACE_MS = Number(process.env.NEWSLETTER_PACE_MS) || 2000;
/** A server that has not renewed its claim for this long is taken to be gone. */
const LEASE_MS = 3 * 60_000;

/** Where the unsubscribe links lead. Only changed for tests. */
export const linkBase = () => (process.env.NEWSLETTER_LINK_BASE || BRAND.url).replace(/\/+$/, '');

export interface Mail { template: TemplateId; design: string; words: Words; trips: TripCard[]; from: string }

const transport = () => {
  const port = parseInt(process.env.SMTP_PORT || '465');
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.hostinger.com', port, secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    pool: true, maxConnections: 1, maxMessages: 40,
  });
};

/** One mail to one person. `token` is the secret of their unsubscribe link. */
async function deliver(t: Transporter, mail: Mail, to: { email: string; first: string; account: boolean; token: string }, prefix = '') {
  const page = `${linkBase()}/unsubscribe?t=${to.token}`;
  const { subject, html, text } = drawNewsletter(mail.template, mail.design, mail.words, mail.trips, {
    first: to.first, unsubscribe: page,
    why: to.account ? `You get this email because you have an account at ${BRAND.domain}.` : `You get this email because you subscribed at ${BRAND.domain}.`,
  });
  const { html: body, pictures } = attachPictures(html);
  await t.sendMail({
    from: { name: BRAND.name, address: mail.from },
    replyTo: BRAND.supportEmail,
    to: to.email,
    subject: prefix + subject,
    html: body,
    text,
    attachments: pictures,
    headers: {
      // The "Unsubscribe" link Gmail and Yahoo show next to the sender (RFC 8058).
      'List-Unsubscribe': `<${linkBase()}/api/newsletter/unsubscribe?t=${to.token}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  });
}

export async function sendTest(mail: Mail, to: string, first: string) {
  const t = transport();
  try {
    await deliver(t, mail, { email: to, first, account: true, token: 'test' }, 'Test: ');
  } catch (e) {
    throw new Error(`The test was not sent. ${smtpErrorHint(e)}.`, { cause: e });
  } finally {
    t.close();
  }
}

/**
 * Only this address is wrong: note it and go on with the next person.
 * Everything else (login, daily limit, server down) would hit everyone, so the mail stops and waits.
 */
const LIMIT = /rate.?limit|limit (was )?(reached|exceeded)|quota|too many|exceeded/i;
const onlyThisPerson = (e: any) => e?.command === 'RCPT TO' && e?.responseCode >= 500 && !LIMIT.test(e?.response || '') && !/spam|block|sender/i.test(e?.response || '');
const reason = (e: any) => {
  const reply = e?.response ? ` The mail server said "${e.response}"` : '';
  if (LIMIT.test(e?.response || '')) return `Your mail account has reached its sending limit. Wait a few hours, then press "Go on".${reply}`;
  if (e?.command === 'RCPT TO' && e?.responseCode < 500) return `The mail server did not take the next address right now. Press "Go on" in a while.${reply}`;
  const hint = smtpErrorHint(e);
  return e?.response && !hint.includes(e.response) ? `${hint}.${reply}` : hint;
};

const running = ((globalThis as any).__ghumakkarsNewsletter ??= new Set<string>()) as Set<string>;

/** Starts sending in the background, or goes on where it stopped. Safe to call again and again. */
export function startSending(id: string) {
  if (running.has(id)) return;
  running.add(id);
  void work(id)
    .catch((error) => logError({ category: 'email', process: 'Newsletter', error, details: { campaign: id } }))
    .finally(() => running.delete(id));
}

async function work(id: string) {
  const d = db(), worker = randomUUID();
  const until = () => new Date(Date.now() + LEASE_MS).toISOString();
  const campaigns = () => d.from('newsletter_campaigns'), sends = () => d.from('newsletter_sends');
  const mark = async (send: string, status: string, error: string | null = null) => {
    // Tried a few times: losing "sent" would leave the admin guessing.
    for (let i = 0; i < 4; i++) {
      const r = await sends().update({ status, error, updated_at: new Date().toISOString() }).eq('id', send);
      if (!r.error) return;
      await new Promise((ok) => setTimeout(ok, 1500 * (i + 1)));
    }
    throw new Error('The database did not answer, so sending stopped.');
  };

  // Only one server may send a mail: this fails while another one holds it.
  const claim = await campaigns().update({ worker, worker_until: until() }).eq('id', id).eq('status', 'sending')
    .or(`worker_until.is.null,worker_until.lt."${new Date().toISOString()}"`).select('template, design, words, trips, from_email').maybeSingle();
  if (claim.error) throw new Error(claim.error.message);
  if (!claim.data) return;
  const c = claim.data;
  const mail: Mail = { template: c.template, design: c.design, words: c.words, trips: c.trips, from: c.from_email };
  const t = transport();
  try {
    // Left over from a server that stopped in the middle of a mail. It may have arrived, so it is never sent twice by itself.
    await sends().update({ status: 'failed', error: 'The server stopped while sending this one. It may have arrived.' }).eq('campaign_id', id).eq('status', 'sending');

    for (;;) {
      const mine = await campaigns().update({ worker_until: until() }).eq('id', id).eq('worker', worker).eq('status', 'sending').select('id').maybeSingle();
      if (mine.error) throw new Error(mine.error.message);
      if (!mine.data) return; // paused, or taken over

      const next = await sends().select('id, email, first_name, has_account').eq('campaign_id', id).eq('status', 'waiting').order('id').limit(1).maybeSingle();
      if (next.error) throw new Error(next.error.message);
      if (!next.data) {
        await campaigns().update({ status: 'done', finished_at: new Date().toISOString(), problem: null }).eq('id', id).eq('worker', worker);
        return;
      }
      const to = next.data;
      const out = await d.from('newsletter_subscribers').select('status').eq('email', to.email).maybeSingle();
      if (out.error) throw new Error(out.error.message);
      if (out.data?.status === 'unsubscribed') { await mark(to.id, 'skipped', 'Unsubscribed'); continue; }

      const got = await sends().update({ status: 'sending', updated_at: new Date().toISOString() }).eq('id', to.id).eq('status', 'waiting').select('id').maybeSingle();
      if (got.error) throw new Error(got.error.message);
      if (!got.data) continue;
      try {
        await deliver(t, mail, { email: to.email, first: to.first_name, account: to.has_account, token: to.id });
      } catch (e: any) {
        const hint = smtpErrorHint(e);
        if (onlyThisPerson(e)) {
          await mark(to.id, 'failed', hint);
        } else {
          // Cut off after the text was handed over: nobody can know if it arrived.
          const unsure = e?.command === 'DATA' && !e?.responseCode;
          await mark(to.id, unsure ? 'failed' : 'waiting', unsure ? 'The connection broke while sending. It may have arrived.' : null);
          await campaigns().update({ status: 'paused', problem: reason(e) }).eq('id', id).eq('worker', worker);
          await logError({ category: 'email', process: `Newsletter: ${templateName(mail.template)}`, error: e, code: e?.responseCode ?? e?.code, details: { hint, campaign: id, smtpResponse: e?.response } });
          return;
        }
        await new Promise((ok) => setTimeout(ok, PACE_MS));
        continue;
      }
      await mark(to.id, 'sent');
      await new Promise((ok) => setTimeout(ok, PACE_MS));
    }
  } catch (e) {
    await campaigns().update({ status: 'paused', problem: e instanceof Error ? e.message : 'Unknown error' }).eq('id', id).eq('worker', worker);
    throw e;
  } finally {
    t.close();
    await campaigns().update({ worker: null, worker_until: null }).eq('id', id).eq('worker', worker);
  }
}
