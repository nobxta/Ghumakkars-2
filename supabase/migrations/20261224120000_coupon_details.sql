-- Phase 3: display name and internal notes for the admin Coupon Studio.
-- Additive only. Apply after 20261220170000_coupon_studio.sql. No row is changed.
-- Views are recreated because "c.*" is expanded when a view is created; they hold no data.
begin;
set local lock_timeout='5s';
alter table public.coupon_codes
 add column name text check(length(trim(name)) between 1 and 100),
 add column admin_notes text check(length(admin_notes)<=2000);

drop view public.studio_summary;
drop view public.studio_coupons;
create view public.studio_coupons with (security_invoker=true) as
 select c.*,coupon_status(c) as status,g.name as campaign,upper(trim(c.code)) normalized,
 (c.created_at at time zone 'Asia/Kolkata')::date as day
 from coupon_codes c left join coupon_campaigns g on g.id=c.campaign_id;
create view public.studio_summary with (security_invoker=true) as
 select (select count(*) from coupon_codes) total,(select count(*) from studio_coupons where status='active') active,
 count(*) redemptions,coalesce(sum(discount_amount),0) discounts,coalesce(sum(revenue),0) revenue
 from studio_redemptions where status='redeemed';
revoke all on studio_coupons,studio_summary from public,anon,authenticated,service_role;
grant select on studio_coupons,studio_summary to service_role;
commit;
