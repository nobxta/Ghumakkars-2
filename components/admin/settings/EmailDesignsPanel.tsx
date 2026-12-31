'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Eye, Loader2, Monitor, Send, Smartphone } from 'lucide-react';
import { LoadError, PanelSkeleton, Section, Sheet, btn, inputCls } from '@/components/admin/settings/ui';

type Design = { id: string; name: string; about: string };
type Kind = { id: string; name: string; when: string; group: string; designs: Design[]; chosen: string[] };
type Catalog = { problem: string | null; me: string; groups: string[]; kinds: Kind[] };
type Samples = { subject: string; previews: Record<string, string> };
type Notify = (message: string, type?: 'success' | 'error') => void;

async function call<T>(query = '', init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/admin/email-designs${query}`, { cache: 'no-store', ...init });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data as T;
}

/** The last address a test went to, so it is not typed again for every design. */
const LAST_TO = 'ghumakkars-test-email-to';
const lastTo = () => { try { return localStorage.getItem(LAST_TO) || ''; } catch { return ''; } };
const rememberTo = (to: string) => { try { localStorage.setItem(LAST_TO, to); } catch { /* private window */ } };

const message = (e: unknown) => (e instanceof Error && e.message ? e.message : 'Something went wrong');

/** Settings → Emails: every automatic email, and which design (or designs) it uses. */
export function EmailDesignsPanel({ notify }: { notify: Notify }) {
  const router = useRouter();
  const pathname = usePathname();
  const open = useSearchParams().get('email');

  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setError('');
    try {
      setCatalog(await call<Catalog>());
    } catch (e) {
      setError(message(e));
    }
  }, []);
  useEffect(() => void load(), [load]);

  // One save after the other, so a quick second click never overtakes the first.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const setChosen = (id: string, chosen: string[]) =>
    setCatalog((c) => c && { ...c, kinds: c.kinds.map((k) => (k.id === id ? { ...k, chosen } : k)) });
  const toggle = (kind: Kind, design: string) => {
    const next = kind.chosen.includes(design) ? kind.chosen.filter((d) => d !== design) : kind.designs.map((d) => d.id).filter((d) => d === design || kind.chosen.includes(d));
    if (!next.length) return notify('One design has to stay on. Pick another one first.', 'error');
    setChosen(kind.id, next);
    queue.current = queue.current.then(async () => {
      try {
        await call('', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: kind.id, designs: next }) });
        notify('Saved');
      } catch (e) {
        notify(message(e), 'error');
        await load(); // show what is really saved
      }
    });
  };

  if (error) return <LoadError what="the emails" error={error} onRetry={load} />;
  if (!catalog) return <PanelSkeleton />;

  const kind = catalog.kinds.find((k) => k.id === open);
  const go = (id: string | null) => {
    router.push(`${pathname}?tab=emails${id ? `&email=${id}` : ''}`, { scroll: false });
  };

  return (
    <>
      {catalog.problem && (
        <p role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-800">
          Saved choices can&apos;t be read right now, so every email uses its standard design. The database said: {catalog.problem}
        </p>
      )}
      {kind ? (
        <KindDesigns key={kind.id} kind={kind} me={catalog.me} onBack={() => go(null)} onToggle={(d) => toggle(kind, d)} notify={notify} />
      ) : (
        catalog.groups.map((group) => (
          <Section key={group} title={group} flush>
            <ul className="divide-y divide-slate-100 border-t border-slate-100">
              {catalog.kinds.filter((k) => k.group === group).map((k) => (
                <li key={k.id}>
                  <button
                    type="button"
                    onClick={() => go(k.id)}
                    className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 text-left transition hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-purple-300 sm:grid-cols-[minmax(0,1fr)_minmax(0,240px)_auto] sm:px-5"
                  >
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-slate-900">{k.name}</span>
                      <span className="mt-0.5 block text-[13px] leading-snug text-slate-500">{k.when}</span>
                    </span>
                    <span className="order-last col-span-2 text-[13px] font-medium text-purple-700 sm:order-none sm:col-span-1 sm:text-right">
                      {k.designs.filter((d) => k.chosen.includes(d.id)).map((d) => d.name).join(', ')}
                    </span>
                    <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          </Section>
        ))
      )}
    </>
  );
}

function KindDesigns({ kind, me, onBack, onToggle, notify }: {
  kind: Kind;
  me: string;
  onBack: () => void;
  onToggle: (design: string) => void;
  notify: Notify;
}) {
  const [samples, setSamples] = useState<Samples | null>(null);
  const [error, setError] = useState('');
  const [shown, setShown] = useState<string | null>(null);
  const load = useCallback(async () => {
    setError('');
    try {
      setSamples(await call<Samples>(`?kind=${kind.id}`));
    } catch (e) {
      setError(message(e));
    }
  }, [kind.id]);
  useEffect(() => void load(), [load]);
  const close = useCallback(() => setShown(null), []);

  const several = kind.chosen.length > 1;
  return (
    <>
      <div>
        <button type="button" onClick={onBack} className="-ml-2 inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-purple-100">
          <ArrowLeft className="h-4 w-4" aria-hidden /> All emails
        </button>
        <h2 className="mt-1 text-lg font-bold text-slate-950">{kind.name}</h2>
        <p className="mt-0.5 text-sm leading-relaxed text-slate-500">
          {kind.when}. {several ? `${kind.chosen.length} designs are on: each email uses one of them at random.` : 'These designs are made for this email only. Turn on more than one and each email uses one of them at random.'}
        </p>
      </div>

      {error ? (
        <LoadError what="the previews" error={error} onRetry={load} />
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3">
          {kind.designs.map(({ id: d, name, about }) => {
            const on = kind.chosen.includes(d);
            return (
              <li key={d} className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-white transition-shadow ${on ? 'border-purple-600 ring-1 ring-purple-600' : 'border-slate-200'}`}>
                <button
                  type="button"
                  onClick={() => setShown(d)}
                  disabled={!samples}
                  aria-label={`Preview ${name}`}
                  className="group relative block w-full border-b border-slate-100 bg-slate-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-purple-200"
                >
                  {samples ? <Thumb html={samples.previews[d]} /> : <span className="block aspect-[4/5] w-full animate-pulse bg-slate-100" />}
                  <span className="absolute bottom-2 right-2 inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 group-hover:text-purple-700">
                    <Eye className="h-3.5 w-3.5" aria-hidden /> Preview
                  </span>
                </button>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => onToggle(d)}
                  className="flex flex-1 items-start gap-2.5 p-3 text-left transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-purple-200 sm:p-3.5"
                >
                  <span className={`mt-px flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-md border ${on ? 'border-purple-600 bg-purple-600 text-white' : 'border-slate-300 bg-white'}`}>
                    {on && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-slate-900">{name}</span>
                    <span className="mt-0.5 hidden text-[13px] leading-snug text-slate-500 sm:block">{about}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {samples && shown && (
        <Preview
          kind={kind}
          me={me}
          design={shown}
          samples={samples}
          onMove={setShown}
          onClose={close}
          onToggle={onToggle}
          notify={notify}
        />
      )}
    </>
  );
}

