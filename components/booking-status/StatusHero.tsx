'use client';

import type { StatusConfig } from './statusConfig';

/**
 * Status Hero — the focal icon, status badge, headline and description.
 * Sized like an app header: compact on phones, roomier on tablet/desktop.
 * Text colour follows the surface (white on vibrant gradients, dark on light tints).
 */
export default function StatusHero({ config }: { config: StatusConfig }) {
  const { Icon, badge, title, description, accent, surface } = config;
  const light = surface === 'light';

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col items-center text-center">
      {/* Glass icon vessel */}
      <div
        className="bs-pop relative mb-4 flex h-16 w-16 items-center justify-center rounded-full border sm:mb-5 sm:h-20 sm:w-20"
        style={
          light
            ? { background: '#fff', borderColor: 'rgba(0,0,0,0.06)', boxShadow: '0 12px 30px -8px rgba(186,26,26,0.25)' }
            : { background: 'rgba(255,255,255,0.18)', borderColor: 'rgba(255,255,255,0.35)', backdropFilter: 'blur(10px)', boxShadow: '0 12px 30px -8px rgba(0,0,0,0.25)' }
        }
      >
        <Icon
          className="bs-icon-pop h-8 w-8 sm:h-9 sm:w-9"
          strokeWidth={2.25}
          style={{ color: light ? accent : '#fff' }}
        />
      </div>

      {/* Status badge */}
      <span
        className="bs-fade mb-3 inline-block rounded-full px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] sm:text-[11px]"
        style={
          light
            ? { background: accent, color: '#fff' }
            : { background: 'rgba(255,255,255,0.2)', color: '#fff', border: '1px solid rgba(255,255,255,0.35)', backdropFilter: 'blur(6px)' }
        }
      >
        {badge}
      </span>

      {/* Headline */}
      <h1
        className={`bs-fade bs-display mb-2 text-balance text-[26px] font-extrabold leading-[1.18] tracking-[-0.02em] sm:text-[34px] lg:text-[40px] ${light ? 'text-[#191b23]' : 'text-white'}`}
      >
        {title}
      </h1>

      {/* Description */}
      <p
        className={`bs-fade max-w-md text-[14px] leading-relaxed sm:text-base ${light ? 'text-[#414754]' : 'text-white/90'}`}
      >
        {description}
      </p>
    </div>
  );
}
