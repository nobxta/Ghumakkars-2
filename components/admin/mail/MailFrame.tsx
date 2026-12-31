'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { darkenMail } from './darkMail';

const escapeHtml = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const linkify = (v: string) => v.replace(/https?:\/\/[^\s<>"')]+/g, (url) => `<a href="${url}">${url}</a>`);

/**
 * Shows a mail with its own design: colours, fonts, pictures and layout are
 * left as the sender made them. Mails come from strangers, so it is a sandboxed
 * frame: scripts and forms never run. `remote` lets pictures and fonts load.
 * `dark` turns the paper dark and keeps the design (see darkMail.ts).
 */
export function MailFrame({ html, text, remote, dark, onReady }: { html: string | null; text: string; remote: boolean; dark: boolean; onReady?: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(160);
  const [ready, setReady] = useState(false);
  const prepared = useRef<Document | null>(null);
  const tell = useRef(onReady);
  tell.current = onReady;
  useEffect(() => { if (ready) tell.current?.(); }, [ready]);

  const doc = useMemo(() => {
    const web = remote ? ' https:' : '';
    const csp = `default-src 'none'; style-src 'unsafe-inline'${web}; font-src data:${web}; img-src data:${web}${remote ? ' http:' : ''}`;
    // ":where" gives these the lowest weight, so any style in the mail wins.
    const base = html
      ? `:where(html){background:#fff}:where(body){margin:16px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#222}:where(pre){white-space:pre-wrap;overflow-wrap:anywhere}`
      : `body{margin:0;padding:2px;font:14px/1.6 'Segoe UI',system-ui,-apple-system,Roboto,Arial,sans-serif;color:#222;overflow-wrap:anywhere}`;
    const hidden = remote ? '' : 'img:not([src^="data:"]){display:none!important}';
    // Some mails bring their own dark version. This page decides when it is used, not the computer.
    const own = html?.replace(/\(\s*prefers-color-scheme\s*:\s*(dark|light)\s*\)/gi, (_, mode) => ((mode.toLowerCase() === 'dark') === dark ? '(min-width:0px)' : '(max-width:0px)'));
    const body = own || `<div style="white-space:pre-wrap">${linkify(escapeHtml(text)) || '<i style="color:#888">This mail has no text.</i>'}</div>`;
    // The base address keeps "/something" in a mail from being asked from our own site.
    return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="referrer" content="no-referrer"><base href="https://mail.invalid/" target="_blank"><style>${base}${hidden}</style>${body}`;
  }, [html, text, remote, dark]);

  const measure = () => {
    const el = frame.current;
    const d = el?.contentDocument;
    if (!el || !d?.body) return;
    const root = d.documentElement;
    // From a small height, so an old height or a "100vh" in the mail does not count as content.
    // The box around it keeps its height meanwhile, or the reader would jump while pictures load.
    const box = el.parentElement!;
    box.style.minHeight = `${box.offsetHeight}px`;
    el.style.height = '60px';
    root.style.setProperty('zoom', '1');
    const wide = Math.max(root.scrollWidth, d.body.scrollWidth);
    // A mail wider than the page is made smaller as a whole, like phone mail apps do.
    // Not below 40%: such a mail scrolls sideways instead of being unreadable.
    const fit = el.clientWidth / wide;
    const zoom = wide > el.clientWidth + 1 ? Math.max(fit, 0.4) : 1;
    const sideways = fit < 0.4;
    root.style.setProperty('zoom', String(zoom));
    root.style.overflowX = sideways ? 'auto' : 'hidden';
    root.style.overflowY = 'hidden';
    const next = Math.min(Math.max(root.scrollHeight + (sideways ? 20 : 2), 60), 30000);
    el.style.height = `${next}px`;
    box.style.minHeight = '';
    setHeight(next);
  };

  const prepare = () => {
    const d = frame.current?.contentDocument;
    if (!d?.body) return;
    // The second time, styles from the internet may have arrived too.
    if (dark) darkenMail(d);
    if (prepared.current === d) { measure(); return; }
    prepared.current = d;
    d.querySelectorAll('a[href], area[href]').forEach((a) => {
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
    });
    measure();
    // Pictures and fonts arrive later and change the height.
    d.querySelectorAll('img').forEach((img) => { if (!img.complete) ['load', 'error'].forEach((e) => img.addEventListener(e, measure, { once: true })); });
    d.fonts?.ready.then(measure).catch(() => {});
    setReady(true);
  };

  // The frame says "loaded" only after its last picture. The text is there much earlier.
  useEffect(() => {
    const t = setInterval(() => {
      const d = frame.current?.contentDocument;
      if (!d?.body || d.URL !== 'about:srcdoc' || d.readyState === 'loading' || d === prepared.current) return;
      clearInterval(t);
      prepare();
    }, 30);
    const late = setTimeout(() => { clearInterval(t); setReady(true); }, 4000);
    return () => { clearInterval(t); clearTimeout(late); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc]);

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    let width = el.clientWidth;
    const observer = new ResizeObserver(() => { if (el.clientWidth !== width) { width = el.clientWidth; measure(); } });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div><iframe
      ref={frame}
      title="Mail text"
      srcDoc={doc}
      onLoad={prepare}
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      referrerPolicy="no-referrer"
      className="block w-full border-0 transition-opacity duration-150"
      style={{ height, opacity: ready ? 1 : 0, colorScheme: 'light', background: dark ? 'transparent' : '#ffffff' }}
    /></div>
  );
}
