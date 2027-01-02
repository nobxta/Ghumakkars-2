'use client';

import { useState } from 'react';
import { ArrowLeft, Columns3, Download, FileText, Printer, Sheet } from 'lucide-react';
import {
  COLUMNS, WHO, NothingToExport, chosenColumns, everyTraveller, everything, fullReport, moneySummary, paidCustomers, printList, seatLocked,
  toCollect, travelList, type ColumnKey, type Source, type Who,
} from './exports';
import { Chip, Segments } from './Fields';
import { Panel } from './Panel';
import s from './trip.module.css';

type Make = (source: Source) => void | Promise<void>;
const LISTS: [string, [string, string, Make][]][] = [
  ['PDF, ready to print', [
    ['Travel list', 'For the trip leader. Names, phones and pickups, no money.', travelList],
    ['Payments to collect', 'Who still has to pay, the most first.', toCollect],
    ['Full report', 'Everyone, with what they paid and owe.', fullReport],
  ]],
  ['Excel sheet', [
    ['Every traveller', 'One line per person, with emergency contacts.', everyTraveller],
    ['Seat locked', 'Paid and still to pay.', seatLocked],
    ['Paid customers', 'Everyone who has paid something.', paidCustomers],
    ['Money', 'Received, to collect and how many booked.', moneySummary],
    ['All bookings', 'Every detail, cancelled ones included.', everything],
  ]],
];
const FIRST: ColumnKey[] = ['name', 'phone', 'gender', 'passengers', 'pax', 'status', 'addons'];

interface Props { source: Source; about: string; onClose: () => void; onDone: (message: string) => void }

export function Downloads({ source, about, onClose, onDone }: Props) {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [own, setOwn] = useState(false);
  const [who, setWho] = useState<Who>('all');
  const [columns, setColumns] = useState<ColumnKey[]>(FIRST);


  const make = async (name: string, run: () => void | Promise<void>, close: () => void, done = `${name} downloaded`, button = name) => {
    setBusy(button);
    setError('');
    try {
      await run();
      if (done) onDone(done);
      close();
    } catch (err) {
      if (!(err instanceof NothingToExport)) console.error('Export failed:', err);
      setError(err instanceof NothingToExport ? err.message : `${name} could not be made. Check your internet and try again.`);
      setBusy('');
    }
  };

  return (
    <Panel title={own ? 'Choose your columns' : 'Download a list'} sub={about} onClose={onClose}>
      {(close) => (
        <>
          {error && <p className={s.problem} role="alert">{error}</p>}
          {!own ? (
            <>
              {LISTS.map(([title, rows]) => (
                <div key={title} className={s.lists}>
                  <h3>{title.startsWith('PDF') ? <FileText aria-hidden data-tint="rose" /> : <Sheet aria-hidden data-tint="green" />}{title}</h3>
                  <div>{rows.map(([name, about, run]) => (
                    <button key={name} type="button" className="no-min-touch" disabled={!!busy} aria-busy={busy === name} onClick={() => make(name, () => run(source), close)}>
                      <b>{busy === name ? 'Making it…' : name}</b><span>{about}</span>{busy === name ? <i className={s.spin} /> : <Download aria-hidden />}
                    </button>
                  ))}</div>
                </div>
              ))}
              <div className={s.end}>
                <button type="button" className={s.button} disabled={!!busy} aria-busy={busy === 'The list'} onClick={() => make('The list', () => printList(source), close, '')}><Printer aria-hidden />Print</button>
                <button type="button" className={s.button} disabled={!!busy} onClick={() => { setError(''); setOwn(true); }}><Columns3 aria-hidden />Choose columns</button>
              </div>
            </>
          ) : (
            // Ticking a column is nothing to lose, so closing does not ask.
            <div onInput={(e) => e.stopPropagation()}>
              <Segments label="Who" value={who} choices={WHO} onChange={(next) => setWho(next as Who)} />
              <h3 className={`${s.label} mt-4`}>Columns</h3>
              <div className={s.chips}>
                {COLUMNS.map(([key, label]) => (
                  <Chip key={key} on={columns.includes(key)} onChange={(on) => setColumns((all) => (on ? [...all, key] : all.filter((k) => k !== key)))}>
                    {label === 'Add-ons (Rs)' ? 'Add-ons price' : label.replace(' (Rs)', '')}
                  </Chip>
                ))}
              </div>
              {!columns.length && <p className={s.soft}>Choose at least one column.</p>}
              <div className={s.end}>
                <button type="button" className={s.button} disabled={!!busy} onClick={() => { setError(''); setOwn(false); }}><ArrowLeft aria-hidden />Back</button>
                <button type="button" className={s.button} disabled={!!busy || !columns.length} aria-busy={busy === 'csv'} onClick={() => make('Your list', () => chosenColumns(source, columns, who, 'csv'), close, undefined, 'csv')}><Sheet aria-hidden />Excel</button>
                <button type="button" className={`${s.button} ${s.main}`} disabled={!!busy || !columns.length} aria-busy={busy === 'pdf'} onClick={() => make('Your list', () => chosenColumns(source, columns, who, 'pdf'), close, undefined, 'pdf')}><FileText aria-hidden />PDF</button>
              </div>
            </div>
          )}
        </>
      )}
    </Panel>
  );
}
