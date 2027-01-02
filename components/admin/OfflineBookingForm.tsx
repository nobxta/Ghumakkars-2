'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Contact, MapPin, Package, Plus, Users, Wallet } from 'lucide-react';
import { formatDeparture, tripDepartures, type DateSettings } from '@/lib/recurrence';
import { listPriceOn } from '@/lib/trip-price';
import {
  addonsOn,
  computeSelections,
  formatINR,
  priceRuleLabel,
  usesPassengerSelection,
  usesQuantity,
  withRequiredSelections,
  type AddonSelection,
  type TripAddon,
} from '@/lib/addons';
import { Chip, Count, Field, Pick, Segments } from './trip/Fields';
import s from './trip/trip.module.css';

type OfflineTrip = {
  id: string;
  title: string;
  destination?: string | null;
  start_date?: string | null;
  postponed_to_date?: string | null;
  discounted_price?: number | string | null;
  seat_lock_price?: number | string | null;
  duration_days?: number | string | null;
  is_recurring?: boolean | null;
  recurrence_day?: number | null;
  recurrence_weeks_ahead?: number | null;
  custom_dates?: string[] | null;
  date_settings?: DateSettings | null;
  pickup_points?: string[] | null;
  addons_enabled?: boolean | null;
  booking_disabled?: boolean | null;
  status?: string | null;
};

type PassengerDraft = {
  pid: string;
  name: string;
  age: string;
  gender: string;
  phone: string;
};

const makePassenger = (index: number): PassengerDraft => ({
  pid: index === 0 ? 'primary' : `offline_${index}`,
  name: '',
  age: '',
  gender: '',
  phone: '',
});

type Wrong = Partial<Record<'trip' | 'date' | 'name' | 'phone' | 'price' | 'paid' | 'addons', string>>;

