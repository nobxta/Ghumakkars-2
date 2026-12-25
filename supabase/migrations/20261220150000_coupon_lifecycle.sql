-- Apply in a coordinated rollout with the server. No historical code is renamed.
begin;
set local lock_timeout = '5s';
lock table public.bookings, public.coupon_codes, public.coupon_usages in share row exclusive mode;

do $$
declare conflicts text;
begin
  select string_agg(key, ', ') into conflicts from (
    select upper(btrim(code)) key from public.coupon_codes group by 1 having count(*) > 1
  ) d;
  if conflicts is not null then
    raise exception 'Resolve duplicate normalized coupon codes before migration: %', conflicts;
  end if;
end $$;
create unique index coupon_normalized_code on public.coupon_codes (upper(btrim(code)));
alter table public.coupon_codes
  add column archived_at timestamptz,
  add column updated_by uuid references auth.users(id) on delete set null,
  add column review_required boolean not null default false;
alter table public.bookings
  add column coupon_recoverable boolean not null default false,
  add column coupon_request_key uuid,
  add column coupon_request_hash text;
create unique index coupon_checkout_once on public.bookings(user_id,coupon_request_key)
  where coupon_request_key is not null;
-- Only automatic cancellations qualify for automatic capture recovery.
update public.bookings set coupon_recoverable=true where booking_status='cancelled'
  and payment_status='failed' and payment_mode='razorpay' and razorpay_payment_id is null
  and rejection_reason in ('Payment not completed in time.', 'Payment not completed (window closed or timed out).');
alter table public.coupon_usages
  add column state text check (state in ('reserved','redeemed','released','reversed','review')),
  add column state_changed_at timestamptz not null default now(),
  drop constraint coupon_usages_booking_id_fkey,
  drop constraint coupon_usages_user_id_fkey,
  drop constraint coupon_usages_coupon_id_fkey,
  add foreign key (booking_id) references public.bookings(id) on delete set null,
  add foreign key (user_id) references auth.users(id) on delete set null,
  add foreign key (coupon_id) references public.coupon_codes(id) on delete restrict;
create index coupon_live_users on public.coupon_usages(coupon_id,user_id)
  where state in ('reserved','redeemed');

-- No customer or client-side admin writes. Service routes authenticate before lookup.
drop policy if exists "Authenticated users can view active coupons" on public.coupon_codes;
drop policy if exists "Admins can manage coupons" on public.coupon_codes;
drop policy if exists "System can create coupon usage" on public.coupon_usages;
drop policy if exists "Users can record their own coupon usage" on public.coupon_usages;
revoke all on public.coupon_codes from public, anon, authenticated;
revoke insert,update,delete,truncate on public.coupon_usages from public, anon, authenticated;
revoke delete,truncate on public.coupon_codes,public.coupon_usages from service_role;
grant select,insert,update on public.coupon_codes,public.coupon_usages to service_role;
revoke all on function public.increment_coupon_usage(uuid) from public,anon,authenticated,service_role;

create table public.coupon_reconciliation (
  id bigint generated always as identity primary key,
  coupon_id uuid, booking_id uuid, reason text not null,
  previous_count integer, previous_total numeric, recorded_at timestamptz not null default now()
);
alter table public.coupon_reconciliation enable row level security;
revoke all on public.coupon_reconciliation from public,anon,authenticated;
grant select,insert on public.coupon_reconciliation to service_role;

-- Only classify existing links when the owner, amount and operational milestone agree.
update public.coupon_usages u set state = case
  when u.coupon_id is null or u.discount_amount <= 0 or b.coupon_discount is distinct from u.discount_amount
    or b.user_id is distinct from u.user_id or b.coupon_code is null then 'review'
  when b.booking_status in ('confirmed','seat_locked','remaining_submitted','completed','on_trip','referred') then 'redeemed'
  when b.booking_status = 'pending' and b.payment_status in ('pending','cash_pending') then 'reserved'
  else 'review' end
from public.bookings b where b.id=u.booking_id;
update public.coupon_usages set state='review' where state is null;
alter table public.coupon_usages alter column state set not null;

insert into public.coupon_reconciliation(coupon_id,booking_id,reason)
select coupon_id,booking_id,'Ambiguous historical usage' from public.coupon_usages where state='review';
-- A snapshot alone cannot prove identity after deletion, code edits or reuse.
insert into public.coupon_reconciliation(coupon_id,booking_id,reason)
select c.id,b.id,'Booking snapshot without usage'
from public.bookings b left join public.coupon_codes c on upper(btrim(c.code))=upper(btrim(b.coupon_code))
where (b.coupon_code is not null or b.coupon_discount>0)
  and coalesce(b.booking_status,'') not in ('cancelled','rejected')
  and not exists(select from public.coupon_usages u where u.booking_id=b.id);

