'use client';

import { useState } from 'react';
import { Mail, Send, CheckCircle, Loader2 } from 'lucide-react';
import ScrollAnimation from './ScrollAnimation';
import SnowCap from '@/components/winter/SnowCap'; // WINTER: remove after the season
import AfterHydration from './AfterHydration';

export default function Newsletter() {
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState(''); // honeypot
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<null | 'new' | 'existing'>(null);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, website, source: 'homepage' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not subscribe right now. Please try again.');
      setSubmitted(data.alreadySubscribed ? 'existing' : 'new');
      setEmail('');
    } catch (err: any) {
      setError(err.message || 'Could not subscribe right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="py-16 md:py-24 bg-gradient-to-br from-purple-50 via-white to-purple-50/50 border-t border-purple-100 relative overflow-hidden">
      {/* Decorative background elements */}
      <div className="absolute inset-0 opacity-5 pointer-events-none">
        <div className="absolute top-0 right-0 w-96 h-96 bg-purple-200 rounded-full blur-3xl"></div>
        <div className="absolute bottom-0 left-0 w-96 h-96 bg-purple-300 rounded-full blur-3xl"></div>
      </div>
      
      <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <ScrollAnimation className="bg-white/90 backdrop-blur-md border-2 border-purple-200 rounded-2xl p-8 md:p-12 text-center shadow-xl">
          <SnowCap bare />{/* WINTER: remove after the season */}
          <div className="w-16 h-16 md:w-20 md:h-20 bg-purple-100 rounded-full flex items-center justify-center mx-auto mb-6 md:mb-8">
            <Mail className="h-8 w-8 md:h-10 md:w-10 text-purple-600" />
          </div>
          
          <h2 className="text-2xl md:text-3xl lg:text-4xl font-light text-gray-900 mb-3 md:mb-4 tracking-tight">
            Don&apos;t miss the good ones
          </h2>
          <p className="text-base md:text-lg text-gray-600 mb-6 md:mb-8 max-w-2xl mx-auto font-light leading-relaxed">
            We&apos;ll email you when we drop new trips. No spam, just trip alerts. Unsubscribe whenever.
          </p>

          {submitted ? (
            <div className="flex items-center justify-center space-x-2 text-purple-600">
              <CheckCircle className="h-5 w-5" />
              <span className="font-medium">
                {submitted === 'existing'
                  ? "You're already on the list. We'll keep you posted!"
                  : "You're in! We'll email you when new trips drop."}
              </span>
            </div>
          ) : (
            <>
            <AfterHydration className="h-[104px] sm:h-12 md:h-14">
            <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3 md:gap-4 max-w-md mx-auto">
              <input
                type="text"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                className="hidden"
              />
              <div className="flex-1 relative">
                <Mail className="absolute left-3 md:left-4 top-1/2 transform -translate-y-1/2 h-4 w-4 md:h-5 md:w-5 text-purple-400" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); if (error) setError(''); }}
                  required
                  maxLength={254}
                  aria-label="Email address"
                  aria-invalid={!!error}
                  placeholder="you@email.com"
                  className="w-full pl-10 md:pl-12 pr-4 py-3 md:py-3.5 border-2 border-purple-200 rounded-lg focus:border-purple-400 focus:ring-2 focus:ring-purple-100 focus:outline-none text-sm md:text-base text-gray-900 placeholder-gray-400"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="bg-purple-600 text-white px-6 md:px-8 py-3 md:py-3.5 rounded-lg font-semibold hover:bg-purple-700 transition-all duration-200 flex items-center justify-center space-x-2 shadow-md hover:shadow-lg disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 md:h-5 md:w-5 animate-spin" />
                ) : (
                  <Send className="h-4 w-4 md:h-5 md:w-5" />
                )}
                <span className="text-sm md:text-base">{submitting ? 'Subscribing…' : 'Subscribe'}</span>
              </button>
            </form>
            </AfterHydration>
            {error && (
              <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>
            )}
            </>
          )}
        </ScrollAnimation>
      </div>
    </section>
  );
}

