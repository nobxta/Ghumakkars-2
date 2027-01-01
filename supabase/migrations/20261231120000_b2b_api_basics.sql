-- B2B sellers: their login, their API keys and the price they pay per trip.
--
-- Sellers are NOT Supabase auth users. They have their own login, so a seller
-- account can never touch a customer account that uses the same email.
--
-- B2B prices live in their own table and not on `trips`: visitors can read every
-- column of an active trip, and they must never see what a seller pays.
--
-- Additive only: no existing table changes.

create table if not exists public.b2b_accounts (
  id             uuid primary key default gen_random_uuid(),
  company        text not null,
  first_name     text not null,
  last_name      text not null,
  phone          text not null,
  email          text not null check (email = lower(btrim(email))),
  gst_number     text,
  password_hash  text not null,
  status         text not null default 'active' check (status in ('active', 'paused')),
  last_login_at  timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create unique index if not exists b2b_accounts_email_key on public.b2b_accounts (email);

-- One-time links: 'invite' opens the registration form, 'reset' sets a new password.
-- Only a hash of the link is kept.
create table if not exists public.b2b_links (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('invite', 'reset')),
  token_hash  text not null unique,
  account_id  uuid references public.b2b_accounts(id) on delete cascade,
  note        text,
  expires_at  timestamptz not null,
  used_at     timestamptz,
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  check (kind = 'invite' or account_id is not null)
);

create table if not exists public.b2b_sessions (
  token_hash  text primary key,
  account_id  uuid not null references public.b2b_accounts(id) on delete cascade,
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now()
);
create index if not exists b2b_sessions_account_idx on public.b2b_sessions (account_id);

create table if not exists public.b2b_api_keys (
  id            uuid primary key default gen_random_uuid(),
  account_id    uuid not null references public.b2b_accounts(id) on delete cascade,
  name          text not null,
  key_hash      text not null unique,
  last4         text not null,
  last_used_at  timestamptz,
  revoked_at    timestamptz,
  created_at    timestamptz not null default now()
);
create index if not exists b2b_api_keys_account_idx on public.b2b_api_keys (account_id);

-- What a seller pays per traveller. No row, or is_on = false: sellers don't see the trip.
create table if not exists public.b2b_trip_prices (
  trip_id     uuid primary key references public.trips(id) on delete cascade,
  price       numeric(12,2) not null check (price > 0),
  is_on       boolean not null default true,
  updated_by  uuid references auth.users(id) on delete set null,
  updated_at  timestamptz not null default now()
);

-- No RLS policies on purpose: only the server (service role) reads or writes these.
alter table public.b2b_accounts    enable row level security;
alter table public.b2b_links       enable row level security;
alter table public.b2b_sessions    enable row level security;
alter table public.b2b_api_keys    enable row level security;
alter table public.b2b_trip_prices enable row level security;

revoke all on public.b2b_accounts, public.b2b_links, public.b2b_sessions,
              public.b2b_api_keys, public.b2b_trip_prices from anon, authenticated;