-- Old generation logs contain the code but no coupon UUID. Code reuse makes an
-- automatic reassignment unsafe. Hold those unrestricted codes for admin review.
insert into public.coupon_reconciliation(coupon_id,reason)
select c.id,'Generated code without recipient restriction'
from public.coupon_codes c where (c.user_ids is null or c.user_ids='[]')
  and exists(select from public.admin_activity_log a where a.action_type='coupon_generated'
    and upper(btrim(a.metadata->>'coupon_code'))=upper(btrim(c.code)));

with totals as (
  select c.id, count(u.id)::int n, coalesce(sum(u.discount_amount),0) amount
  from public.coupon_codes c left join public.coupon_usages u
    on u.coupon_id=c.id and u.state in ('reserved','redeemed') group by c.id
), audit as (
  select c.id,t.n,t.amount,c.used_count,c.total_discount_given,
    (coalesce(c.used_count,0)>t.n or coalesce(c.total_discount_given,0)>t.amount
     or exists(select from public.coupon_reconciliation r where r.coupon_id=c.id)) uncertain
  from public.coupon_codes c join totals t on t.id=c.id
), report as (
  insert into public.coupon_reconciliation(coupon_id,reason,previous_count,previous_total)
  select id,case when uncertain then 'Review before new reservations' else 'Reconciled from linked usages' end,
    used_count,total_discount_given from audit
  where uncertain or used_count is distinct from n or total_discount_given is distinct from amount
)
update public.coupon_codes c set review_required=a.uncertain,
  used_count=case when a.uncertain then c.used_count else a.n end,
  total_discount_given=case when a.uncertain then c.total_discount_given else a.amount end
from audit a where a.id=c.id and (a.uncertain or c.used_count is distinct from a.n or c.total_discount_given is distinct from a.amount);

create function public.coupon_today() returns date language sql stable set search_path = public
as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

create function public.coupon_status(c public.coupon_codes) returns text language sql stable set search_path = public as $$
  select case when c.archived_at is not null then 'archived'
    when c.is_active is not true or c.review_required then 'inactive'
    when c.start_date>coupon_today() then 'scheduled'
    when c.expiry_date<coupon_today() then 'expired'
    when c.used_count>=c.usage_limit or c.total_discount_given>=c.max_total_discount then 'exhausted'
    else 'active' end
$$;

create function public.valid_coupon_settings(c public.coupon_codes) returns boolean
language sql immutable set search_path = public as $$
  select btrim(c.code)<>'' and c.discount_type in ('fixed','percentage')
    and c.discount_value>0 and c.discount_value<'NaN'::numeric
    and (c.discount_type<>'percentage' or c.discount_value<=100)
    and coalesce(c.min_amount,0)>=0 and coalesce(c.max_discount,1)>0
    and coalesce(c.max_total_discount,1)>0 and coalesce(c.usage_limit,1)>0
    and coalesce(c.per_user_limit,1)>0
    and (c.is_early_bird is not true or coalesce(c.early_bird_days_before,0)>0)
    and (c.start_date is null or c.expiry_date is null or c.start_date<=c.expiry_date)
    and (c.user_ids is null or jsonb_typeof(c.user_ids)='array')
    and (c.trip_ids is null or jsonb_typeof(c.trip_ids)='array')
$$;
insert into public.coupon_reconciliation(coupon_id,reason)
select id,'Invalid historical settings' from public.coupon_codes c where valid_coupon_settings(c) is not true;
update public.coupon_codes c set review_required=true where valid_coupon_settings(c) is not true;

create function public.guard_coupon_settings() returns trigger language plpgsql set search_path=public as $$
begin
  -- An account deletion must be able to detach identifiers even on a quarantined row.
  if tg_op='UPDATE' and pg_trigger_depth()>1 and old.review_required and new.review_required then
    return new;
  end if;
  if tg_op='UPDATE' and upper(btrim(new.code))=upper(btrim(old.code)) then
    new.code:=old.code;
  else
    new.code:=upper(btrim(new.code));
  end if;
  if valid_coupon_settings(new) is not true or new.user_ids='[]' or new.trip_ids='[]' then
    raise exception 'Invalid coupon settings';
  end if;
  return new;
