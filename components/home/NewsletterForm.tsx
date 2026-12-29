'use client';

import { useState } from 'react';
import AfterHydration from '@/components/AfterHydration';
import styles from './home.module.css';

export default function NewsletterForm() {
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState(''); // honeypot
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState('');
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending) return;
    setSending(true);
    setError('');
    try {
      const res = await fetch('/api/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, website, source: 'homepage' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error);
      setDone(data.alreadySubscribed ? 'You’re already on the list.' : 'You’re on the list. We’ll email you when new trips open.');
    } catch (err: any) {
      setError(err?.message || 'That didn’t go through. Please try again.');
    } finally {
      setSending(false);
    }
  };

  if (done) return <p role="status" className={styles.formDone}>{done}</p>;

  return (
    <AfterHydration className={styles.formSpace}>
      <form onSubmit={submit} className={styles.form}>
        <input type="text" value={website} onChange={(e) => setWebsite(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" hidden />
        <label htmlFor="newsletter-email">Email me when new trips open</label>
        <div className={styles.formRow}>
          <input
            id="newsletter-email"
            type="email"
            required
            maxLength={254}
            autoComplete="email"
            placeholder="you@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={!!error}
          />
          <button type="submit" disabled={sending} className={`${styles.btn} ${styles.btnYellow}`}>
            {sending ? 'Subscribing…' : 'Subscribe'}
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
      </form>
    </AfterHydration>
  );
}
