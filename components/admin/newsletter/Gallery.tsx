'use client';

import type { TemplateId, TemplateInfo } from '@/lib/newsletter/types';
import { DesignPicture } from './MailPicture';

const GROUPS: { title: string; ids: TemplateId[] }[] = [
  { title: 'Festivals and special days', ids: ['new_year', 'republic_day', 'eid', 'holi', 'independence_day', 'diwali', 'christmas'] },
  { title: 'For your travellers', ids: ['birthday', 'new_trips', 'offer', 'message'] },
];

export function Gallery({ templates, onPick }: { templates: TemplateInfo[]; onPick: (id: TemplateId) => void }) {
  return (
    <div className="space-y-8">
      {GROUPS.map((g) => (
        <section key={g.title}>
          <h2 className="mb-3 text-[15px] font-bold text-slate-950">{g.title}</h2>
          <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
            {g.ids.map((id) => templates.find((t) => t.id === id)).filter((t): t is TemplateInfo => !!t).map((t) => (
              <li key={t.id} className="min-w-0">
                <button type="button" onClick={() => onPick(t.id)}
                  className="block w-full overflow-hidden rounded-2xl border border-slate-200 bg-white text-left transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-purple-200">
                  <DesignPicture template={t.id} design={t.designs[0].id} className="aspect-[6/5] w-full" />
                  <span className="block border-t border-slate-100 px-3.5 py-3">
                    <span className="block text-sm font-semibold text-slate-900">{t.name}</span>
                    <span className="mt-0.5 block text-[13px] leading-snug text-slate-500">{t.when}{t.designs.length > 1 ? `, ${t.designs.length} designs` : ''}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
