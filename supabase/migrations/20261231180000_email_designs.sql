-- Which design each automatic email uses, picked in Settings -> Emails.
-- Example: {"booking_confirmed": ["boarding_pass", "summit"]}. Empty = the first design of each email.
-- Additive only.
alter table public.admin_general_settings
  add column if not exists email_designs jsonb not null default '{}'::jsonb;
