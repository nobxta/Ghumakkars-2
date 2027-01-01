import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { DetailsForm, PasswordForm } from '@/components/b2b/ProfileForms';
import EmailForm from '@/components/b2b/EmailForm';
import { LogOutButton } from '@/components/b2b/Shell';
import s from '@/components/b2b/b2b.module.css';
import { getSeller } from '@/lib/b2b/auth';
import { day } from '@/lib/b2b/money';

export const metadata: Metadata = { title: 'Profile' };

export default async function ProfilePage() {
  const seller = await getSeller();
  if (!seller) redirect('/b2b/login');
  return (
    <div className={s.wrap}>
      <div className={s.head}><h1>Profile</h1></div>
      <section className={s.section}>
        <div><h2>Your details</h2><p>How we reach you, and the company name on your customers’ tickets.</p></div>
        <DetailsForm seller={seller} />
      </section>
      <section className={s.section}>
        <div><h2>Email</h2><p>You log in with this, and we write to you here.</p></div>
        <EmailForm now={seller.email} />
      </section>
      <section className={s.section}>
        <div><h2>Password</h2><p>A new password logs you out on your other devices.</p></div>
        <PasswordForm />
      </section>
      <section className={s.section}>
        <div><h2>Seller rules</h2><p>When you pay us, and what happens when someone cancels.</p></div>
        <div className={`${s.card} ${s.row}`}>
          <p>{seller.rules_accepted_at ? `You agreed on ${day(seller.rules_accepted_at)}.` : 'You haven’t agreed yet.'}</p>
          <Link href="/b2b/rules" className="btn btn-secondary">Read them</Link>
        </div>
      </section>
      <LogOutButton className={`btn btn-secondary mt-8 w-full ${s.phone}`} />
    </div>
  );
}
