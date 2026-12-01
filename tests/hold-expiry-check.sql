-- =====================================================================
-- tests/hold-expiry-check.sql — hold_until (migrations/003) ke SQL checks.
-- schema.sql + migrations/002 + migrations/003 local PostgreSQL 15 par chalakar
-- hold ki aakhri date ka database rule check karta hai. Supabase par nahi chalta.
-- Chalane ka tarika: tests/run-hold-expiry-check.sh
-- =====================================================================
\set ON_ERROR_STOP 0
drop schema if exists auth cascade;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claims', true)::json->>'sub', '')::uuid $$;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
grant usage on schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated;

drop schema if exists public cascade;
create schema public;
grant usage on schema public to anon, authenticated;
\i schema.sql
\i migrations/002_public_venues.sql
\i migrations/003_hold_expiry.sql

create table public.hold_log (id serial primary key, label text, pass boolean, detail text);
grant all on public.hold_log to authenticated, anon;

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'ownerA@x.com');

-- Helper: check row likho (postgres ke roop mein banao, role set karne se PEHLE)
create or replace function public.h_check(p_label text, p_pass boolean, p_detail text)
returns void language sql security definer set search_path = public, pg_temp as $$
  insert into public.hold_log (label, pass, detail) values (p_label, p_pass, p_detail);
$$;
grant execute on function public.h_check(text, boolean, text) to authenticated;

select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001"}', false);
set role authenticated;
select public.create_garden('Garden A', '9000000001') as garden_a \gset

-- Nai bookings alag-alag statements mein banao (ek hi statement ke andar function ki
-- likhi hui row baaki select ko nahi dikhti - snapshot rule), phir check alag statement mein.
create temporary table ids (label text primary key, id uuid);

select public.save_booking(:'garden_a',
  '{"customer_name":"Hold Wala","phone":"9876543210","event_type":"shaadi","event_date":"2027-03-10","slot":"din","guests":100,"status":"hold","hold_until":"2027-02-01"}'::jsonb,
  null, '[]'::jsonb, null) as b1 \gset
insert into ids values ('b1', :'b1');

select public.save_booking(:'garden_a',
  '{"customer_name":"Confirm Wala","phone":"9876543210","event_type":"shaadi","event_date":"2027-03-11","slot":"din","guests":100,"status":"confirmed","hold_until":"2027-02-01"}'::jsonb,
  null, '[]'::jsonb, null) as b2 \gset
insert into ids values ('b2', :'b2');

select public.save_booking(:'garden_a',
  '{"customer_name":"Purana App","phone":"9876543210","event_type":"shaadi","event_date":"2027-03-12","slot":"din","guests":100,"status":"hold"}'::jsonb,
  null, '[]'::jsonb, null) as b3 \gset
insert into ids values ('b3', :'b3');

select public.save_booking(:'garden_a',
  '{"customer_name":"Badalne Wala","phone":"9876543210","event_type":"shaadi","event_date":"2027-03-13","slot":"din","guests":100,"status":"hold","hold_until":"2027-02-01"}'::jsonb,
  null, '[]'::jsonb, null) as b4 \gset
insert into ids values ('b4', :'b4');

select public.save_booking(:'garden_a',
  '{"customer_name":"Wapas Hold","phone":"9876543210","event_type":"shaadi","event_date":"2027-03-14","slot":"din","guests":100,"status":"confirmed"}'::jsonb,
  null, '[]'::jsonb, null) as b5 \gset
insert into ids values ('b5', :'b5');

-- hold -> confirm
select public.save_booking(:'garden_a',
  '{"customer_name":"Badalne Wala","phone":"9876543210","event_type":"shaadi","event_date":"2027-03-13","slot":"din","guests":100,"status":"confirmed"}'::jsonb,
  null, '[]'::jsonb, (select id from ids where label='b4')) as b4u \gset
-- confirm -> hold (nayi date ke saath)
select public.save_booking(:'garden_a',
  '{"customer_name":"Wapas Hold","phone":"9876543210","event_type":"shaadi","event_date":"2027-03-14","slot":"din","guests":100,"status":"hold","hold_until":"2027-02-15"}'::jsonb,
  null, '[]'::jsonb, (select id from ids where label='b5')) as b5u \gset

-- Ab checks (har ek alag statement, taaki pichhli saves dikhein)
select public.h_check('hold + hold_until -> date save hoti hai',
  (select hold_until = '2027-02-01'::date from public.bookings where id = (select id from ids where label='b1')),
  (select coalesce(hold_until::text, 'NULL') from public.bookings where id = (select id from ids where label='b1')));

select public.h_check('confirmed par hold_until hamesha NULL',
  (select hold_until is null from public.bookings where id = (select id from ids where label='b2')),
  (select coalesce(hold_until::text, 'NULL') from public.bookings where id = (select id from ids where label='b2')));

select public.h_check('bina hold_until wala hold -> NULL, koi error nahi',
  (select hold_until is null from public.bookings where id = (select id from ids where label='b3')),
  'ok');

select public.h_check('hold -> confirm hone par hold_until saaf',
  (select hold_until is null from public.bookings where id = (select id from ids where label='b4')),
  (select coalesce(hold_until::text, 'NULL') from public.bookings where id = (select id from ids where label='b4')));

select public.h_check('confirm -> hold hone par hold_until set',
  (select hold_until = '2027-02-15'::date from public.bookings where id = (select id from ids where label='b5')),
  (select coalesce(hold_until::text, 'NULL') from public.bookings where id = (select id from ids where label='b5')));

select public.h_check('expired hold ke upar confirmed booking ban sakti hai',
  (public.save_booking(:'garden_a',
    '{"customer_name":"Upar Booking","phone":"9876543210","event_type":"shaadi","event_date":"2027-03-10","slot":"din","guests":50,"status":"confirmed"}'::jsonb,
    null, '[]'::jsonb, null) is not null),
  'saved');

reset role;

-- Summary
select count(*) as total, count(*) filter (where pass) as passed, count(*) filter (where not pass) as failed from public.hold_log;