/** The real mail, 620px wide, shrunk to the card. */
function Thumb({ html }: { html: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [scale, setScale] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setScale(el.clientWidth / 620));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return (
    <span ref={ref} className="relative block aspect-[4/5] w-full overflow-hidden">
      {scale > 0 && (
        <iframe
          title=""
          aria-hidden
          tabIndex={-1}
          sandbox=""
          loading="lazy"
          scrolling="no"
          srcDoc={html}
          className="pointer-events-none absolute left-0 top-0 h-[776px] w-[621px] origin-top-left border-0"
          style={{ transform: `scale(${scale})` }}
        />
      )}
    </span>
  );
}

function Preview({ kind, me, design, samples, onMove, onClose, onToggle, notify }: {
  kind: Kind;
  me: string;
  design: string;
  samples: Samples;
  onMove: (design: string) => void;
  onClose: () => void;
  onToggle: (design: string) => void;
  notify: Notify;
}) {
  const [phone, setPhone] = useState(false);
  const [sending, setSending] = useState(false);
  const [to, setTo] = useState(() => lastTo() || me);
  const on = kind.chosen.includes(design);
  const at = kind.designs.findIndex((d) => d.id === design);
  const { name } = kind.designs[at];
  const move = (step: number) => onMove(kind.designs[(at + step + kind.designs.length) % kind.designs.length].id);

  const sendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      const sent = await call<{ to: string }>('', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: kind.id, design, to }) });
      rememberTo(sent.to);
      notify(`Test email sent to ${sent.to}`);
    } catch (e) {
      notify(message(e), 'error');
    } finally {
      setSending(false);
    }
  };

  const view = (isPhone: boolean, label: string, Icon: React.ElementType) => (
    <button
      type="button"
      aria-pressed={phone === isPhone}
      onClick={() => setPhone(isPhone)}
      className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-purple-100 ${phone === isPhone ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}
    >
      <Icon className="h-4 w-4" aria-hidden /> {label}
    </button>
  );

  return (
    <Sheet
      open
      wide
      title={name}
      onClose={onClose}
      footer={
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => move(-1)} className={btn.icon} aria-label="Previous design"><ChevronLeft className="h-4 w-4" /></button>
          <button type="button" onClick={() => move(1)} className={btn.icon} aria-label="Next design"><ChevronRight className="h-4 w-4" /></button>
          <form onSubmit={sendTest} className="order-first flex w-full gap-2 sm:order-none sm:ml-auto sm:w-auto">
            <input
              type="email"
              required
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="Any email address"
              aria-label="Send the test to"
              autoComplete="off"
              className={`${inputCls} !h-10 min-w-0 flex-1 sm:w-72`}
            />
            <button type="submit" disabled={sending} className={`${btn.secondary} shrink-0`}>
              {sending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
              Send test
            </button>
          </form>
          <button type="button" onClick={() => onToggle(design)} className={`${on ? btn.secondary : btn.primary} ml-auto sm:ml-0`}>
            {on ? 'Turn off' : 'Use this'}
          </button>
        </div>
      }
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 flex-1 text-sm text-slate-600"><span className="text-slate-500">Subject:</span> <span className="font-semibold text-slate-900">{samples.subject}</span></p>
        <div className="hidden rounded-xl bg-slate-100 p-1 sm:flex">
          {view(false, 'Computer', Monitor)}
          {view(true, 'Phone', Smartphone)}
        </div>
      </div>
      <iframe
        key={`${design}-${phone}`}
        title={`${kind.name}, ${name}`}
        sandbox="allow-popups"
        srcDoc={samples.previews[design].replace('<head>', '<head><base target="_blank">')}
        className={`mx-auto block h-[62dvh] rounded-xl border border-slate-200 bg-white ${phone ? 'w-[375px] max-w-full' : 'w-full'}`}
      />
      <p className="mt-2 text-[13px] text-slate-500">Shown with made-up booking details.</p>
    </Sheet>
  );
}
