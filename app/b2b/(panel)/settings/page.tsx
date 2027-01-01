import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import KeysView from '@/components/b2b/KeysView';
import TicketChoice from '@/components/b2b/TicketChoice';
import WordmarkForm from '@/components/b2b/WordmarkForm';
import s from '@/components/b2b/b2b.module.css';
import { getSeller } from '@/lib/b2b/auth';
import { MAX_KEYS, listKeys } from '@/lib/b2b/keys';
import { brandColour, getWordmark } from '@/lib/b2b/wordmark';

export const metadata: Metadata = { title: 'Settings' };

export default async function SettingsPage() {
  const seller = await getSeller();
  if (!seller) redirect('/b2b/login');
  const [keys, wordmark] = await Promise.all([listKeys(seller.id), getWordmark(seller.id)]);
  return (
    <div className={s.wrap}>
      <div className={s.head}><h1>Settings</h1></div>
      <section className={s.section}>
        <div><h2>Tickets</h2><p>Who sends the ticket to the traveller once we confirm a booking.</p></div>
        <TicketChoice initial={seller.send_tickets} company={seller.company} />
      </section>
      <section className={s.section} id="wordmark">
        <div><h2>Your wordmark</h2><p>Your logo and its colour go on every ticket, next to ours.</p></div>
        <WordmarkForm initial={wordmark} initialColour={await brandColour(wordmark)} company={seller.company} />
      </section>
      <section className={s.section}>
        <div><h2>API keys</h2><p>A key lets your website read our trips and book seats. Keep it on your server: anyone who has it can see your prices and book in your name. <Link href="/b2b/docs">How to use it</Link></p></div>
        <KeysView initial={keys} max={MAX_KEYS} />
      </section>
    </div>
  );
}
