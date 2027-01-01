'use client';

import { useEffect, useRef, useState } from 'react';
import type { TemplateId } from '@/lib/newsletter/types';
import { news, type Drawn } from './api';

/** A mail inside the page. Written into the frame, so the scroll place stays while you type. No scripts run in it. */
export function MailFrame({ html, width, title, className = '', still = false }: { html: string; width: number; title: string; className?: string; still?: boolean }) {
  const box = useRef<HTMLDivElement>(null), frame = useRef<HTMLIFrameElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const scale = Math.min(1, size.w / width) || 0;
  const write = () => {
    const doc = frame.current?.contentDocument;
    if (doc?.documentElement) doc.documentElement.innerHTML = html.replace('<head>', '<head><base target="_blank">');
  };
  useEffect(write, [html, scale > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={box} className={`relative overflow-hidden ${className}`}>
      {scale > 0 && (
        <iframe ref={frame} title={title} sandbox="allow-same-origin allow-popups" srcDoc="<!doctype html><html><head></head><body></body></html>" onLoad={write}
          tabIndex={still ? -1 : undefined} aria-hidden={still || undefined} scrolling={still ? 'no' : undefined}
          className={`absolute left-1/2 top-0 origin-top border-0 bg-white ${still ? 'pointer-events-none' : ''}`}
          style={{ width, height: size.h / scale, marginLeft: -width / 2, transform: `scale(${scale})` }} />
      )}
    </div>
  );
}

const drawn = new Map<string, Promise<Drawn>>();
/** The small picture of one design, with its standard words. Drawn once, when it comes into view. */
export function DesignPicture({ template, design, className = '' }: { template: TemplateId; design: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [html, setHtml] = useState('');
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let here = true;
    const key = `${template}/${design}`;
    const watch = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      watch.disconnect();
      if (!drawn.has(key)) drawn.set(key, news<Drawn>('preview', { method: 'POST', body: { template, design, first: 'Traveller' } }));
      drawn.get(key)!.then((d) => here && setHtml(d.html), () => drawn.delete(key));
    }, { rootMargin: '300px' });
    watch.observe(el);
    return () => { here = false; watch.disconnect(); };
  }, [template, design]);
  return (
    <div ref={ref} className={`bg-slate-100 ${html ? '' : 'animate-pulse'} ${className}`}>
      {html && <MailFrame html={html} width={600} title="" still className="h-full w-full" />}
    </div>
  );
}
