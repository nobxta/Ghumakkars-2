import type { Person, TemplateInfo, TripCard } from '@/lib/newsletter/types';

export interface Setup { templates: TemplateInfo[]; people: Person[]; trips: TripCard[]; today: string; me: string }
export interface Drawn { subject: string; html: string; kb: number; problem: string | null }

export async function news<T>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/admin/newsletter/${path}`, {
      cache: 'no-store', method: init.method, signal: init.signal,
      ...(init.body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(init.body) } : {}),
    });
  } catch (e) {
    if (init.signal?.aborted) throw e;
    throw new Error('No connection to the server.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `The server answered with an error (${res.status}).`);
  return data as T;
}

export const message = (e: unknown) => (e instanceof Error && e.message ? e.message : 'Something went wrong.');
export const people = (n: number) => `${n.toLocaleString('en-IN')} ${n === 1 ? 'person' : 'people'}`;
