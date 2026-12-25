begin;
set local lock_timeout='5s';
create table public.coupon_campaigns (
 id uuid primary key default gen_random_uuid(),
 name text not null check (length(trim(name)) between 1 and 100),
 description text, start_date date, expiry_date date,
 budget numeric(14,2) check (budget>0), spent numeric(14,2) not null default 0 check(spent>=0),
 is_active boolean not null default true, archived_at timestamptz,
 created_at timestamptz not null default now(), updated_by uuid references auth.users on delete set null,
 check(start_date<=expiry_date), check(spent<=budget)
);
alter table public.coupon_campaigns enable row level security;
revoke all on public.coupon_campaigns from public,anon,authenticated,service_role;
grant select,insert,update on public.coupon_campaigns to service_role;
alter table public.coupon_codes
 add column campaign_id uuid references public.coupon_campaigns,
 add column customer_type text not null default 'all' check(customer_type in ('all','first','returning')),
 add column departures date[] check(cardinality(departures)>0),
 add column draft boolean not null default false;
create index coupon_campaign_idx on public.coupon_codes(campaign_id);
create index coupon_usage_dates on public.coupon_usages(used_at desc,id);

-- Keep the original campaign attribution once any usage exists, including releases.
create function public.track_coupon_budget() returns trigger language plpgsql set search_path=public as $$
begin
 if new.campaign_id is distinct from old.campaign_id then
   if old.total_discount_given>0 or exists(select from coupon_usages where coupon_id=old.id) then
     raise exception 'Duplicate a used coupon to change campaigns';
   end if;
 elsif new.campaign_id is not null and new.total_discount_given is distinct from old.total_discount_given then
   update coupon_campaigns set spent=spent+new.total_discount_given-old.total_discount_given where id=new.campaign_id;
 end if;
 return new;
end $$;
create trigger track_coupon_budget before update of campaign_id,total_discount_given on public.coupon_codes
 for each row execute function public.track_coupon_budget();

create function public.campaign_status(g public.coupon_campaigns) returns text language sql stable set search_path=public as $$
 select case when g.archived_at is not null then 'archived' when not g.is_active then 'inactive'
 when g.start_date>coupon_today() then 'scheduled' when g.expiry_date<coupon_today() then 'expired'
 when g.spent>=g.budget then 'exhausted' else 'active' end
$$;
create or replace function public.coupon_status(c public.coupon_codes) returns text language sql stable set search_path = public as $$
  select case when c.archived_at is not null then 'archived'
    when c.draft then 'draft'
    when c.is_active is not true or c.review_required then 'inactive'
    when c.start_date>coupon_today() then 'scheduled'
    when c.expiry_date<coupon_today() then 'expired'
    when c.used_count>=c.usage_limit or c.total_discount_given>=c.max_total_discount then 'exhausted'
    when c.campaign_id is not null then (select campaign_status(g) from coupon_campaigns g where g.id=c.campaign_id)
    else 'active' end
$$;


-- Always acquire the coupon before the campaign. Recovery honors captured payments.
create function public.remaining_campaign_budget(gid uuid) returns numeric language plpgsql set search_path=public as $$
begin
 return (select budget-spent from coupon_campaigns where id=gid for update);
end $$;

-- Single evaluator shared by booking inserts, checkout and unsaved editor simulations.
create function public.evaluate_coupon(c coupon_codes,p_user uuid,p_trip uuid,p_departure date,p_amount numeric)
returns jsonb language plpgsql set search_path=public as $$
declare remaining numeric; returning_user boolean; departure date; discount numeric; status text;
begin
  if p_user is null or p_trip is null or p_amount is null or p_amount<=0 or p_amount>99999999.99 then
    raise exception 'Invalid booking details';
  end if;
  remaining:=remaining_campaign_budget(c.campaign_id);
  if c.id is null or (c.user_ids is not null and c.user_ids<>'[]' and not (c.user_ids ? p_user::text)) then
    raise exception 'Invalid coupon code';
  end if;
  status:=coupon_status(c);
  if status<>'active' then raise exception 'Coupon is %',status; end if;
  if c.trip_ids is not null and c.trip_ids<>'[]' and not (c.trip_ids ? p_trip::text) then
    raise exception 'Coupon is not valid for this trip';
  end if;
  if c.customer_type<>'all' then
    select exists(select from bookings where user_id=p_user and booking_status in
      ('seat_locked','confirmed','remaining_submitted','on_trip','completed','referred')) into returning_user;
    if returning_user<>(c.customer_type='returning') then raise exception 'Customer is not eligible'; end if;
  end if;
  if c.departures is not null then
    select case when is_recurring then p_departure else start_date::date end into departure from trips where id=p_trip;
    if (departure=any(c.departures)) is not true then raise exception 'Departure is not eligible'; end if;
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
  discount:=least(discount,remaining,round(p_amount,2),c.max_total_discount-c.total_discount_given);
  if discount<=0 then raise exception 'Coupon has no remaining discount'; end if;
  return jsonb_build_object('id',c.id,'code',c.code,'discount_type',c.discount_type,
    'discount_value',c.discount_value,'description',c.description,'discount_amount',discount);
end $$;