end $$;
alter table public.coupon_codes add constraint coupon_accounting_nonnegative
  check (review_required or (used_count is not null and used_count>=0
    and total_discount_given is not null and total_discount_given>=0)) not valid;
create trigger check_coupon_settings before insert or update of code,discount_type,discount_value,min_amount,
  max_discount,max_total_discount,usage_limit,per_user_limit,is_early_bird,early_bird_days_before,
  start_date,expiry_date,user_ids,trip_ids on public.coupon_codes
  for each row execute function public.guard_coupon_settings();

-- A preview holds the lock only until its request ends. The booking trigger repeats
-- this check under the SAME row lock as the insert and both counter changes.
create function public.coupon_quote(p_code text,p_user uuid,p_trip uuid,p_departure date,p_amount numeric)
returns jsonb language plpgsql set search_path=public as $$
declare c coupon_codes; departure date; discount numeric; status text;
begin
  if p_user is null or p_trip is null or p_amount is null or p_amount<=0 or p_amount>99999999.99 then
    raise exception 'Invalid booking details';
  end if;
  select * into c from coupon_codes where upper(btrim(code))=upper(btrim(p_code)) for update;
  if not found or (c.user_ids is not null and c.user_ids<>'[]' and not (c.user_ids ? p_user::text)) then
    raise exception 'Invalid coupon code';
  end if;
  status:=coupon_status(c);
  if status<>'active' then raise exception 'Coupon is %',status; end if;
  if c.trip_ids is not null and c.trip_ids<>'[]' and not (c.trip_ids ? p_trip::text) then
    raise exception 'Coupon is not valid for this trip';
  end if;
  if c.is_early_bird then
    select case when is_recurring then p_departure else start_date::date end into departure from trips where id=p_trip;
    if departure is null or departure-coupon_today()<c.early_bird_days_before then
      raise exception 'Early bird departure is not eligible';
    end if;
  end if;
  if c.per_user_limit is not null and (select count(*) from coupon_usages
      where coupon_id=c.id and user_id=p_user and state in ('reserved','redeemed'))>=c.per_user_limit then
    raise exception 'Coupon usage limit reached for your account';
  end if;
  if p_amount<c.min_amount then raise exception 'Minimum booking amount is ₹%',c.min_amount; end if;
  discount:=case when c.discount_type='percentage' then least(round(p_amount*c.discount_value/100,2),c.max_discount)
    else c.discount_value end;
  discount:=least(discount,round(p_amount,2),c.max_total_discount-c.total_discount_given);
  if discount<=0 then raise exception 'Coupon has no remaining discount'; end if;
  return jsonb_build_object('id',c.id,'code',c.code,'discount_type',c.discount_type,
    'discount_value',c.discount_value,'description',c.description,'discount_amount',discount);
end $$;
revoke all on function public.coupon_quote(text,uuid,uuid,date,numeric) from public,anon,authenticated;
grant execute on function public.coupon_quote(text,uuid,uuid,date,numeric) to service_role;

-- One lifecycle row per booking. Only crossing the live/inactive boundary changes counters.
create function public.sync_booking_coupon() returns trigger language plpgsql set search_path=public as $$
declare
  u coupon_usages; c coupon_codes; q jsonb; target text; delta int; bid uuid;
