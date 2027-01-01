'use client';

import { useRouter } from 'next/navigation';
import { useSave } from './useSave';
import s from './b2b.module.css';

/** For sellers who joined before there were rules. */
export default function Agree() {
  const router = useRouter();
  const { busy, error, save } = useSave();
  return (
    <>
      <button type="button" disabled={!!busy} className="btn btn-primary" onClick={async () => { if (await save('rules', 'POST', '/api/b2b/rules')) router.refresh(); }}>{busy ? 'Saving…' : 'I agree'}</button>
      {error && <p role="alert" className={s.problem}>{error}</p>}
    </>
  );
}
