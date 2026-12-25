// Run with npx tsx scripts/coupon-lifecycle.test.ts against a disposable LOCAL
// PostgreSQL cluster with Supabase role names. Never reads the app's credentials.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Client, Pool } from 'pg';
import { couponSettings, checkCoupon } from '../lib/coupons';
import { fullOwed, inrAmount, payableNowOf } from '../lib/booking-money';

const settings = { code: ' test ', discount_type: 'percentage', discount_value: 25 };
assert.equal(couponSettings(settings).code, 'TEST');
for (const bad of [
  { customer_type: 'any' }, { departures: ['2026-02-29'] }, { discount_value: 101 }, { discount_value: -1 }, { discount_type: 'unknown' },
  { usage_limit: 1.5 }, { per_user_limit: 0 }, { max_total_discount: -1 },
  { start_date: '2027-01-01', expiry_date: '2026-12-31' }, { expiry_date: '2026-02-29' },
  { apply_to_all_users: false, user_ids: [] }, { apply_to_all_trips: false }, { is_early_bird: true },
]) assert.throws(() => couponSettings({ ...settings, ...bad }));
// Name and notes stay out of the write unless the caller manages them.
assert.equal('name' in couponSettings(settings), false);
assert.deepEqual((({ name, admin_notes }) => ({ name, admin_notes }))(couponSettings({ ...settings, name: ' Diwali ', admin_notes: '' })),
  { name: 'Diwali', admin_notes: null });
assert.throws(() => couponSettings({ ...settings, name: 'x'.repeat(101) }));
assert.equal(inrAmount(1.005), 1.01);
assert.equal(payableNowOf({payment_method:'seat_lock',total_price:1000,final_amount:0,
  coupon_discount:100,wallet_amount_used:100,addons_total:50}),0);
assert.equal(fullOwed({ total_price: 500, coupon_discount: 100, wallet_amount_used: 400, final_amount: 0 }), 0);
assert.equal(fullOwed({ payment_method: 'seat_lock', total_price: 1000, final_amount: 100,
  coupon_discount: 200, wallet_amount_used: 50, addons_total: 25 }), 775);

const user = randomUUID(), trip = randomUUID(), other = randomUUID(), legacy = randomUUID();
const config = { host: '127.0.0.1', port: Number(process.env.COUPON_TEST_PORT),
  user: 'postgres', password: process.env.COUPON_TEST_PASSWORD, database: 'postgres' };
const database = 'coupon_test_' + randomUUID().replaceAll('-', '');
const migration = (name: string) => readFileSync('supabase/migrations/' + name + '.sql', 'utf8');

