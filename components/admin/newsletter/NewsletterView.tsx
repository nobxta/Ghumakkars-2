'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { LoadError, PanelSkeleton } from '@/components/admin/settings/ui';
import { message, news, type Setup } from './api';
import { Composer } from './Composer';
import { Gallery } from './Gallery';
import { SentTab } from './SentTab';
import { SubscribersTab } from './SubscribersTab';

const TABS = [['create', 'Create a mail'], ['sent', 'Sent'], ['subscribers', 'Subscribers']] as const;

/** /admin/newsletter: pick a mail, change the words, choose the people, send. */
export function NewsletterView() {
  const router = useRouter(), path = usePathname(), params = useSearchParams();
  const tab = TABS.find(([id]) => id === params.get('tab'))?.[0] || 'create', mail = params.get('mail');
  const go = useCallback((query: string) => router.push(`${path}${query}`, { scroll: true }), [router, path]);

  const [setup, setSetup] = useState<Setup | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setError('');
    try { setSetup(await news<Setup>('setup')); } catch (e) { setError(message(e)); }
  }, []);
  useEffect(() => { if (tab === 'create') void load(); }, [tab, load]);

  const template = setup?.templates.find((t) => t.id === mail);
  return (
    <div className="-m-4 min-h-[calc(100vh-4rem)] bg-[#F7F8FC] p-4 sm:-m-6 sm:p-8">
      {!(tab === 'create' && template) && (
        <>
          <h1 className="text-[26px] font-bold leading-tight tracking-tight text-[#17171C] sm:text-[30px]">Newsletter</h1>
          <div role="tablist" aria-label="Newsletter" className="mb-6 mt-4 flex gap-1 border-b border-slate-200">
            {TABS.map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => go(id === 'create' ? '' : `?tab=${id}`)}
                className={`-mb-px h-11 shrink-0 border-b-2 px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-purple-100 sm:px-4 ${tab === id ? 'border-purple-600 text-purple-700' : 'border-transparent text-slate-500 hover:text-slate-900'}`}>
                {label}
              </button>
            ))}
          </div>
        </>
      )}
      {tab === 'subscribers' ? <SubscribersTab />
        : tab === 'sent' ? <SentTab />
        : error ? <LoadError what="the newsletter" error={error} onRetry={load} />
        : !setup ? <PanelSkeleton />
        : template ? <Composer key={template.id} template={template} setup={setup} onBack={() => go('')} onSent={() => go('?tab=sent')} onListChanged={load} />
        : <Gallery templates={setup.templates} onPick={(id) => go(`?mail=${id}`)} />}
    </div>
  );
}
