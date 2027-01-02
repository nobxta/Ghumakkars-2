'use client';

import { useState } from 'react';
import { X, Plus } from 'lucide-react';
import { DAY_NAMES, formatDeparture, normalizeCustomDates, toDateString, tripDepartures } from '@/lib/recurrence';

/** One date as typed in the form. Empty: as on the trip. */
export interface DateDraft { price: string; seats: string; off: boolean }

/** Every upcoming date of the form, also the ones that are switched off. */
export const formDepartures = (weekly: boolean, day: string, weeksAhead: string, customDates: string[]) =>
  tripDepartures({ is_recurring: true, recurrence_day: weekly ? parseInt(day) : null, recurrence_weeks_ahead: parseInt(weeksAhead) || 4, custom_dates: customDates });

/**
 * Admin editor for how a trip departs:
 *  - Single trip: one fixed start/end (handled by the parent page's date fields)
 *  - Multiple departures: weekly rule and/or hand-picked dates, in any combination.
 */
interface Props {
  isMulti: boolean;
  onIsMultiChange: (v: boolean) => void;
  weeklyEnabled: boolean;
  onWeeklyEnabledChange: (v: boolean) => void;
  recurrenceDay: string;
  onRecurrenceDayChange: (v: string) => void;
  weeksAhead: string;
  onWeeksAheadChange: (v: string) => void;
  customDates: string[];
  onCustomDatesChange: (v: string[]) => void;
  durationDays: string;
  onDurationDaysChange: (v: string) => void;
  /** What single dates have of their own. */
  dateDrafts: Record<string, DateDraft>;
  onDateDraftChange: (date: string, draft: DateDraft) => void;
  usualPrice: string;
  usualSeats: string;
}

const NO_DRAFT: DateDraft = { price: '', seats: '', off: false };
/** Dates shown before "Show all". */
const FIRST = 8;

const inputCls = 'field';

