'use client';

import { useState } from 'react';
import { MessageCircle } from 'lucide-react';
import LogList from '@/components/admin/b2b/LogList';
import { Ask, BookingRows, Mark, useAct } from '@/components/admin/b2b/parts';
import { Head, useDesk } from '@/components/admin/b2b/Shell';
import TermsForm from '@/components/admin/b2b/Terms';
import { send } from '@/components/admin/b2b/types';
import s from '@/components/admin/b2b/desk.module.css';
import { day, rupees } from '@/lib/b2b/money';
import { payText, termsFor } from '@/lib/b2b/terms';

const BACK = { href: '/admin/b2b/sellers', label: 'All sellers' };
const STEP = 10;
const Fact = ({ label, children }: { label: string; children: React.ReactNode }) => (children ? <div><dt>{label}</dt><dd>{children}</dd></div> : null);

export default function B2BSellerPage({ params }: { params: { id: string } }) {
  const { data, makeLink } = useDesk();
  const { busy, error, setError, act } = useAct();
  const [asking, setAsking] = useState<'' | 'pause' | 'email'>('');
  const [email, setEmail] = useState('');
  const [changing, setChanging] = useState(false);
  const [shown, setShown] = useState(STEP);
  const x = data.sellers.find((one) => one.id === params.id);
  if (!x) return <><Head title="Seller not found" back={BACK} /><p>This link is wrong.</p></>;
  const bookings = data.bookings.filter((b) => b.account_id === x.id);
  const change = (body: unknown) => send('PATCH', `/api/admin/b2b/sellers/${x.id}`, body);
  const set = async (body: unknown) => { if (await act(() => change(body))) setAsking(''); };
  const terms = termsFor(x.terms, data.settings);
  return (
    <>
      <Head back={BACK} title={<span className={s.company}><Mark seller={x} large />{x.company}</span>}>
        <a href={`https://wa.me/91${x.phone}`} target="_blank" rel="noopener noreferrer" className="btn btn-secondary"><MessageCircle aria-hidden />WhatsApp</a>
        <button type="button" onClick={() => makeLink({ kind: 'reset', seller: x })} className="btn btn-secondary">New password</button>
        {x.status === 'active'
          ? <button type="button" onClick={() => { setError(''); setAsking('pause'); }} className={`btn btn-secondary ${s.red}`}>Pause</button>
          : <button type="button" disabled={busy} onClick={() => set({ status: 'active' })} className="btn btn-primary">Start again</button>}
      </Head>
      {x.status === 'paused' && <p className={s.notice}>This seller is paused. They can’t log in, and their API keys don’t work.</p>}
      {error && !asking && <p role="alert" className={s.problem}>{error}</p>}

      <dl className={s.figures}>
        <div><dt>Sold</dt><dd>{rupees(x.sold)}</dd></div>
        <div><dt>Owes you</dt><dd className={x.due > 0 ? s.owed : undefined}>{rupees(x.due)}</dd></div>
        <div><dt>Bookings</dt><dd>{x.bookings}</dd></div>
        <div><dt>Travellers</dt><dd>{x.travellers}</dd></div>
      </dl>

      <div className={s.split}>
        <div>
          <section className={s.card}>
            <h2>Bookings</h2>
            {bookings.length ? <BookingRows bookings={bookings.slice(0, shown)} seller={false} /> : <p>No bookings yet.</p>}
            {bookings.length > shown && <button type="button" onClick={() => setShown(shown + STEP)} className="btn btn-secondary mt-4">Show more</button>}
          </section>
          <section className={s.card}>
            <h2>What happened</h2>
            <LogList query={`account=${x.id}`} watch={`${x.status} ${x.email} ${JSON.stringify(x.terms)}`} short />
          </section>
        </div>
        <aside>
          <section className={s.card}>
            <h2>Contact</h2>
            <dl className={s.facts}>
              <Fact label="Name">{x.first_name} {x.last_name}</Fact>
              <Fact label="Mobile">{x.phone}</Fact>
              <Fact label="Email">{x.email}<button type="button" onClick={() => { setError(''); setEmail(x.email); setAsking('email'); }} className={s.small}>Change</button></Fact>
              <Fact label="GST number">{x.gst_number}</Fact>
              <Fact label="Joined">{day(x.created_at)}</Fact>
              <Fact label="Agreed to your rules">{x.rules_accepted_at ? day(x.rules_accepted_at) : 'Not yet'}</Fact>
              <Fact label="Last login">{x.last_login_at ? day(x.last_login_at) : 'On the day they joined'}</Fact>
            </dl>
          </section>
          <section className={s.card}>
            <h2>Payment terms</h2>
            {changing ? (
              <TermsForm terms={terms} button="Save for this seller" onSaved={() => setChanging(false)} onCancel={() => setChanging(false)} save={(own) => change({ terms: own })} />
            ) : (
              <>
                <p>{payText(terms)}</p>
                <dl className={`${s.facts} mt-3`}>
                  <Fact label="Seat lock">{terms.seat_lock === null ? 'As set for each trip' : terms.seat_lock === 0 ? 'None' : `${rupees(terms.seat_lock)} each`}</Fact>
                  <Fact label="May owe you">{terms.unpaid_limit === null ? 'Any amount' : `Up to ${rupees(terms.unpaid_limit)}`}</Fact>
                  <Fact label="These terms are">{x.terms ? 'Only for this seller' : 'The same for everyone'}</Fact>
                </dl>
                <div className={`${s.buttons} mt-4`}>
                  <button type="button" disabled={busy} onClick={() => setChanging(true)} className="btn btn-secondary">{x.terms ? 'Change' : 'Give their own'}</button>
                  {x.terms && <button type="button" disabled={busy} onClick={() => set({ terms: null })} className="btn btn-secondary">Same as everyone</button>}
                </div>
              </>
            )}
          </section>
          <section className={s.card}>
            <h2>Tickets and API</h2>
            <dl className={s.facts}>
              <Fact label="Tickets are sent by">{x.send_tickets ? 'You' : 'The seller'}</Fact>
              {x.keys.length ? x.keys.map((k) => <Fact key={k.id} label={`Key “${k.name}”`}>{k.last_used_at ? `Used ${day(k.last_used_at)}` : 'Not used yet'}</Fact>) : <Fact label="API keys">None</Fact>}
            </dl>
          </section>
        </aside>
      </div>
      {asking === 'email' && (
        <Ask title="Change their email" text={`${x.first_name} logs in with the new one from now on. No email is sent, so tell them.`} yes="Change email" wait="Changing…" busy={busy} error={error} onNo={() => setAsking('')} onYes={() => set({ email })}>
          <label className="field-label mt-4" htmlFor="seller-email">New email</label>
          <input id="seller-email" type="email" className="field" required maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)} />
        </Ask>
      )}
      {asking === 'pause' && (
        <Ask title={`Pause ${x.company}?`} text="They can’t log in, and their API keys stop working at once. Their bookings stay as they are." yes="Pause seller" wait="Pausing…" no="Keep active" danger
          busy={busy} error={error} onNo={() => setAsking('')} onYes={() => set({ status: 'paused' })} />
      )}
    </>
  );
}
