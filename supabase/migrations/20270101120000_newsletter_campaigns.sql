-- Newsletter mails: one row per mail that was started, and one row per person who gets it.
-- Only the server (service role) reads and writes these, so RLS is on with no policies.
-- Additive only. People who unsubscribe are kept in newsletter_subscribers (status 'unsubscribed').

create table if not exists public.newsletter_campaigns (
  id            uuid primary key default gen_random_uuid(),
  template      text not null,
  design        text not null,
  subject       text not null,
  words         jsonb not null,
  trips         jsonb not null default '[]'::jsonb,
  audience      jsonb not null,
  from_email    text not null,
  status        text not null default 'paused' check (status in ('sending', 'paused', 'done')),
  problem       text,
  total         integer not null default 0,
  -- The server process that is sending right now. It renews worker_until with every mail.
  worker        uuid,
  worker_until  timestamptz,
  created_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  finished_at   timestamptz
);

create table if not exists public.newsletter_sends (
  -- Also the secret in the unsubscribe link of this one mail.
  id            uuid primary key default gen_random_uuid(),
  campaign_id   uuid not null references public.newsletter_campaigns(id) on delete cascade,
  email         text not null check (email = lower(btrim(email))),
  first_name    text not null default '',
  has_account   boolean not null default false,
  status        text not null default 'waiting' check (status in ('waiting', 'sending', 'sent', 'failed', 'skipped')),
  error         text,
  updated_at    timestamptz not null default now(),
  unique (campaign_id, email)
);

create index if not exists newsletter_sends_queue_idx on public.newsletter_sends (campaign_id, status);
create index if not exists newsletter_campaigns_created_idx on public.newsletter_campaigns (created_at desc);

alter table public.newsletter_campaigns enable row level security;
alter table public.newsletter_sends enable row level security;
revoke all on public.newsletter_campaigns, public.newsletter_sends from anon, authenticated;

create or replace view public.newsletter_campaign_counts with (security_invoker = true) as
  select campaign_id,
         count(*) filter (where status = 'sent')::int as sent,
         count(*) filter (where status = 'failed')::int as failed,
         count(*) filter (where status in ('waiting', 'sending'))::int as waiting,
         count(*) filter (where status = 'skipped')::int as skipped
  from public.newsletter_sends group by campaign_id;
revoke all on public.newsletter_campaign_counts from anon, authenticated;