create or replace function public.coupon_quote(p_code text,p_user uuid,p_trip uuid,p_departure date,p_amount numeric)
returns jsonb language plpgsql set search_path=public as $$
declare c coupon_codes;
begin
 select * into c from coupon_codes where upper(btrim(code))=upper(btrim(p_code)) for update;
 return evaluate_coupon(c,p_user,p_trip,p_departure,p_amount);
end $$;

create function public.simulate_coupon(settings jsonb, existing_id uuid, customer uuid, trip uuid, departure date, amount numeric)
returns jsonb language plpgsql set search_path=public as $$
declare c coupon_codes;
begin
 if existing_id is not null then
   select * into strict c from coupon_codes where id=existing_id for update;
 else
   c.id:=gen_random_uuid(); c.used_count:=0; c.total_discount_given:=0; c.review_required:=false;
 end if;
 c:=jsonb_populate_record(c,settings);
 if not valid_coupon_settings(c) then raise exception 'Invalid settings'; end if;
 return evaluate_coupon(c,customer,trip,departure,amount);
end $$;
create or replace function public.sync_booking_coupon() returns trigger language plpgsql set search_path=public as $$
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
  if delta=1 and (u.discount_amount>remaining_campaign_budget(c.campaign_id) or c.review_required or c.used_count>=c.usage_limit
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

revoke all on function public.evaluate_coupon(coupon_codes,uuid,uuid,date,numeric),public.remaining_campaign_budget(uuid),
 public.simulate_coupon(jsonb,uuid,uuid,uuid,date,numeric),public.track_coupon_budget(),public.campaign_status(coupon_campaigns) from public,anon,authenticated;
grant execute on function public.evaluate_coupon(coupon_codes,uuid,uuid,date,numeric),public.remaining_campaign_budget(uuid),
 public.simulate_coupon(jsonb,uuid,uuid,uuid,date,numeric),public.campaign_status(coupon_campaigns) to service_role;

create view public.studio_coupons with (security_invoker=true) as
 select c.*,coupon_status(c) as status,g.name as campaign,upper(trim(c.code)) normalized,
 (c.created_at at time zone 'Asia/Kolkata')::date as day
 from coupon_codes c left join coupon_campaigns g on g.id=c.campaign_id;

-- One row per usage. Revenue is booked value after discount, before wallet tender.
create view public.studio_redemptions with (security_invoker=true) as
 select u.id,u.coupon_id,u.user_id,u.booking_id,u.discount_amount,u.state as status,u.used_at,u.state_changed_at,
 coalesce(b.coupon_code,c.code) code,c.discount_type,c.campaign_id,
 coalesce(nullif(trim(concat_ws(' ',p.first_name,p.last_name)),''),p.email) customer,
 t.title trip,coalesce(b.departure_date,t.start_date::date) departure,b.payment_status,b.booking_status,
 (u.used_at at time zone 'Asia/Kolkata')::date as day,
 concat_ws(' ',c.code,b.coupon_code,p.first_name,p.last_name,p.email,t.title,u.booking_id) search,
 case when u.state='redeemed' then greatest(0,b.total_price-u.discount_amount) else 0 end revenue
 from coupon_usages u join coupon_codes c on c.id=u.coupon_id
 left join bookings b on b.id=u.booking_id left join profiles p on p.id=u.user_id left join trips t on t.id=b.trip_id;

create view public.studio_campaigns with (security_invoker=true) as
 select g.*,campaign_status(g) status,(g.created_at at time zone 'Asia/Kolkata')::date as day,
 (select count(*) from coupon_codes where campaign_id=g.id) coupons,
 count(r.id) redemptions,coalesce(sum(r.revenue),0) revenue,coalesce(sum(r.discount_amount),0) discounts
 from coupon_campaigns g left join studio_redemptions r on r.campaign_id=g.id and r.status='redeemed' group by g.id;

create view public.studio_summary with (security_invoker=true) as
 select (select count(*) from coupon_codes) total,(select count(*) from studio_coupons where status='active') active,
 count(*) redemptions,coalesce(sum(discount_amount),0) discounts,coalesce(sum(revenue),0) revenue
 from studio_redemptions where status='redeemed';

create function public.studio_report(since_day date,until_day date,coupon uuid) returns jsonb
 language sql stable set search_path=public as $$
 with events as (
 select * from studio_redemptions where status='redeemed' and (coupon is null or coupon_id=coupon)
 and (since_day is null or day>=since_day) and (until_day is null or day<=until_day)
 ), trend as (
 select date_trunc('month',day::timestamp)::date as month,count(*) uses,sum(discount_amount) discounts,sum(revenue) revenue
 from events group by 1 order by 1 desc
 ), leaders as (
 select c.code,c.total_discount_given spent,c.max_total_discount budget,count(*) uses,sum(e.discount_amount) discounts,sum(e.revenue) revenue
 from events e join coupon_codes c on c.id=e.coupon_id group by c.id order by uses desc,revenue desc,c.code limit 10
 )
 select jsonb_build_object('trend',(select jsonb_agg(trend) from trend),'leaders',(select jsonb_agg(leaders) from leaders))
$$;
revoke all on studio_coupons,studio_campaigns,studio_redemptions,studio_summary from public,anon,authenticated,service_role;
grant select on studio_coupons,studio_campaigns,studio_redemptions,studio_summary to service_role;
revoke all on function studio_report(date,date,uuid) from public,anon,authenticated;
grant execute on function studio_report(date,date,uuid) to service_role;
commit;

