-- What a B2B seller's customer pays the SELLER, for the ticket. Never what the seller pays us
-- (that is total_price). Empty when the seller doesn't tell us. Only adds columns. Safe to run twice.
alter table public.bookings add column if not exists b2b_customer_price numeric;
alter table public.bookings add column if not exists b2b_customer_paid numeric;