export default function OfflineBookingForm({
  initialTrip,
  initialDate,
  lockTrip = false,
  onCreated,
}: {
  initialTrip?: OfflineTrip | null;
  /** The departure to start with, when it is still on sale. */
  initialDate?: string;
  lockTrip?: boolean;
  onCreated?: (booked?: { name: string; people: number; date: string }) => void | Promise<void>;
}) {
  const [trips, setTrips] = useState<OfflineTrip[]>(initialTrip ? [initialTrip] : []);
  const [tripId, setTripId] = useState(initialTrip?.id || '');
  const [allAddons, setAddons] = useState<TripAddon[]>([]);
  const [loadingTrips, setLoadingTrips] = useState(!initialTrip && !lockTrip);
  const [submitting, setSubmitting] = useState(false);
  const [participants, setParticipants] = useState(1);
  const [passengers, setPassengers] = useState<PassengerDraft[]>([makePassenger(0)]);
  const [departureDate, setDepartureDate] = useState(initialDate || '');
  const [wrong, setWrong] = useState<Wrong>({});
  const [failed, setFailed] = useState('');
  const [tripsFailed, setTripsFailed] = useState(false);
  const [addonsFailed, setAddonsFailed] = useState(false);
  const box = useRef<HTMLFormElement>(null);
  const [pickupPoint, setPickupPoint] = useState('');
  const [paymentState, setPaymentState] = useState<'paid' | 'partial' | 'unpaid'>('partial');
  const [packagePrice, setPackagePrice] = useState('');
  const [packagePriceEdited, setPackagePriceEdited] = useState(false);
  const [amountPaid, setAmountPaid] = useState('');
  const [emergencyName, setEmergencyName] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [more, setMore] = useState(false);
  const [addonSelections, setAddonSelections] = useState<AddonSelection[]>([]);

  useEffect(() => {
    if (initialTrip) {
      setTrips((current) => current.some((t) => t.id === initialTrip.id) ? current : [initialTrip, ...current]);
      setTripId(initialTrip.id);
      return;
    }
    let alive = true;
    setLoadingTrips(true);
    fetch('/api/admin/trips', { cache: 'no-store' })
      .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then((payload) => {
        if (!alive) return;
        const list = (payload.trips || []) as OfflineTrip[];
        setTrips(list);
        if (!tripId && list[0]) setTripId(list[0].id);
      })
      .catch(() => { if (alive) setTripsFailed(true); })
      .finally(() => alive && setLoadingTrips(false));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTrip?.id]);

  // The bar with the button sits on the very edge of whatever window this form is in, over its padding.
  useEffect(() => {
    let around = box.current?.parentElement;
    while (around && !/auto|scroll/.test(getComputedStyle(around).overflowY)) around = around.parentElement;
    if (!around) return;
    const { paddingBottom, paddingLeft } = getComputedStyle(around);
    box.current!.style.setProperty('--under', paddingBottom);
    box.current!.style.setProperty('--side', paddingLeft);
  }, []);

  const selectedTrip = trips.find((t) => t.id === tripId) || initialTrip || null;
  const leavesOn = selectedTrip?.is_recurring ? departureDate : selectedTrip?.postponed_to_date || selectedTrip?.start_date;
  const addons = useMemo(() => addonsOn(allAddons, leavesOn), [allAddons, leavesOn]);
  const paxIds = passengers.map((p) => p.pid);
  const finalSelections = useMemo(
    () => withRequiredSelections(addons, addonSelections, paxIds).filter((s) => addons.some((a) => a.id === s.addon_id)),
    [addons, addonSelections, paxIds.join('|')],
  );
  const addonEstimate = useMemo(() => computeSelections(
    addons,
    finalSelections,
    { paxCount: participants, tripDurationDays: Number(selectedTrip?.duration_days) || 1 },
  ), [addons, finalSelections, participants, selectedTrip?.duration_days]);

  const suggestedBaseTotal = Math.max(0, (selectedTrip ? listPriceOn(selectedTrip, departureDate) : 0) * participants);
  const baseTotal = Math.max(0, parseFloat(packagePrice) || 0);
  const addonsTotal = addonEstimate.errors.length ? 0 : addonEstimate.total;
  const grandTotal = baseTotal + addonsTotal;
  const paid = paymentState === 'paid' ? grandTotal : paymentState === 'unpaid' ? 0 : Math.min(Math.max(0, Number(amountPaid) || 0), grandTotal);
  const remaining = Math.max(0, grandTotal - paid);

  useEffect(() => {
    if (!tripId) return;
    setAddonSelections([]);
    setPickupPoint('');
    const dates = selectedTrip ? tripDepartures(selectedTrip) : [];
    setDepartureDate(initialDate && dates.includes(initialDate) ? initialDate : dates.length === 1 ? dates[0] : '');
    setPackagePriceEdited(false);
    setWrong({});
    setAddonsFailed(false);
    let left = false;
    fetch(`/api/admin/trips/${tripId}/addons`, { cache: 'no-store' })
      .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then((payload) => { if (!left) setAddons((payload.addons || []) as TripAddon[]); })
      .catch(() => { if (!left) { setAddons([]); setAddonsFailed(true); } });
    return () => { left = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId]);

  useEffect(() => {
    if (!packagePriceEdited) setPackagePrice(String(Math.round(suggestedBaseTotal)));
  }, [suggestedBaseTotal, packagePriceEdited]);

  useEffect(() => {
    if (paymentState === 'paid') setAmountPaid(String(Math.round(grandTotal)));
    if (paymentState === 'unpaid') setAmountPaid('0');
  }, [paymentState, grandTotal]);

  const setParticipantCount = (value: number) => {
    const next = Math.max(1, value || 1);
    setParticipants(next);
    setPassengers((current) => Array.from({ length: next }, (_, i) => current[i] || makePassenger(i)));
    setAddonSelections((current) => current.map((s) => s.passenger_ids ? { ...s, passenger_ids: s.passenger_ids.filter((pid) => passengers.some((p, i) => i < next && p.pid === pid)) } : s));
  };

  const updatePassenger = (index: number, patch: Partial<PassengerDraft>) => {
    setPassengers((current) => current.map((p, i) => i === index ? { ...p, ...patch } : p));
  };

  const toggleAddon = (addon: TripAddon) => {
    setAddonSelections((current) => {
      if (current.some((s) => s.addon_id === addon.id)) return current.filter((s) => s.addon_id !== addon.id);
      const selection: AddonSelection = usesQuantity(addon.pricing_method)
        ? { addon_id: addon.id, quantity: Math.max(1, Number(addon.min_quantity) || 1) }
        : usesPassengerSelection(addon.pricing_method)
          ? { addon_id: addon.id, passenger_ids: [] }
          : { addon_id: addon.id };
      return [...current, selection];
    });
  };

  const updateAddon = (addonId: string, patch: Partial<AddonSelection>) => {
    setAddonSelections((current) => current.map((s) => s.addon_id === addonId ? { ...s, ...patch } : s));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const lead = passengers[0];
    const phoneDigits = lead.phone.replace(/\D/g, '').length;
    const found: Wrong = {
      ...(!selectedTrip && { trip: 'Choose a trip.' }),
      ...(selectedTrip?.is_recurring && !departureDate && { date: 'Choose a date.' }),
      ...(!lead.name.trim() && { name: 'Write their name.' }),
      ...((phoneDigits < 10 || phoneDigits > 13) && { phone: phoneDigits ? 'Check the number: it should have 10 digits.' : 'Write their phone number.' }),
      ...(addonEstimate.errors.length > 0 && { addons: addonEstimate.errors[0] }),
      ...(baseTotal <= 0 && { price: 'Write the price.' }),
      ...(paymentState === 'partial' && paid <= 0 && { paid: 'Write how much they paid, or choose Not paid.' }),
    };
    setWrong(found);
    setFailed('');
    if (Object.keys(found).length || !selectedTrip) {
      // Straight to the first thing to fix.
      requestAnimationFrame(() => box.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-wrong]')?.focus());
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`/api/admin/trips/${selectedTrip.id}/offline-bookings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: lead.name,
          mobile: lead.phone,
          participants,
          package_price: baseTotal,
          amount_paid: paid,
          payment_state: paymentState,
          departure_date: selectedTrip.is_recurring ? departureDate : null,
          pickup_point: pickupPoint || null,
          primary_passenger_age: lead.age || null,
          primary_passenger_gender: lead.gender || null,
          emergency_contact_name: emergencyName || null,
          emergency_contact_phone: emergencyPhone || null,
          passengers: passengers.map((p, index) => ({ ...p, is_primary: index === 0 })),
          addon_selections: finalSelections,
          notes,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Failed to add offline booking');
      await onCreated?.({ name: lead.name.trim(), people: participants, date: selectedTrip.is_recurring ? departureDate : '' });
    } catch (error: any) {
      setFailed(!error.message || error.message === 'Failed to fetch' ? 'The booking was not added. Check your internet and try again.' : `The booking was not added. ${error.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const off = !!selectedTrip?.booking_disabled;
  const fixed = (key: keyof Wrong) => { if (wrong[key]) setWrong((w) => ({ ...w, [key]: undefined })); };
  const dates = selectedTrip?.is_recurring ? tripDepartures(selectedTrip) : [];
  const prices = dates.map((date) => listPriceOn(selectedTrip!, date));
  const varies = new Set(prices).size > 1;

  return (
    <form ref={box} onSubmit={submit} noValidate className={s.form}>
      {off && <p className={s.problem} role="alert">Bookings are off for this trip. Turn them on first, then add this one.</p>}

      <section className={s.part}>
        <h3><MapPin aria-hidden data-tint="blue" />Trip</h3>
        <div className={`${s.fields} ${s.pair}`}>
          {!lockTrip && (
            <Pick label="Trip" value={tripId} empty={loadingTrips ? 'Loading…' : 'Choose a trip'} disabled={loadingTrips}
              choices={trips.map((trip) => ({ value: trip.id, label: trip.title }))} wrong={tripsFailed ? 'Your trips did not load. Close this and try again.' : wrong.trip}
              onChange={(next) => { setTripId(next); fixed('trip'); }} />
          )}
          {selectedTrip?.is_recurring && (
            <Pick label="Date" value={departureDate} empty={dates.length ? 'Choose a date' : 'No date is on sale'} disabled={!dates.length} wrong={wrong.date}
              choices={dates.map((date, i) => ({ value: date, label: formatDeparture(date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }), note: varies ? formatINR(prices[i]) : undefined }))}
              onChange={(next) => { setDepartureDate(next); fixed('date'); }} />
          )}
          {selectedTrip?.pickup_points?.length ? (
            <Pick label="Pickup" value={pickupPoint} choices={[{ value: '', label: 'Not decided' }, ...selectedTrip.pickup_points.map((point) => ({ value: point, label: point }))]} onChange={setPickupPoint} />
          ) : <Field label="Pickup" hint="Where they join" value={pickupPoint} onChange={(e) => setPickupPoint(e.target.value)} />}
          <Count label="How many people" value={participants} onChange={setParticipantCount} />
        </div>
      </section>

      <section className={s.part}>
        <h3><Users aria-hidden data-tint="violet" />{participants > 1 ? 'Travellers' : 'Traveller'}</h3>
        {passengers.map((p, index) => (
          <div key={p.pid} className={`${s.fields} ${s.person}`}>
            {participants > 1 && <h4>{index === 0 ? 'Person 1, the one who booked' : `Person ${index + 1}`}</h4>}
            <Field label="Full name" hint="As on their ID" value={p.name} autoCapitalize="words" wrong={index === 0 ? wrong.name : undefined}
              onChange={(e) => { updatePassenger(index, { name: e.target.value }); if (index === 0) fixed('name'); }} />
            <Field label="Phone" aside={index === 0 ? undefined : '(optional)'} hint="10 digits" type="tel" inputMode="tel" value={p.phone} maxLength={16} wrong={index === 0 ? wrong.phone : undefined}
              onChange={(e) => { updatePassenger(index, { phone: e.target.value }); if (index === 0) fixed('phone'); }} />
            <Field label="Age" hint="24" value={p.age} inputMode="numeric" maxLength={3} onChange={(e) => updatePassenger(index, { age: e.target.value.replace(/\D/g, '') })} />
            <Segments clears label="Gender" value={p.gender} choices={[['male', 'Male'], ['female', 'Female'], ['other', 'Other']]} onChange={(gender) => updatePassenger(index, { gender })} />
          </div>
        ))}
      </section>

      {addonsFailed && <p className={s.problem} role="alert">The add-ons of this trip did not load. You can add them later from the booking.</p>}
      {addons.length > 0 && (
        <section className={s.part}>
          <h3><Package aria-hidden data-tint="violet" />Add-ons</h3>
          {addons.map((addon) => {
            const selection = finalSelections.find((sel) => sel.addon_id === addon.id);
            return (
              <div key={addon.id} className={s.addon} data-on={!!selection}>
                <label>
                  <input type="checkbox" checked={!!selection} disabled={!!addon.is_required} onChange={() => { toggleAddon(addon); fixed('addons'); }} />
                  <span>{addon.name}<span>{priceRuleLabel(addon)}{addon.is_required ? ', always included' : ''}</span></span>
                </label>
                {selection && usesQuantity(addon.pricing_method) && (
                  <div>
                    <Count label="How many" value={selection.quantity || 1} min={Math.max(1, Number(addon.min_quantity) || 1)} max={addon.max_quantity || 99} onChange={(quantity) => updateAddon(addon.id, { quantity })} />
                  </div>
                )}
                {selection && usesPassengerSelection(addon.pricing_method) && (
                  <div className={s.chips}>
                    {passengers.map((p, i) => {
                      const ids = selection.passenger_ids || [];
                      return (
                        <Chip key={p.pid} on={ids.includes(p.pid)}
                          onChange={(on) => { updateAddon(addon.id, { passenger_ids: on ? [...ids, p.pid] : ids.filter((pid) => pid !== p.pid) }); fixed('addons'); }}>
                          {p.name || `Person ${i + 1}`}
                        </Chip>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
          {wrong.addons && <p className={s.wrong} role="alert" data-wrong tabIndex={-1}>{wrong.addons}</p>}
        </section>
      )}

      <section className={s.part}>
        <h3><Wallet aria-hidden data-tint="green" />Payment</h3>
        <div className={s.fields}>
          <Segments label="How much is paid" value={paymentState} choices={[['paid', 'Paid in full'], ['partial', 'Paid a part'], ['unpaid', 'Not paid']]}
            onChange={(next) => { setPaymentState(next as typeof paymentState); if (next === 'partial') setAmountPaid(''); fixed('paid'); }} />
          <div className={`${s.fields} ${s.pair}`}>
            <div>
              <Field money label={`Price for ${participants === 1 ? '1 person' : `all ${participants}`}`} type="number" inputMode="numeric" min={0} value={packagePrice} wrong={wrong.price}
                onChange={(e) => { setPackagePriceEdited(true); setPackagePrice(e.target.value); fixed('price'); }} />
              {packagePriceEdited && suggestedBaseTotal > 0 && Math.round(suggestedBaseTotal) !== baseTotal && (
                <button type="button" className={`no-min-touch ${s.text}`} onClick={() => setPackagePriceEdited(false)}>Use the trip&apos;s price, {formatINR(suggestedBaseTotal)}</button>
              )}
            </div>
            {paymentState === 'partial' && (
              <Field money label="Paid so far" hint="0" type="number" inputMode="numeric" min={0} max={grandTotal || undefined} value={amountPaid} wrong={wrong.paid}
                onChange={(e) => { setAmountPaid(e.target.value); fixed('paid'); }} />
            )}
          </div>
          <dl className={s.bill}>
            {addonsTotal > 0 && <div><dt>Trip</dt><dd>{formatINR(baseTotal)}</dd></div>}
            {addonsTotal > 0 && <div><dt>Add-ons</dt><dd>{formatINR(addonsTotal)}</dd></div>}
            <div><dt>Total</dt><dd>{formatINR(grandTotal)}</dd></div>
            <div><dt>Paid</dt><dd>{formatINR(paid)}</dd></div>
          </dl>
          {paymentState === 'unpaid' && <p className={s.soft}>It waits as “Not paid yet” and takes no seat until you record a payment.</p>}
        </div>
      </section>

      {more ? (
        <section className={`${s.part} ${s.fresh}`}>
          <h3><Contact aria-hidden data-tint="blue" />Emergency contact and note</h3>
          <div className={`${s.fields} ${s.pair}`}>
            <Field label="Contact's name" hint="Parent or friend" value={emergencyName} autoFocus onChange={(e) => setEmergencyName(e.target.value)} />
            <Field label="Contact's phone" hint="10 digits" type="tel" inputMode="tel" value={emergencyPhone} onChange={(e) => setEmergencyPhone(e.target.value)} />
            <Field label="Your note" hint="Only admins see it" value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </section>
      ) : <button type="button" className={`no-min-touch ${s.text}`} onClick={() => setMore(true)}><Plus aria-hidden />Emergency contact or note</button>}

      {failed && <p className={s.problem} role="alert">{failed}</p>}
      <div className={s.bar}>
        <p>
          <b data-tone={remaining > 0 ? 'due' : grandTotal > 0 ? 'good' : undefined}>{remaining > 0 || !grandTotal ? formatINR(remaining) : 'All paid'}</b>
          {remaining > 0 || !grandTotal ? 'still to pay' : 'nothing to collect'}
        </p>
        <button type="submit" disabled={submitting || off} aria-busy={submitting} className={`${s.button} ${s.main}`}>{submitting ? 'Adding…' : 'Add booking'}</button>
      </div>
    </form>
  );
}
