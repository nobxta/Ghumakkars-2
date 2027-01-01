-- When sellers pay us, what they agree to, and how much they may owe.
-- Only adds columns, so the code that is live now keeps working. Safe to run twice.

-- For all sellers. A seller can have their own in b2b_accounts.terms.
alter table public.b2b_settings
  -- first: before we confirm. before_trip, after_booking: pay_days counts from there.
  add column if not exists pay_when text not null default 'first' check (pay_when in ('first', 'before_trip', 'after_booking')),
  add column if not exists pay_days smallint not null default 7 check (pay_days between 1 and 90),
  -- Rupees for each traveller that are never returned. Null: the seat lock price of the trip.
  add column if not exists seat_lock numeric(12,2) check (seat_lock >= 0),
  -- A seller who owes this much can't book more. Null: no limit.
  add column if not exists unpaid_limit numeric(12,2) default 50000 check (unpaid_limit > 0),
  -- Bank details or a note, shown to sellers next to our UPI ID.
  add column if not exists pay_note text,
  -- Our own lines under the seller rules.
  add column if not exists extra_rules text;

alter table public.b2b_accounts
  -- { pay_when, pay_days, seat_lock, unpaid_limit }. Null: the same as everyone.
  add column if not exists terms jsonb,
  add column if not exists rules_accepted_at timestamptz;

-- Written down when the booking is made, so a later change of the terms doesn't touch it.
alter table public.bookings
  -- Last day for the seller to pay us. Null on a B2B booking: before we confirm it.
  add column if not exists b2b_pay_by date,
  add column if not exists b2b_seat_lock numeric(12,2);