async function test() {
  assert.ok(config.port && config.password, 'Set COUPON_TEST_PORT and COUPON_TEST_PASSWORD');
  const root = new Client(config);
  await root.connect();
  await root.query('create database ' + database);
  const pool = new Pool({ ...config, database });
  const sql = async (text: string, args: unknown[] = []) => (await pool.query(text, args)).rows;
  try {
    await sql(`
      create schema auth;
      create function auth.uid() returns uuid language sql as $$select null::uuid$$;
      create function uuid_generate_v4() returns uuid language sql as $$select gen_random_uuid()$$;
      create table auth.users(id uuid primary key);
      create table profiles(id uuid,role text,wallet_balance numeric);
      create table wallet_transactions(user_id uuid,transaction_type text,amount numeric,balance_after numeric,
        description text,reference_type text, reference_id uuid);
      create table admin_activity_log(action_type text, metadata jsonb);
      create table payment_transactions(id uuid,booking_id uuid,user_id uuid,transaction_id text,amount numeric,
        payment_type text,payment_status text,payment_mode text,manual_payment_method_id uuid,manual_payment_snapshot jsonb);
      insert into profiles values ('${user}','user',50);
      create table trips(id uuid primary key, is_recurring boolean, start_date date);
      create table bookings(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users on delete set null,
        trip_id uuid, departure_date date,total_price numeric,booking_status text default 'pending',
        payment_status text default 'pending',razorpay_payment_id text, payment_mode text, rejection_reason text,
        reference_id text,payment_amount numeric,payment_method text,manual_payment_method_id uuid,
        manual_payment_snapshot jsonb,wallet_amount_used numeric default 0);
      insert into auth.users values ('${user}'),('${other}');
      insert into trips values ('${trip}',true,current_date-20);
    `);
    for (const name of ['20240101000008_supabase_payment_settings_coupons',
      '20240101000009_supabase_coupon_enhancements', '20240101000019_supabase_rpc_increment_coupon_usage',
      '20261112160000_server_only_booking_writes']) {
      await sql(migration(name));
    }
    await sql(`
      insert into coupon_codes(code,discount_type,discount_value) values ('Legacy','fixed',10),('UNKNOWN','fixed',5);
      insert into bookings(id,user_id,coupon_code,coupon_discount,booking_status) values
        ('${legacy}','${user}','Legacy',10,'confirmed'),(gen_random_uuid(),'${other}','UNKNOWN',5,'confirmed');
      insert into coupon_usages(coupon_id,booking_id,user_id,discount_amount)
        select id,'${legacy}','${user}',10 from coupon_codes where code='Legacy';
      grant all on all tables in schema public to service_role;
      grant select,insert,update,delete on coupon_codes,coupon_usages to authenticated;
    `);
    await sql("insert into coupon_codes(code,discount_value) values ('PERSONAL',10)");
    await sql("insert into admin_activity_log values ('coupon_generated',jsonb_build_object('coupon_code','PERSONAL'))");
    await sql(migration('20261220150000_coupon_lifecycle'));
    await sql('alter table profiles add first_name text, add last_name text, add email text; alter table trips add title text');
    await sql(migration('20261220170000_coupon_studio'));
    await sql(migration('20261224120000_coupon_details'));
    const [detailed] = await sql("insert into coupon_codes(code,discount_value,name,admin_notes) values ('NAMED',5,'Named','For staff') returning id");
    assert.deepEqual((await sql('select name,admin_notes,status,normalized from studio_coupons where id=$1',[detailed.id]))[0],
      { name: 'Named', admin_notes: 'For staff', status: 'active', normalized: 'NAMED' });
    for (const view of ['studio_coupons','studio_summary'])
      assert.equal((await sql("select has_table_privilege('authenticated',$1,'select') as exposed",[view]))[0].exposed,false);
    const info = async (code: string) => (await sql('select code,used_count,total_discount_given::float8 total,coupon_status(c) status from coupon_codes c where code=$1',[code]))[0];
    assert.deepEqual(await info('Legacy'), { code: 'Legacy', used_count: 1, total: 10, status: 'active' });
    assert.equal((await info('UNKNOWN')).status, 'inactive');
    assert.equal((await info('PERSONAL')).status, 'inactive');
    assert.equal((await sql("select count(*)::int n from coupon_reconciliation where reason='Booking snapshot without usage'"))[0].n, 1);
    await assert.rejects(sql("insert into coupon_codes(code,discount_value) values (' legacy ',1)"), /duplicate/);
    for (const role of ['authenticated', 'anon']) {
      const [access] = await sql(`select has_table_privilege($1,'coupon_codes','select') exposed,
        has_table_privilege($1,'coupon_usages','insert') writable,
        has_function_privilege($1,'coupon_quote(text,uuid,uuid,date,numeric)','execute') rpc`, [role]);
      assert.deepEqual(access, { exposed: false, writable: false, rpc: false });
    }
    const quote = async (code: string, base = 100, days = 10, buyer = user, tid = trip) =>
      (await sql('select coupon_quote($1,$2,$3,coupon_today()+$4::int,$5) q',[code,buyer,tid,days,base]))[0].q.discount_amount;
    await sql(`
      insert into coupon_codes(code,discount_value,max_discount) values ('PCT',12.5,20);
      insert into coupon_codes(code,discount_value,user_ids,trip_ids,is_early_bird,early_bird_days_before)
        values ('RESTRICTED',10,'["${user}"]','["${trip}"]',true,7);
      insert into coupon_codes(code,discount_value,expiry_date,start_date,is_active) values
        ('PAST',1,coupon_today()-1,null,true),('NEXT',1,null,coupon_today()+1,true),
        ('OFF',1,null,null,false),('TODAY',1,coupon_today(),coupon_today(),true);
    `);
    assert.equal(await quote(' legacy ',5),5);
    const passengerFare = 60;
    assert.equal(await quote('PCT', passengerFare), 7.5);
    assert.equal(await quote('PCT', passengerFare * 2), 15);
    assert.equal(await quote('PCT',100.04),12.51);
    assert.equal(await quote('PCT',200.08),20);
    assert.equal(await quote('TODAY'),1);
    assert.equal(await quote('RESTRICTED',100,7),10);
    await assert.rejects(quote('RESTRICTED',100,6), /departure/);
    await assert.rejects(quote('RESTRICTED',100,10,other), /Invalid/);
    await assert.rejects(quote('RESTRICTED',100,10,user,other), /trip/);
    await assert.rejects(quote('PAST'), /expired/);
    await assert.rejects(quote('NEXT'), /scheduled/);
    await assert.rejects(quote('OFF'), /inactive/);
    const reserve = (code: string, amount=10, buyer=user) => sql(`insert into bookings(user_id,trip_id,total_price,coupon_code,coupon_discount)
      values ($1,$2,100,$3,$4) returning id`,[buyer,trip,code,amount]);
    // Studio campaigns share capacity across distinct coupon row locks.
    const [{id:campaign}] = await sql("insert into coupon_campaigns(name,budget) values('Summer',10) returning id");
    await sql(`insert into coupon_codes(code,discount_type,discount_value,campaign_id)
      values ('A1','fixed',10,$1),('A2','fixed',10,$1)`,[campaign]);
    await sql("update coupon_campaigns set is_active=false where id=$1",[campaign]);
    await assert.rejects(quote('A1'),/inactive/);
    await sql("update coupon_campaigns set is_active=true where id=$1",[campaign]);
    await sql("update coupon_codes set customer_type='first',departures=array[coupon_today()+10] where code='A1'");
    await assert.rejects(quote('A1'),/eligible/);
    await sql("update coupon_codes set customer_type='returning' where code='A1'");
    await assert.rejects(quote('A1',100,9),/Departure/);
    assert.equal(await quote('A1'),10);
    await sql("update coupon_codes set departures=null where code='A1'");
    await sql("insert into coupon_codes(code,discount_value,draft) values ('DRAFT',5,true)");
    await assert.rejects(quote('DRAFT'), /draft/);
    await sql("update coupon_codes set draft=false where code='DRAFT'");
    assert.equal(await quote('DRAFT'),5);
    await sql("set role service_role; select * from studio_summary; select * from studio_campaigns; reset role;");
    const preview = couponSettings({...settings,campaign_id:campaign});
    assert.equal((await sql('select simulate_coupon($1,null,$2,$3,null,100) q',[preview,user,trip]))[0].q.discount_amount,10);
    const attempts=await Promise.allSettled([reserve('A1'),reserve('A2')]);
    assert.equal(attempts.filter(r=>r.status==='fulfilled').length,1);
    const [held]=await sql("select id,coupon_code from bookings where coupon_code in ('A1','A2')");
    const stats=async()=> (await sql("select spent::int,redemptions::int,revenue::int from studio_campaigns where id=$1",[campaign]))[0];
    assert.deepEqual(await stats(),{spent:10,redemptions:0,revenue:0});
    await sql("update bookings set booking_status='confirmed' where id=$1",[held.id]);
    assert.deepEqual(await stats(),{spent:10,redemptions:1,revenue:90});
    const [report]=await sql("select studio_report(coupon_today(),coupon_today(),id) as data from coupon_codes where code=$1",[held.coupon_code]);
    assert.equal(report.data.leaders[0].discounts,10);
    assert.equal(report.data.trend[0].revenue,90);
    await sql("update bookings set booking_status='cancelled' where id=$1",[held.id]);
    assert.deepEqual(await stats(),{spent:0,redemptions:0,revenue:0});
    await assert.rejects(sql('update coupon_codes set campaign_id=null where code=$1',[held.coupon_code]),/Duplicate/);
    await sql('update coupon_campaigns set archived_at=now() where id=$1',[campaign]);
    await assert.rejects(quote('A2'),/archived/);
    assert.equal((await sql("select has_table_privilege('authenticated','studio_redemptions','select') as exposed"))[0].exposed,false);
    await sql(`insert into coupon_codes(code,discount_type,discount_value,usage_limit,per_user_limit,max_total_discount)
      values ('GLOBAL','fixed',10,1,null,null),('USER','fixed',10,null,1,null),
        ('BUDGET','fixed',10,null,null,15),('FLOW','fixed',10,null,null,null)`);
    for (const code of ['GLOBAL','USER','BUDGET']) {
      const results = await Promise.allSettled(Array.from({length: 8}, () => reserve(code)));
      assert.equal(results.filter(r => r.status === 'fulfilled').length,1);
      assert.equal((await info(code)).total,10);
      assert.equal((await sql('select count(*)::int n from bookings where coupon_code=$1',[code]))[0].n,1);
    }
    await reserve('USER',10,other);
    assert.equal(await quote('BUDGET'),5);
    await reserve('BUDGET',5);
    await assert.rejects(quote('BUDGET'),/exhausted/);
    await assert.rejects(reserve('FLOW',1), /changed/);
    await sql("alter table coupon_usages add constraint simulate_failure check (discount_amount<>10) not valid");
    await assert.rejects(reserve('FLOW'), /simulate_failure/);
    await sql("alter table coupon_usages drop constraint simulate_failure");
    assert.equal((await info('FLOW')).used_count,0);
    assert.equal((await sql("select count(*)::int n from bookings where coupon_code='FLOW'"))[0].n,0);
    const client = await pool.connect();
    try {
      await client.query('begin');
      await client.query('set local role service_role');
      await client.query("insert into bookings(user_id,trip_id,total_price,coupon_code,coupon_discount,payment_mode,reference_id) values ($1,$2,100,'FLOW',10,'manual','ref')",[user,trip]);
      assert.equal((await client.query("select * from payment_transactions where transaction_id='ref'")).rowCount,1);
    } finally {
      await client.query('rollback');
      client.release();
    }
    const key = randomUUID();
    const walletBooking = (amount: number) => sql(`insert into bookings(user_id,trip_id,total_price,coupon_code,
      coupon_discount,wallet_amount_used,coupon_request_key) values ($1,$2,100,'FLOW',10,$3,$4) returning id`,
      [user,trip,amount,key]);
    await assert.rejects(walletBooking(60),/Insufficient wallet/);
    assert.equal((await info('FLOW')).total,0);
    const [paid] = await walletBooking(10);
    await assert.rejects(walletBooking(10),/duplicate/);
    assert.equal((await sql('select wallet_balance::int balance from profiles'))[0].balance,40);
    await sql("update bookings set booking_status='cancelled',payment_status='failed',coupon_recoverable=true where id=$1",[paid.id]);
    await sql("update bookings set booking_status='confirmed',razorpay_payment_id='pay_ok',payment_status='paid' where id=$1",[paid.id]);
    assert.equal((await info('FLOW')).used_count,1);
    await sql("update bookings set booking_status='cancelled' where id=$1",[paid.id]);
    const [expired] = await sql("update bookings set booking_status='cancelled',coupon_recoverable=true where coupon_code='GLOBAL' returning id");
    await reserve('GLOBAL',10,other);
    await sql("update bookings set booking_status='confirmed',razorpay_payment_id='late' where id=$1",[expired.id]);
    assert.equal((await info('GLOBAL')).used_count,1);
    assert.equal((await info('GLOBAL')).status,'inactive');
    assert.equal((await sql('select state from coupon_usages where booking_id=$1',[expired.id]))[0].state,'review');
    const [b] = await reserve('FLOW');
    const status = (s: string, p: string) => sql('update bookings set booking_status=$1,payment_status=$2 where id=$3',[s,p,b.id]);
    const state = async () => (await sql('select state from coupon_usages where booking_id=$1',[b.id]))[0].state;
    assert.equal(await state(),'reserved');
    await Promise.all([status('cancelled','failed'),status('cancelled','failed')]);
    assert.equal(await state(),'released');
    assert.equal((await info('FLOW')).total,0);
    await Promise.all([status('seat_locked','partial'),status('seat_locked','partial')]);
    assert.equal(await state(),'redeemed');
    assert.equal((await info('FLOW')).total,10);
    await status('confirmed','refunded');
    assert.equal(await state(),'redeemed');
    await status('cancelled','refunded');
    await status('cancelled','refunded');
    assert.equal(await state(),'reversed');
    assert.equal((await info('FLOW')).total,0);
    await assert.rejects(sql('update bookings set coupon_discount=0 where id=$1',[b.id]), /immutable/);
    const [rejected] = await reserve('FLOW');
    await sql("update bookings set booking_status='rejected' where id=$1",[rejected.id]);
    assert.equal((await info('FLOW')).total,0);
    const [racing] = await reserve('FLOW');
    await Promise.all([
      sql("update bookings set booking_status='confirmed',payment_status='paid' where id=$1 and booking_status='pending'",[racing.id]),
      sql("update bookings set booking_status='cancelled' where id=$1 and booking_status='pending'",[racing.id]),
    ]);
    const [winner] = await sql('select booking_status,state from bookings b join coupon_usages u on u.booking_id=b.id where b.id=$1',[racing.id]);
    const confirmed = winner.booking_status === 'confirmed';
    assert.equal(winner.state,confirmed ? 'redeemed' : 'released');
    assert.equal((await info('FLOW')).used_count,confirmed ? 1 : 0);
    await sql("update coupon_codes set archived_at=now() where code='FLOW'");
    await assert.rejects(quote('FLOW'), /archived/);
    await sql('delete from bookings where id=$1',[b.id]);
    assert.equal((await sql("select state from coupon_usages where booking_id is null"))[0].state,'reversed');
    await sql('delete from auth.users where id=$1',[user]);
    assert.equal((await info('RESTRICTED')).status,'archived');
    assert.equal((await sql('select user_id from coupon_usages where booking_id=$1',[legacy]))[0].user_id,null);
    const failed = await checkCoupon({ rpc: async () => ({error: {code:'P0001',message:'Invalid coupon code'}}) } as any,
      {code:'X',userId:user,tripId:trip,amount:10});
    assert.equal(failed.ok,false);
    console.log('Coupon settings, money, authorization, migration, campaigns, analytics, concurrency and lifecycle passed.');
  } finally {
    await pool.end();
    await root.query('drop database ' + database);
    await root.end();
  }
}
test().catch(error => { console.error(error); process.exitCode = 1; });
