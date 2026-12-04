-- Where each "payment needs approval" Telegram alert was sent, so a decision
-- made on the website (or by another admin) can rewrite every copy and remove
-- the Approve / Reject buttons. Rows are deleted once the payment is decided.
create table if not exists public.telegram_alert_messages (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.payment_transactions(id) on delete cascade,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  chat_id text not null,
  message_id bigint not null,
  created_at timestamptz not null default now()
);

create index if not exists telegram_alert_messages_transaction_idx
  on public.telegram_alert_messages (transaction_id);

-- Server-only (service role); no policies = no client access.
alter table public.telegram_alert_messages enable row level security;