export default function DepartureScheduleEditor(p: Props) {
  const [pending, setPending] = useState('');
  const tomorrow = (() => { const d = new Date(); d.setDate(d.getDate() + 1); return toDateString(d); })();

  const addDate = () => {
    if (!pending) return;
    p.onCustomDatesChange(normalizeCustomDates([...p.customDates, pending]));
    setPending('');
  };

  const [showAll, setShowAll] = useState(false);
  const dates = p.isMulti ? formDepartures(p.weeklyEnabled, p.recurrenceDay, p.weeksAhead, p.customDates) : [];
  const onSale = dates.filter((d) => !p.dateDrafts[d]?.off).length;
  const shown = showAll || dates.length <= FIRST + 1 ? dates : dates.slice(0, FIRST);

  return (
    <div className="p-4 rounded-xl border-2 border-purple-200 bg-purple-50/50 space-y-4">
      <div>
        <p className="text-sm font-bold text-gray-900 mb-2">How does this trip depart?</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {[
            { v: false, title: '📅 Single trip', desc: 'One fixed start and end date.' },
            { v: true, title: '🔁 Multiple departures', desc: 'Weekly, hand-picked dates, or both. Travellers pick a date when booking.' },
          ].map((o) => (
            <button
              key={String(o.v)}
              type="button"
              role="radio"
              aria-checked={p.isMulti === o.v}
              onClick={() => p.onIsMultiChange(o.v)}
              className={`no-min-touch text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 p-3 rounded-lg border-2 transition-all ${p.isMulti === o.v ? 'border-purple-600 bg-white shadow-sm' : 'border-gray-200 bg-white/60 hover:border-purple-300'}`}
            >
              <span className="font-semibold text-gray-900 text-sm">{o.title}</span>
              <p className="text-xs text-gray-600 mt-0.5">{o.desc}</p>
            </button>
          ))}
        </div>
      </div>

      {p.isMulti && (
        <>
          {/* Weekly rule */}
          <div className="rounded-lg bg-white border border-gray-200 p-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                role="switch"
                aria-checked={p.weeklyEnabled}
                aria-label="Repeat every week"
                onClick={() => p.onWeeklyEnabledChange(!p.weeklyEnabled)}
                className="switch"
              >
                <span />
              </button>
              <button type="button" onClick={() => p.onWeeklyEnabledChange(!p.weeklyEnabled)} className="no-min-touch font-semibold text-sm text-gray-900">
                Repeat every week
              </button>
            </div>
            {p.weeklyEnabled && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">Departs every</label>
                  <select value={p.recurrenceDay} onChange={(e) => p.onRecurrenceDayChange(e.target.value)} className={inputCls}>
                    {DAY_NAMES.map((d, i) => <option key={i} value={i}>{d}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">Bookable weeks ahead</label>
                  <input type="number" min="1" max="26" value={p.weeksAhead} onChange={(e) => p.onWeeksAheadChange(e.target.value)} className={inputCls} />
                </div>
              </div>
            )}
          </div>

          {/* Custom dates */}
          <div className="rounded-lg bg-white border border-gray-200 p-3">
            <p className="font-semibold text-sm text-gray-900">Pick specific dates</p>
            <p className="text-xs text-gray-500 mb-2">Add any extra departure dates — on their own or on top of the weekly rule.</p>
            <div className="flex gap-2">
              <input
                type="date"
                min={tomorrow}
                value={pending}
                onChange={(e) => setPending(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addDate(); } }}
                className={inputCls}
              />
              <button
                type="button"
                onClick={addDate}
                disabled={!pending}
                className="btn btn-primary"
              >
                <Plus /> Add date
              </button>
            </div>
            {p.customDates.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-3">
                {p.customDates.map((d) => {
                  const past = d < tomorrow;
                  return (
                    <span key={d} className={`inline-flex h-7 items-center gap-1 pl-2.5 pr-1 rounded-full text-xs font-medium ${past ? 'bg-gray-100 text-gray-400 line-through' : 'bg-purple-100 text-purple-800'}`}>
                      {formatDeparture(d, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
                      <button
                        type="button"
                        aria-label={`Remove ${d}`}
                        title="Remove"
                        onClick={() => p.onCustomDatesChange(p.customDates.filter((x) => x !== d))}
                        className="btn btn-sm btn-icon !h-5 !w-5 !rounded-full hover:bg-purple-200"
                      >
                        <X className="!h-3 !w-3" />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">Days on trip (sets return date)</label>
              <input type="number" min="1" max="30" value={p.durationDays} onChange={(e) => p.onDurationDaysChange(e.target.value)} className={inputCls} />
            </div>
          </div>
          <p className="text-[11px] text-gray-500">
            <strong>Days on trip</strong> is used to auto-calculate each return date (departure + {p.durationDays || 'N'} days). The wording travellers see comes from <strong>Duration Display</strong> below. Seats count per departure.
          </p>

          {/* Each date: on sale or not, its own price and seats */}
          <div className="rounded-lg bg-white border border-gray-200 p-3">
            <p className="font-semibold text-sm text-gray-900">Your dates</p>
            <p className="text-xs text-gray-500">
              Travellers can book {onSale} of {dates.length} date{dates.length === 1 ? '' : 's'}. Leave price and seats empty to use the trip&apos;s own. Switch a date off to stop new bookings for it; people already booked stay.
            </p>
            {dates.length === 0 ? (
              <p className="mt-2 text-xs text-red-600">Turn on weekly or add at least one future date.</p>
            ) : (
              <>
                <div aria-hidden className="mt-3 hidden grid-cols-[minmax(0,1fr)_8.5rem_7rem] gap-3 text-xs font-semibold text-gray-600 sm:grid">
                  <span>Date</span><span>Price per person</span><span>Seats</span>
                </div>
                <ul className="mt-1 divide-y divide-gray-100">
                  {shown.map((date) => {
                    const draft = p.dateDrafts[date] || NO_DRAFT;
                    const change = (part: Partial<DateDraft>) => p.onDateDraftChange(date, { ...draft, ...part });
                    const label = formatDeparture(date);
                    return (
                      <li key={date} className="grid grid-cols-2 items-center gap-x-3 gap-y-2 py-2.5 sm:grid-cols-[minmax(0,1fr)_8.5rem_7rem]">
                        <div className="col-span-2 flex items-center gap-3 sm:col-span-1">
                          <button type="button" role="switch" aria-checked={!draft.off} aria-label={`Sell ${label}`} onClick={() => change({ off: !draft.off })} className="switch"><span /></button>
                          <span className={`text-sm font-semibold ${draft.off ? 'text-gray-500' : 'text-gray-900'}`}>{label}{draft.off && <span className="ml-2 text-xs font-medium">Off</span>}</span>
                        </div>
                        <label className="block">
                          <span className="mb-1 block text-xs text-gray-600 sm:sr-only">Price<span className="sr-only"> on {label}</span></span>
                          <input type="number" inputMode="decimal" min="1" step="any" value={draft.price} disabled={draft.off} placeholder={p.usualPrice || 'As the trip'}
                            onChange={(e) => change({ price: e.target.value })} className={inputCls} />
                        </label>
                        <label className="block">
                          <span className="mb-1 block text-xs text-gray-600 sm:sr-only">Seats<span className="sr-only"> on {label}</span></span>
                          <input type="number" inputMode="numeric" min="1" step="1" value={draft.seats} disabled={draft.off} placeholder={p.usualSeats || 'No limit'}
                            onChange={(e) => change({ seats: e.target.value })} className={inputCls} />
                        </label>
                      </li>
                    );
                  })}
                </ul>
                {shown.length < dates.length && (
                  <button type="button" onClick={() => setShowAll(true)} className="btn btn-secondary btn-sm mt-2">Show all {dates.length} dates</button>
                )}
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** Validation message for the multi-departure settings, or null when valid. */
export function validateDepartureSchedule(weeklyEnabled: boolean, customDates: string[], durationDays: string): string | null {
  if (!durationDays || parseInt(durationDays) < 1) return 'Please set the trip length in days';
  const tomorrow = (() => { const d = new Date(); d.setDate(d.getDate() + 1); return toDateString(d); })();
  if (!weeklyEnabled && !customDates.some((d) => d >= tomorrow)) {
    return 'Turn on weekly departures or add at least one future date';
  }
  return null;
}

export { DAY_NAMES };
