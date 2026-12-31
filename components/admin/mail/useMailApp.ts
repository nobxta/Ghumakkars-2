'use client';

import { useEffect, useState } from 'react';

/**
 * Lets the mailbox be installed as its own app ("Ghumakkars Mail", opens here)
 * without changing the app customers can install from the public site.
 * The small worker only shows an offline page; it never stores mails.
 */
export function useMailApp() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, []);

  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    const before = link?.getAttribute('href');
    link?.setAttribute('href', '/mail-manifest.json');
    navigator.serviceWorker?.register('/mail-sw.js', { scope: '/admin/mail' }).catch(() => {});
    return () => { if (link && before) link.setAttribute('href', before); };
  }, []);

  return { offline };
}
