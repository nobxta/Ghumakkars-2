'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import Ask from './Ask';
import { useSave } from './useSave';
import s from './b2b.module.css';

/** Only while the booking waits for us. */
export default function CancelBooking({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { busy, error, save } = useSave();
  const cancel = async () => {
    if (!(await save('cancel', 'DELETE', `/api/b2b/bookings/${id}`))) return;
    setOpen(false);
    router.refresh();
  };
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`btn ${s.undo}`}>Cancel this booking</button>
      {open && (
        <Ask title="Cancel this booking?" text={`${name} will not travel, and the seats are given back.`}
          yes="Cancel booking" wait="Cancelling…" busy={!!busy} error={error} onYes={cancel} onNo={() => setOpen(false)} />
      )}
    </>
  );
}
