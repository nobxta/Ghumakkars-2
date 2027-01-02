'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowDownLeft, ArrowUpRight, Bell, Clock, type LucideIcon, Mail, Ticket, UserRound, X } from 'lucide-react';
import { useAdminLive } from './AdminLiveProvider';
import { type ActivityEvent, type ActivityType, isNewEvent } from './events';
import { inr } from '@/components/admin/dashboard/utils';
import s from './bell.module.css';

const CLOSE_MS = 130;

export default function NotificationBell() {
  const { notices, loaded, unread, lastSeen, markAllRead, openReview, settings, setSettings, setOverlay, toast } = useAdminLive();
  const [open, setOpen] = useState(false);
  /** Stays true while the panel fades out. */
  const [shown, setShown] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const bell = useRef<HTMLButtonElement>(null);

  useEffect(() => setOverlay('bell', open), [open, setOverlay]);

  useEffect(() => {
    if (open) { setShown(true); return; }
    const t = setTimeout(() => setShown(false), CLOSE_MS);
    return () => clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); bell.current?.focus(); } };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); window.removeEventListener('keydown', onKey); };
  }, [open]);

  const toggleDesktop = async () => {
    if (settings.desktop) { setSettings({ desktop: false }); return; }
    if (typeof Notification === 'undefined') { toast('This browser does not support desktop notifications', 'error'); return; }
    const perm = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
    if (perm === 'granted') { setSettings({ desktop: true }); toast('Desktop notifications on'); }
    else toast('Notifications are blocked for this site in your browser settings', 'error');
  };

  const list = notices.slice(0, 40);
  const close = () => setOpen(false);

  return (
    <div className="relative" ref={ref}>
      <button
        ref={bell}
        onClick={() => { setOpen((o) => !o); setShowSettings(false); }}
        className={`relative flex h-9 w-9 items-center justify-center rounded-lg transition ${open ? 'bg-slate-100 text-slate-900' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'}`}
        aria-label={`Notifications${unread ? ` (${unread} unread)` : ''}`}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <Bell className="h-[18px] w-[18px]" />
        {unread > 0 && (
          <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {(open || shown) && (
        <div role="dialog" aria-label="Notifications" data-closing={!open} className={s.panel}>
          <div className={s.head}>
            <h2>Notifications</h2>
            {unread > 0 && <button type="button" onClick={markAllRead} className={s.quiet}>Mark all read</button>}
            <button type="button" onClick={() => setShowSettings((v) => !v)} className={s.quiet} aria-label="Notification settings" aria-expanded={showSettings}>Settings</button>
          </div>

          {showSettings && (
            <div className={s.settings}>
              <Switch label="Sound for new bookings and payments" on={settings.sound} onClick={() => setSettings({ sound: !settings.sound })} />
              <Switch label="Desktop alerts when this tab is in the background" on={settings.desktop} onClick={toggleDesktop} />
            </div>
          )}

          {list.length > 0 ? (
            <ul className={s.list}>
              {list.map((e) => {
                const isNew = isNewEvent(e, lastSeen);
                return (
                  <li key={e.id} className={s.item} data-new={isNew}>
                    <Face event={e} />
                    <Link href={e.href} onClick={close} className={s.say} title={[e.title, e.meta].filter(Boolean).join(' · ')}>
                      {isNew && <span className="sr-only">New: </span>}<Sentence event={e} />
                    </Link>
                    {e.type === 'payment_pending' && e.approval
                      ? <button type="button" onClick={() => { close(); openReview(e.approval); }} className={s.review}>Review</button>
                      : <time dateTime={e.at} className={s.when}>{when(e.at)}</time>}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className={s.empty}>{loaded ? 'No notifications in the last two weeks' : 'Loading…'}</p>
          )}
        </div>
      )}
    </div>
  );
}

/** "Now", "12 min", "2:40 pm", "Yesterday", "28 Dec". */
function when(iso: string) {
  const d = new Date(iso), now = new Date();
  const min = Math.floor((now.getTime() - d.getTime()) / 60_000);
  if (min < 1) return 'Now';
  if (min < 60) return `${min} min`;
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

/** What happened, in as few words as it takes. Hovering shows the rest. */
function Sentence({ event: e }: { event: ActivityEvent }) {
  if (!e.who) return <>{e.title}</>;
  const who = <strong>{e.who}</strong>;
  const money = e.amount != null ? inr(e.amount) : 'a payment';
  if (e.say) return <>{who} {e.say}</>;
  switch (e.type) {
    case 'signup': return <>{who} joined</>;
    case 'booking': return <>{who} booked {e.trip || 'a trip'}</>;
    case 'payment_pending': return <>{who} sent {money}</>;
    case 'payment_received': return e.reviewed ? <>{who}’s {money} was approved</> : <>{who} paid {money}</>;
    case 'payment_rejected': return <>{who}’s {money} was rejected</>;
    case 'cancelled': return <>{who}’s booking was cancelled</>;
    case 'mail': return <>{who} wrote: {e.meta}</>;
    default: return <>{e.title}</>;
  }
}

/** What happened to this person. A sign-up is only the person, a mail has its own picture. */
const MARK: Partial<Record<ActivityType, LucideIcon>> = {
  booking: Ticket, payment_received: ArrowDownLeft, payment_out: ArrowUpRight, payment_pending: Clock, payment_rejected: X, cancelled: X,
};

/** The person's photo, or the usual blank user, with a mark for what happened. Mails show an envelope. */
function Face({ event: e }: { event: ActivityEvent }) {
  const [broken, setBroken] = useState(false);
  const Mark = MARK[e.type];
  return (
    <span aria-hidden className={s.face}>
      {e.type === 'mail' ? <span><Mail size={17} strokeWidth={1.9} /></span>
        : e.photo && !broken
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={e.photo} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
          : <span><UserRound size={18} fill="currentColor" strokeWidth={1} /></span>}
      {Mark && <i data-kind={e.type}><Mark size={12} strokeWidth={2.6} /></i>}
    </span>
  );
}

function Switch({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onClick} className={s.switch}>
      <span>{label}</span><span aria-hidden className={s.track}><i /></span>
    </button>
  );
}
