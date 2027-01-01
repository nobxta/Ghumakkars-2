import CopyButton from './CopyButton';
import s from './b2b.module.css';

/* Text in quotes (a name when a colon follows), then words and numbers of the language. */
const PARTS = /("(?:\\.|[^"\\\n])*")(\s*:)?|\b(true|false|null|const|await|curl)\b|(\b\d+(?:\.\d+)?\b)/g;

function colour(code: string) {
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const m of Array.from(code.matchAll(PARTS))) {
    const at = m.index ?? 0;
    const word = m[1] ?? m[0];
    out.push(code.slice(last, at), <span key={at} className={m[1] ? (m[2] ? s.codeName : s.codeText) : s.codeWord}>{word}</span>);
    last = at + word.length;
  }
  return [...out, code.slice(last)];
}

/** A piece of code with its name and a copy button. */
export function Code({ name, children }: { name: string; children: string }) {
  return (
    <div className={s.code}>
      <div><span>{name}</span><CopyButton text={children} className={s.copy} /></div>
      <pre tabIndex={0}>{colour(children)}</pre>
    </div>
  );
}

/** The address of one call. */
export function Call({ method, path, base }: { method: 'GET' | 'POST'; path: string; base: string }) {
  return (
    <div className={s.call}>
      <code><b data-post={method === 'POST' || undefined}>{method}</b> {path}</code>
      <CopyButton text={base + path} label="Copy link" />
    </div>
  );
}
