-- Extras that only belong to some dates (New Year), and room types as rooms.
-- Only adds columns and fixes a few rows, so the code that is live now keeps working. Safe to run twice.

alter table public.trip_addons
  -- First and last departure the extra is for. Null: no limit on that side.
  add column if not exists available_from date,
  add column if not exists available_to date;

alter table public.trip_addons drop constraint if exists trip_addons_dates_in_order;
alter table public.trip_addons add constraint trip_addons_dates_in_order check (available_from <= available_to);

-- The New Year extras say "18 Dec to 2 January" in their own name or description.
update public.trip_addons
set available_from = '2026-12-18', available_to = '2027-01-02'
where name ilike 'new year%' and available_from is null and available_to is null;

-- "Double Sharing Room" and the like: one traveller can only have one of them.
update public.trip_addons
set is_room_upgrade = true
where name ~* '^(single|double|triple|quad) sharing' and not is_room_upgrade;
