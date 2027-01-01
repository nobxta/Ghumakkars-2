-- For the B2B area of the admin: what happened (Logs) and how B2B works (Settings).
-- Only adds two tables, so the code that is live now keeps working. Safe to run twice.

create table if not exists public.b2b_logs (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  kind        text not null check (kind in ('booking', 'payment', 'seller', 'trip', 'api', 'setting')),
  -- Who did it: us in the admin, the seller in their panel, or their website with an API key.
  actor       text not null check (actor in ('admin', 'seller', 'api')),
  message     text not null,
  failed      boolean not null default false,
  account_id  uuid references public.b2b_accounts(id) on delete set null,
  booking_id  uuid references public.bookings(id) on delete set null
);
create index if not exists b2b_logs_created_idx on public.b2b_logs (created_at desc);
create index if not exists b2b_logs_account_idx on public.b2b_logs (account_id, created_at desc);
create index if not exists b2b_logs_booking_idx on public.b2b_logs (booking_id) where booking_id is not null;

-- One row with the settings.
create table if not exists public.b2b_settings (
  id             smallint primary key default 1 check (id = 1),
  -- false: sellers can look, but not book.
  bookings_open  boolean not null default true,
  -- true: a new booking is confirmed at once, without the admin.
  auto_confirm   boolean not null default false,
  -- Sellers can't book a trip that leaves in fewer days than this.
  close_days     smallint not null default 0 check (close_days between 0 and 60),
  updated_at     timestamptz not null default now()
);
insert into public.b2b_settings (id) values (1) on conflict (id) do nothing;

-- What is already known, so the log doesn't start empty.
insert into public.b2b_logs (created_at, kind, actor, message, account_id)
select a.created_at, 'seller', 'seller', a.company || ' joined', a.id
from public.b2b_accounts a where not exists (select from public.b2b_logs);

-- No policies on purpose: only the server (service role) reads or writes these.
alter table public.b2b_logs     enable row level security;
alter table public.b2b_settings enable row level security;
revoke all on public.b2b_logs, public.b2b_settings from anon, authenticated;
