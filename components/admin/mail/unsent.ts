import type { ComposeStart } from './MailComposer';

/**
 * The mail that is being written, kept in this browser tab. A reload, a crash or a phone
 * that closes the page in the background brings it back; sending, closing or throwing it away clears it.
 */
export interface Unsent {
  fromName: string;
  /** The server sends a mail with the same key only once, also after a reload in the middle of sending. */
  key: string;
  changed: boolean;
  size: 'window' | 'small' | 'full';
  /** Names of files from this computer: a browser cannot attach them again by itself. */
  files: string[];
}

const KEY = 'gk_mail_unsent';

export function saveUnsent(start: ComposeStart & { again: Unsent }) {
  try { sessionStorage.setItem(KEY, JSON.stringify(start)); } catch { /* storage blocked or full */ }
}

export function clearUnsent() {
  try { sessionStorage.removeItem(KEY); } catch { /* storage blocked */ }
}

export function readUnsent(): ComposeStart | null {
  try {
    const mail = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    return mail?.again && typeof mail.html === 'string' ? mail : null;
  } catch { return null; }
}
