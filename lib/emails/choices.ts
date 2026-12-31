import { createAdminClient } from '@/lib/supabase/admin';
import { KINDS, validDesigns } from './catalog';
import type { DesignId, MailKind } from './types';

/** Saved as { booking_confirmed: ['boarding_pass', 'summit'], ... } in admin_general_settings.email_designs. */
export type Choices = Record<MailKind, DesignId[]>;

const row = () => createAdminClient({ fresh: true }).from('admin_general_settings');
const complete = (saved: any) =>
  Object.fromEntries((Object.keys(KINDS) as MailKind[]).map((k) => [k, validDesigns(k, saved?.[k])])) as Choices;

async function readSaved() {
  const { data, error } = await row().select('email_designs').eq('id', 1).abortSignal(AbortSignal.timeout(4000)).maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.email_designs || {}) as Record<string, unknown>;
}

export async function getChoices(): Promise<{ choices: Choices; problem: string | null }> {
  try {
    return { choices: complete(await readSaved()), problem: null };
  } catch (e) {
    return { choices: complete(null), problem: e instanceof Error ? e.message : 'Unknown error' };
  }
}

export async function saveChoice(kind: MailKind, designs: DesignId[]): Promise<void> {
  const next = { ...(await readSaved()), [kind]: designs };
  const { data, error } = await row().update({ email_designs: next }).eq('id', 1).select('id');
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error('The settings row is missing in the database.');
}

/** The design for one mail. With several picked, one of them at random. A mail never fails because of its look. */
export async function pickDesign(kind: MailKind): Promise<DesignId> {
  const { choices, problem } = await getChoices();
  if (problem) console.warn(`[Email] Saved designs could not be read, using the standard one: ${problem}`);
  const list = choices[kind];
  return list[Math.floor(Math.random() * list.length)];
}
