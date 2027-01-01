import { b2bDb } from './db';

/** What happened on the B2B side, for Admin → B2B → Logs. */

export type LogKind = 'booking' | 'payment' | 'seller' | 'trip' | 'api' | 'setting';
/** Who did it: us in the admin, the seller in their panel, or their website with an API key. */
export type LogActor = 'admin' | 'seller' | 'api';

export interface LogEntry {
  kind: LogKind;
  actor: LogActor;
  message: string;
  failed?: boolean;
  account_id?: string | null;
  booking_id?: string | null;
}

/** Never throws: a missing line in the log must not undo what was done. */
export async function logB2B(entry: LogEntry): Promise<void> {
  try {
    const { error } = await b2bDb().from('b2b_logs').insert({ ...entry, message: entry.message.slice(0, 400) });
    if (error) console.error('B2B log line not saved:', error);
  } catch (e) {
    console.error('B2B log line not saved:', e);
  }
}