begin
  if tg_op='INSERT' then
    if new.coupon_code is null then
      if coalesce(new.coupon_discount,0)<>0 then raise exception 'Missing coupon code'; end if;
      return new;
    end if;
    q:=coupon_quote(new.coupon_code,new.user_id,new.trip_id,new.departure_date,new.total_price);
    if new.coupon_discount is distinct from (q->>'discount_amount')::numeric then
      raise exception 'Coupon has changed. Please apply it again.';
    end if;
    insert into coupon_usages(coupon_id,booking_id,user_id,discount_amount,state)
    values ((q->>'id')::uuid,new.id,new.user_id,new.coupon_discount,'reserved') returning * into u;
    update coupon_codes set used_count=used_count+1,total_discount_given=total_discount_given+u.discount_amount
      where id=u.coupon_id;
    if new.payment_mode='manual' and new.reference_id is not null then
      insert into payment_transactions(booking_id,user_id,transaction_id,amount,payment_type,
        payment_status,payment_mode,manual_payment_method_id,manual_payment_snapshot)
      values (new.id,new.user_id,new.reference_id,new.payment_amount,new.payment_method,
        'pending','manual',new.manual_payment_method_id,new.manual_payment_snapshot);
    end if;
    if new.wallet_amount_used>0 and debit_wallet(new.user_id,new.wallet_amount_used,
      'Booking payment','booking_payment',new.id) is not true then
      raise exception 'Insufficient wallet balance. Please refresh the page.';
    end if;
    return new;
  end if;

  bid:=old.id;
  if tg_op='UPDATE' then
    if old.coupon_code is distinct from new.coupon_code or old.coupon_discount is distinct from new.coupon_discount then
      raise exception 'Booking coupon snapshots are immutable';
    end if;
    if old.booking_status is not distinct from new.booking_status and old.payment_status is not distinct from new.payment_status then
      return new;
    end if;
  end if;
  if old.coupon_code is null then return old; end if;
  select * into u from coupon_usages where booking_id=bid for update;
  if not found and tg_op='UPDATE' and new.booking_status in ('confirmed','seat_locked','referred','on_trip','completed')
     and old.booking_status in ('cancelled','rejected') then
    insert into coupon_reconciliation(booking_id,reason) values(bid,'Recovered historical booking without usage');
    return old;
  end if;
  if not found or u.state='review' then
    -- Pre-migration ambiguity must not prevent processing a payment or cancellation.
    return old;
  end if;

  if tg_op='DELETE' then
    if u.state<>'reserved' then return old; end if;
    target:='released';
  elsif new.booking_status in ('cancelled','rejected') or
    (new.booking_status='pending' and new.payment_status in ('failed','rejected')) then
    target:=case when u.state='reserved' then 'released' when u.state='redeemed' then 'reversed' else u.state end;
  elsif new.booking_status in ('seat_locked','confirmed','remaining_submitted','on_trip','completed','referred') then
    target:='redeemed';
  elsif new.booking_status='pending' and old.booking_status in ('cancelled','rejected') then
    target:='reserved';
  else
    -- A refund alone does not cancel the trip. Keep the original discount.
    return old;
  end if;
  if target=u.state then return old; end if;
  select * into strict c from coupon_codes where id=u.coupon_id for update;
  delta:=(target in ('reserved','redeemed'))::int-(u.state in ('reserved','redeemed'))::int;
  if delta=1 and (c.review_required or c.used_count>=c.usage_limit
    or c.total_discount_given+u.discount_amount>c.max_total_discount
    or (c.per_user_limit is not null and (select count(*) from coupon_usages
      where coupon_id=c.id and user_id=u.user_id and state in ('reserved','redeemed'))>=c.per_user_limit)) then
    if not old.coupon_recoverable or new.razorpay_payment_id is null or new.razorpay_payment_id is not distinct from old.razorpay_payment_id then
      raise exception 'Cannot restore coupon. Usage limit or budget reached.';
    end if;
    -- Honour an already captured order without allocating another use beyond the limit.
    insert into coupon_reconciliation(coupon_id,booking_id,reason,previous_count,previous_total)
      values(c.id,bid,'Captured after release, capacity unavailable',c.used_count,c.total_discount_given);
    update coupon_codes set review_required=true where id=c.id;
    target:='review';
    delta:=0;
  end if;
  update coupon_usages set state=target,state_changed_at=clock_timestamp() where id=u.id;
  if delta<>0 then
    update coupon_codes set used_count=greatest(0,used_count+delta),
      total_discount_given=greatest(0,total_discount_given+delta*u.discount_amount) where id=c.id;
  end if;
  return old;
end $$;
create trigger coupon_booking_write after insert or update of coupon_code,coupon_discount,booking_status,payment_status
  on public.bookings for each row execute function public.sync_booking_coupon();
create trigger coupon_booking_delete before delete on public.bookings
  for each row execute function public.sync_booking_coupon();

-- Remove private audience identifiers on account deletion. Never turn a private code public.
create function public.detach_coupon_recipient() returns trigger language plpgsql security definer set search_path=public as $$
begin
  update public.coupon_codes set
    archived_at=case when user_ids - old.id::text='[]' then coalesce(archived_at,now()) else archived_at end,
    user_ids=nullif(user_ids - old.id::text,'[]'::jsonb)
    where user_ids ? old.id::text;
  return old;
end $$;
revoke all on function public.detach_coupon_recipient() from public,anon,authenticated;
create trigger coupon_recipient_deleted before delete on auth.users
  for each row execute function public.detach_coupon_recipient();
commit;
