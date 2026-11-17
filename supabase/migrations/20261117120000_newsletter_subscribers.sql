-- Newsletter subscribers: emails collected from the homepage "trip alerts" form.
--
-- Writes go through /api/newsletter/subscribe with the service role, so RLS is
-- on with no policies: the browser can never read or list subscriber emails.
-- Additive only.

create table if not exists public.newsletter_subscribers (
  id               uuid primary key default gen_random_uuid(),
  email            text not null check (email = lower(btrim(email)) and length(email) between 3 and 254),
  status           text not null default 'subscribed' check (status in ('subscribed', 'unsubscribed')),
  source           text not null default 'homepage',
  user_id          uuid references auth.users(id) on delete set null,
  subscribed_at    timestamptz not null default now(),
  unsubscribed_at  timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create unique index if not exists newsletter_subscribers_email_key
  on public.newsletter_subscribers (email);

create index if not exists newsletter_subscribers_status_idx
  on public.newsletter_subscribers (status, subscribed_at desc);

alter table public.newsletter_subscribers enable row level security;
