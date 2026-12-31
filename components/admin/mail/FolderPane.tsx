'use client';

import { useEffect, useId, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { AlertOctagon, ArrowLeft, ChevronsUpDown, ExternalLink, FileEdit, Inbox, Keyboard, Mail, PenLine, Send, Settings, Trash2, type LucideIcon } from 'lucide-react';
import { createClient, getSessionUser } from '@/lib/supabase/client';
import { MAIL_FOLDERS, type MailFolder, type MailFolderCount } from '@/lib/mailbox/types';
import { FOLDER_LABEL } from './shared';
import { Avatar, Menu, ThemeButton } from './ui';

export const FOLDER_ICON: Record<MailFolder, LucideIcon> = { inbox: Inbox, sent: Send, drafts: FileEdit, junk: AlertOctagon, trash: Trash2 };

function useMe() {
  const [me, setMe] = useState<{ name: string; picture: string | null }>({ name: 'Admin', picture: null });
  useEffect(() => {
    let live = true;
    (async () => {
      const supabase = createClient();
      const { data: { user } } = await getSessionUser(supabase);
      if (!user) return;
      const { data } = await supabase.from('profiles').select('full_name, first_name, avatar_url').eq('id', user.id).single();
      if (live && data) setMe({ name: data.full_name || data.first_name || 'Admin', picture: data.avatar_url });
    })().catch(() => {});
    return () => { live = false; };
  }, []);
  return me;
}

/** Who is signed in, with settings and help behind it. */
function Profile({ rail, line, onLeave, onShortcuts }: { rail?: boolean; line: string; onLeave: (href: string) => void; onShortcuts: () => void }) {
  const me = useMe();
  return (
    <Menu label={me.name} width={rail ? 220 : 208} items={[
      { label: 'Settings', icon: Settings, onClick: () => onLeave('/admin/settings') },
      { label: 'Keyboard shortcuts', icon: Keyboard, onClick: onShortcuts },
      { label: 'View website', icon: ExternalLink, onClick: () => window.open('/', '_blank', 'noopener') },
    ]} trigger={({ onClick, open }) => (
      <button type="button" onClick={onClick} aria-haspopup="menu" aria-expanded={open} aria-label={`${me.name}: settings and help`} data-tip={rail ? me.name : undefined}
        className={`m-press flex items-center rounded-[10px] text-left hover:bg-mail-hover ${rail ? 'h-11 w-11 justify-center' : 'h-12 w-full gap-2.5 px-2'}`}>
        {me.picture
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={me.picture} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover" />
          : <Avatar name={me.name} className="h-8 w-8 text-xs" />}
        {!rail && <><span className="min-w-0 flex-1 leading-tight"><span className="block truncate text-[13px] font-semibold text-mail-ink">{me.name}</span><span className="block truncate text-xs text-mail-mute">{line}</span></span><ChevronsUpDown className="h-4 w-4 shrink-0 text-mail-mute" /></>}
      </button>
    )} />
  );
}

/** Folders, our addresses and totals. `rail` shows only icons, for tablets and narrow windows; `phone` is the sheet. */
export function FolderPane({ folder, folders, account, addresses, address, rail, phone, back, onFolder, onAddress, onCompose, onLeave, onShortcuts }: {
  folder: MailFolder; folders?: MailFolderCount[]; account?: string; addresses: string[]; address: string; rail?: boolean; phone?: boolean;
  /** The admin page to return to. */
  back: string;
  onFolder: (f: MailFolder) => void; onAddress: (a: string) => void; onCompose: () => void; onLeave: (href: string) => void; onShortcuts: () => void;
}) {
  const heading = 'px-2.5 pb-1.5 text-xs font-medium text-mail-mute';
  const id = useId(), still = useReducedMotion();
  /** The highlight glides to the chosen line. */
  const glide = (group: string, value: string) => <motion.span aria-hidden layoutId={`${id}${group}`} layoutDependency={value} transition={still ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 42 }} className="absolute inset-0 -z-10 bg-mail-select" style={{ borderRadius: 10 }} />;
  const item = (on: boolean) => `relative isolate flex w-full items-center rounded-[10px] text-left text-[13.5px] transition-colors ${on ? 'font-semibold text-mail-ink' : 'text-mail-soft hover:bg-mail-hover hover:text-mail-ink'}`;
  const total = folders?.reduce((n, f) => n + f.total, 0);

  return (
    <div className={`flex h-full min-h-0 flex-col ${rail ? 'm-strip items-center overflow-y-auto px-2 py-3' : 'px-2.5 py-3'}`}>
      {!phone && (
        <>
        <div className={`mb-2 flex shrink-0 items-center ${rail ? 'flex-col gap-0.5' : 'gap-1'}`}>
          <Link href={back} aria-label="Back to admin" data-tip={rail ? 'Back to admin' : undefined} className={`m-press flex items-center rounded-[10px] text-[13.5px] font-semibold text-mail-ink hover:bg-mail-hover ${rail ? 'h-11 w-11 justify-center' : 'h-10 min-w-0 flex-1 gap-2.5 px-2.5'}`}>
            <ArrowLeft className="h-[18px] w-[18px] shrink-0" />{!rail && 'Back to admin'}
          </Link>
          <ThemeButton />
        </div>
        <button type="button" onClick={onCompose} aria-label="Compose" data-tip={rail ? 'Compose' : 'Write a new mail'} data-keys="C"
          className={`m-press mb-3 flex shrink-0 items-center justify-center gap-2 rounded-xl bg-mail-accent text-[14px] font-semibold text-white hover:bg-mail-accent-hover active:bg-mail-accent-press ${rail ? 'h-11 w-11' : 'h-11 w-full'}`}>
          <PenLine className="h-[18px] w-[18px]" />{!rail && 'Compose'}
        </button>
        </>
      )}
      <nav aria-label="Mail folders" className={`shrink-0 space-y-0.5 ${rail ? '' : 'w-full'}`}>
        {MAIL_FOLDERS.map((f) => {
          const Icon = FOLDER_ICON[f];
          const info = folders?.find((x) => x.folder === f);
          const on = f === folder;
          // Only unread mail in Inbox and Spam asks for attention; the other numbers are plain totals.
          const fresh = f === 'inbox' || f === 'junk' ? info?.unseen || 0 : 0;
          const words = `${FOLDER_LABEL[f]}${info ? `, ${fresh ? `${fresh} unread, ` : ''}${info.total} in total` : ''}`;
          return (
            <button key={f} type="button" aria-current={on ? 'page' : undefined} aria-label={words} data-tip={rail ? words : undefined} onClick={() => onFolder(f)}
              className={`${item(on)} ${rail ? 'h-11 !w-11 justify-center' : 'h-9 gap-2.5 px-2.5 [@media(pointer:coarse)]:h-11'}`}>
              {on && glide('folder', f)}
              <Icon className={`h-[17px] w-[17px] shrink-0 ${on ? 'text-mail-tint-ink' : ''}`} strokeWidth={on ? 2.2 : 1.9} />
              {rail ? (fresh > 0 && <span aria-hidden className="absolute right-1 top-1 h-2 w-2 rounded-full bg-mail-accent" />) : (
                <>
                  <span className="min-w-0 flex-1 truncate">{FOLDER_LABEL[f]}</span>
                  {fresh > 0 && <span aria-hidden className="shrink-0 text-[12.5px] font-bold tabular-nums text-mail-ink">{fresh} unread</span>}
                  {!!info?.total && <span aria-hidden className="shrink-0 text-xs font-normal tabular-nums text-mail-mute">{fresh > 0 ? `of ${info.total}` : info.total}</span>}
                </>
              )}
            </button>
          );
        })}
      </nav>

      {!rail && !phone && (
        <div className="m-scroll mt-5 min-h-0 flex-1 overflow-y-auto">
          <h2 className={heading}>Our addresses</h2>
          <div role="group" aria-label="Show mails for one address" className="space-y-0.5">
            {['', ...addresses].map((a) => (
              <button key={a || 'all'} type="button" aria-pressed={address === a} title={a || undefined} onClick={() => onAddress(a)} className={`${item(address === a)} h-8 gap-2.5 px-2.5 [@media(pointer:coarse)]:h-11`}>
                {address === a && glide('address', a)}
                {a ? <Avatar name={a} id={a} className="h-5 w-5 text-[9px]" /> : <Mail className="mx-0.5 h-4 w-4 shrink-0" />}
                <span className="min-w-0 flex-1 truncate text-[13px]">{a ? <>{a.split('@')[0]}<span className="text-mail-mute">@</span></> : 'All addresses'}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {rail && <span className="flex-1" />}

      {phone
        ? !!total && <p className="mt-3 border-t border-mail-line px-2.5 pb-2 pt-3 text-xs leading-relaxed text-mail-mute"><span className="block truncate text-mail-soft">{account}</span>{total.toLocaleString('en-IN')} mails in all folders</p>
        : <div className={`shrink-0 ${rail ? 'pt-2' : 'mt-3 border-t border-mail-line pt-2'}`}><Profile rail={rail} line={total ? `${total.toLocaleString('en-IN')} mails in total` : account || ''} onLeave={onLeave} onShortcuts={onShortcuts} /></div>}
    </div>
  );
}
