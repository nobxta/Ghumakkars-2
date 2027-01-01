import type { Metadata } from 'next';
import Link from 'next/link';
import Agree from '@/components/b2b/Agree';
import Shell from '@/components/b2b/Shell';
import s from '@/components/b2b/b2b.module.css';
import { getSeller } from '@/lib/b2b/auth';
import { day } from '@/lib/b2b/money';
import { getSettings } from '@/lib/b2b/settings';
import { rulesOf, termsFor } from '@/lib/b2b/terms';

export const metadata: Metadata = { title: 'Seller rules' };

/** Anyone may read this. A seller with their own payment terms sees those. */
export default async function RulesPage() {
  const [seller, settings] = await Promise.all([getSeller(), getSettings()]);
  return (
    <Shell company={seller?.company ?? null}>
      <div className={s.wrap}>
        <div className={s.head}>
          <h1>Seller rules</h1>
          {seller?.rules_accepted_at && <p>You agreed on {day(seller.rules_accepted_at)}.</p>}
        </div>
        <div className={`${s.card} ${s.rules}`}>
          {rulesOf(termsFor(seller?.terms, settings), settings.extra_rules).map(({ title, lines }) => (
            <section key={title}><h2>{title}</h2><ul className={s.list}>{lines.map((line) => <li key={line}>{line}</li>)}</ul></section>
          ))}
          <p>Read the <Link href="/refund-policy" target="_blank">refund policy</Link> and the <Link href="/terms" target="_blank">terms</Link>. When these rules change, bookings you already made keep their last day to pay.</p>
          {seller && !seller.rules_accepted_at && <Agree />}
        </div>
      </div>
    </Shell>
  );
}
