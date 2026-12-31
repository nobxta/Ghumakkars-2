// Admin mailbox only (scope /admin/mail). Stores nothing: it just shows a page of
// ours instead of the browser error when the mailbox is opened without internet.
const OFFLINE = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline</title>
<style>:root{color-scheme:light dark}body{margin:0;min-height:100vh;display:grid;place-content:center;text-align:center;padding:24px;font:16px/1.5 system-ui,sans-serif;background:#faf9f7;color:#1b1a1f}p{color:#55535d;margin:8px 0 20px}button{font:600 15px system-ui,sans-serif;padding:12px 22px;border:0;border-radius:12px;background:#6f3fe0;color:#fff}@media(prefers-color-scheme:dark){body{background:#0b1018;color:#edf0f5}p{color:#b7c0ce}}</style>
<h1 style="font-size:20px;margin:0">You are offline</h1><p>Your mails are safe on the server.<br>Connect to the internet and try again.</p><button onclick="location.reload()">Try again</button></html>`;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() => new Response(OFFLINE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
});
