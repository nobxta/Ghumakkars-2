-- Bookings made by B2B sellers.
-- They live in `bookings`, so seats, departures, tickets and payments work as for every other
-- booking. `total_price` is what the SELLER pays us; what their customer paid is not our business.
-- Only adds columns, so the code that is live now keeps working. Safe to run twice.

-- true: we send the ticket to the traveller. false: the seller sends their own.
alter table public.b2b_accounts add column if not exists send_tickets boolean not null default true;

-- A seller with bookings can't be deleted: without this mark, their customers would start
-- getting our normal messages, with the B2B price in them.
alter table public.bookings add column if not exists b2b_account_id uuid references public.b2b_accounts(id) on delete restrict;
-- The seller's own booking number. Sending the same one again must not book twice.
alter table public.bookings add column if not exists b2b_reference text;

create index if not exists bookings_b2b_account_idx on public.bookings (b2b_account_id, created_at desc) where b2b_account_id is not null;
create unique index if not exists bookings_b2b_reference_key on public.bookings (b2b_account_id, b2b_reference) where b2b_reference is not null;
