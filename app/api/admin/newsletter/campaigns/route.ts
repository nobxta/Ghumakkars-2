import { NextRequest } from 'next/server';
import { db, listCampaigns, loadPeople } from '@/lib/newsletter/data';
import { newsRoute, readMail, Refused } from '@/lib/newsletter/http';
import { wordsProblem } from '@/lib/newsletter/render';
import { linkBase, startSending } from '@/lib/newsletter/send';
import { todayInIndia } from '@/lib/newsletter/templates';
import { choosePeople, type Audience } from '@/lib/newsletter/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** All mails with their progress. With ?failed=<id>, the addresses that did not get that mail. */
export async function GET(request: NextRequest) {
  return newsRoute(async () => {
    const id = request.nextUrl.searchParams.get('failed');
    if (id) {
      if (!UUID.test(id)) throw new Refused('Unknown mail.', 404);
      const { data, error } = await db().from('newsletter_sends').select('email, error').eq('campaign_id', id).eq('status', 'failed').order('email').limit(500);
      if (error) throw new Error(error.message);
      return { failed: data };
    }
    const campaigns = await listCampaigns();
    // A server restart (a new deploy) stops the sending. Opening this page picks it up again.
    for (const c of campaigns) if (c.status === 'sending' && (!c.worker_until || new Date(c.worker_until) < new Date())) startSending(c.id);
    return { campaigns: campaigns.map(({ worker_until, ...c }) => c) };
  });
}

function readAudience(a: any): Audience {
  if (!['subscribers', 'users', 'everyone', 'birthday', 'selected'].includes(a?.group)) throw new Refused('Choose who gets the mail.');
  return {
    group: a.group,
    birthday: ['today', 'week', 'month'].includes(a.birthday) ? a.birthday : 'today',
    emails: a.group === 'selected' && Array.isArray(a.emails) ? a.emails.filter((e: unknown) => typeof e === 'string').map((e: string) => e.toLowerCase()) : [],
    repeat: a.repeat === true,
  };
}

/** The unsubscribe link must work before the first mail goes out: Gmail asks for it, and it is fair to the people. */
async function unsubscribeWorks() {
  try {
    const res = await fetch(`${linkBase()}/api/newsletter/unsubscribe`, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
    return res.ok && (await res.json())?.ready === true;
  } catch {
    return false;
  }
}

/** Starts a mail. `expected` is the number of people the admin saw and agreed to. */
export async function POST(request: NextRequest) {
  return newsRoute(async (user) => {
    const body = await request.json().catch(() => null);
    const mail = await readMail(body), audience = readAudience(body.audience);
    const problem = wordsProblem(mail.template, mail.words);
    if (problem) throw new Refused(problem);
    const d = db();
    if (mail.template === 'offer') {
      const { data, error } = await d.from('coupon_codes').select('id').ilike('code', mail.words.code.replace(/[\\%_]/g, '\\$&')).limit(1);
      if (error) throw new Error(error.message);
      if (!data?.length) throw new Refused(`The code ${mail.words.code} does not exist. Make it in Coupon Studio first.`);
    }
    const { send } = choosePeople(await loadPeople(), audience, mail.template, todayInIndia());
    if (!send.length) throw new Refused('Nobody is left to send this to.');
    if (send.length !== body.expected) throw new Refused(`The list just changed: it is now ${send.length} ${send.length === 1 ? 'person' : 'people'}, not ${Number(body.expected) || 0}. Check it and send again.`, 409);
    if (!(await unsubscribeWorks())) throw new Refused('The unsubscribe link does not work on the live website yet, so nothing was sent. Redeploy the website first, then send.', 409);

    // Created as paused, so nothing goes out before the whole list is saved.
    const made = await d.from('newsletter_campaigns').insert({
      template: mail.template, design: mail.design, subject: mail.words.subject, words: mail.words, trips: mail.trips,
      audience: { ...audience, emails: [] }, from_email: mail.from, total: send.length, created_by: user.id,
    }).select('id').single();
    if (made.error) throw new Error(made.error.message);
    const id = made.data.id;
    for (let i = 0; i < send.length; i += 500) {
      const { error } = await d.from('newsletter_sends').insert(send.slice(i, i + 500).map((p) => ({ campaign_id: id, email: p.email, first_name: p.first, has_account: p.user })));
      if (error) {
        await d.from('newsletter_campaigns').delete().eq('id', id);
        throw new Error(error.message);
      }
    }
    const { error } = await d.from('newsletter_campaigns').update({ status: 'sending' }).eq('id', id);
    if (error) throw new Error(error.message);
    startSending(id);
    return { id, total: send.length };
  });
}

/** Pause, go on, or try the failed addresses again. */
export async function PATCH(request: NextRequest) {
  return newsRoute(async () => {
    const { id, action } = await request.json().catch(() => ({}));
    if (typeof id !== 'string' || !UUID.test(id)) throw new Refused('Unknown mail.', 404);
    const d = db();
    if (action === 'pause') {
      const { error } = await d.from('newsletter_campaigns').update({ status: 'paused', problem: null }).eq('id', id).eq('status', 'sending');
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    if (action !== 'resume' && action !== 'retry') throw new Refused('Unknown action.');
    if (action === 'retry') {
      const { error } = await d.from('newsletter_sends').update({ status: 'waiting', error: null }).eq('campaign_id', id).eq('status', 'failed');
      if (error) throw new Error(error.message);
    }
    const { error } = await d.from('newsletter_campaigns').update({ status: 'sending', problem: null, finished_at: null }).eq('id', id).in('status', action === 'retry' ? ['paused', 'done'] : ['paused']);
    if (error) throw new Error(error.message);
    startSending(id);
    return { ok: true };
  });
}
