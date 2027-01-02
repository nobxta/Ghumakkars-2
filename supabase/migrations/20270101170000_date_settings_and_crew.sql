-- Settings for single departure dates, and who runs each departure.
-- Only adds things, so the code that is live now keeps working. Safe to run twice.

-- {"2027-01-08": {"price": 7499, "seats": 20, "off": true}}, every field optional.
-- No price or seats: the trip's own. Anyone may read it: it is what the booking form shows.
alter table public.trips add column if not exists date_settings jsonb not null default '{}'::jsonb;
alter table public.trips drop constraint if exists trips_date_settings_is_object;
alter table public.trips add constraint trips_date_settings_is_object check (jsonb_typeof(date_settings) = 'object');

-- Trip leader and bus of one departure. Only the server reads it, and only for admins.
create table if not exists public.trip_departure_crew (
  trip_id uuid not null references public.trips(id) on delete cascade,
  departure_date date not null,
  leader_name text,
  leader_phone text,
  bus_number text,
  bus_note text,
  updated_at timestamptz not null default now(),
  primary key (trip_id, departure_date)
);
alter table public.trip_departure_crew enable row level security;
revoke all on public.trip_departure_crew from anon, authenticated;
grant all on public.trip_departure_crew to service_role;
