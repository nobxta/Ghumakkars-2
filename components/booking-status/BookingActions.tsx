'use client';

import Link from 'next/link';
import { Headset, ChevronRight } from 'lucide-react';
import { CONTACT } from '@/lib/contact';
import type { StatusConfig } from './statusConfig';

/**
 * Status actions. Always drawn on a white surface now (the phone action bar
 * or the desktop side panel), so colours come from the status accent.
 *  - layout "bar":   side-by-side buttons for the fixed phone/tablet bar
 *  - layout "stack": full-width stacked buttons for the desktop side panel
 */
export default function BookingActions({ config, layout }: { config: StatusConfig; layout: 'bar' | 'stack' }) {
  const { actions, accent } = config;
  const bar = layout === 'bar';

  return (
    <div className={bar ? 'flex w-full gap-2.5' : 'flex w-full flex-col gap-2.5'}>
      {actions.map((a) => {
        const Icon = a.icon;
        const primary = a.variant === 'primary';
        const style = primary
          ? { background: accent, color: '#fff', boxShadow: `0 8px 20px -8px ${accent}99` }
          : { background: `${accent}10`, color: accent, border: `1.5px solid ${accent}33` };

        const className = `group no-min-touch flex min-w-0 items-center justify-center gap-2 rounded-2xl px-2.5 text-[14px] font-bold transition-[transform,opacity] duration-150 active:scale-[0.97] ${
          bar ? 'h-12 flex-1' : 'h-12 w-full hover:opacity-90'
        }`;

        const inner = (
          <>
            {Icon && <Icon className={`h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5 ${bar ? 'hidden min-[370px]:block' : ''}`} />}
            <span className="truncate">{a.label}</span>
          </>
        );

        return a.external ? (
          <a key={a.label} href={a.href} target="_blank" rel="noopener noreferrer" className={className} style={style}>
            {inner}
          </a>
        ) : (
          <Link key={a.label} href={a.href} className={className} style={style}>
            {inner}
          </Link>
        );
      })}
    </div>
  );
}

/** Tertiary link + "Need help?" support row, shown under the card / action panel. */
export function BookingLinks({ config }: { config: StatusConfig }) {
  const { actions, tertiary } = config;
  const showSupport = !actions.some((a) => a.href === CONTACT.whatsappLink);
  if (!tertiary && !showSupport) return null;

  return (
    <div className="mt-4 overflow-hidden rounded-2xl border border-[#ECE9F6] bg-white">
      {tertiary && (
        <Link href={tertiary.href} className="flex items-center justify-between px-4 py-3.5 text-sm font-semibold text-[#191b23] transition-colors hover:bg-[#F6F5FB]">
          {tertiary.label}
          <ChevronRight className="h-4 w-4 text-[#727785]" />
        </Link>
      )}
      {tertiary && showSupport && <div className="mx-4 border-t border-[#ECE9F6]" />}
      {showSupport && (
        <a
          href={CONTACT.whatsappLink}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-[#F6F5FB]"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F1EFFA] text-[#5B4FCF]">
            <Headset className="h-[18px] w-[18px]" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-[#191b23]">Need help?</span>
            <span className="block truncate text-xs text-[#727785]">Chat with us on WhatsApp</span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-[#727785]" />
        </a>
      )}
    </div>
  );
}
