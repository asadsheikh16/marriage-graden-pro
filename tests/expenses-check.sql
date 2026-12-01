-- =====================================================================
-- tests/expenses-check.sql — expenses (migrations/004) ke SQL checks.
-- schema.sql + migrations/002 + 003 + 004 local PostgreSQL 15 par chalakar
-- kharcha module ke database rules check karta hai. Supabase par nahi chalta.
-- Chalane ka tarika: tests/run-expenses-check.sh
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
\i migrations/004_expenses.sql

create table public.exp_log (id serial primary key, label text, pass boolean, detail text);
grant all on public.exp_log to authenticated, anon;

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'ownerA@x.com'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'ownerB@x.com'),
  ('cccccccc-0000-0000-0000-000000000003', 'staffA@x.com');

create or replace function public.e_check(p_label text, p_pass boolean, p_detail text)
returns void language sql security definer set search_path = public, pg_temp as $$
  insert into public.exp_log (label, pass, detail) values (p_label, p_pass, p_detail);
$$;
grant execute on function public.e_check(text, boolean, text) to authenticated;

-- Helper: SQL ko kisi user ke roop mein chalao, expected SQLSTATE check karo ('OK' = koi error nahi)
create or replace function public.e_run(p_uid uuid, p_sql text, p_label text, p_expect text)
returns void language plpgsql as $$
declare v_state text := 'OK'; v_msg text := ''; begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid)::text, true);
  begin
    execute 'set local role authenticated';
    execute p_sql;
  exception when others then
    v_state := sqlstate; v_msg := sqlerrm;
  end;
  execute 'reset role';
  insert into public.exp_log(label, pass, detail)
  values (p_label, v_state = p_expect, 'got ' || v_state || ' ' || v_msg);
end $$;

-- Garden A (owner A) + staff A; Garden B (owner B)
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001"}', false);
set role authenticated;
select public.create_garden('Garden A', '9000000001') as garden_a \gset
reset role;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-000000000002"}', false);
set role authenticated;
select public.create_garden('Garden B', '9000000002') as garden_b \gset
reset role;
insert into public.garden_members (garden_id, user_id, role, display_name)
values (:'garden_a', 'cccccccc-0000-0000-0000-000000000003', 'staff', 'Staff A');

-- E01: owner kharcha likh sakta hai
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001"}', false);
set role authenticated;
insert into public.expenses (garden_id, expense_date, category, description, amount)
values (:'garden_a', '2027-01-15', 'catering', 'Khana advance', 5000);
insert into public.expenses (garden_id, expense_date, category, description, amount)
values (:'garden_a', '2027-01-20', 'staff', 'Mazdoor payment', 3000);
reset role;
select public.e_check('E01 owner kharcha likh sakta hai',
  (select count(*) = 2 from public.expenses where garden_id = :'garden_a'),
  'owner ke 2 expenses');

-- E02: staff ko expenses nahi dikhte
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-000000000003"}', false);
set role authenticated;
select public.e_check('E02 staff expenses nahi dekh sakta',
  (select count(*) = 0 from public.expenses where garden_id = :'garden_a'),
  'staff ko 0 rows dikhi (asal 2)');
reset role;

-- E03: staff insert nahi kar sakta (RLS 42501)
select public.e_run('cccccccc-0000-0000-0000-000000000003',
  format($f$insert into public.expenses (garden_id, expense_date, category, description, amount)
    values (%L, '2027-01-15', 'other', 'Staff ka kharcha', 100)$f$, :'garden_a'),
  'E03 staff expense insert nahi kar sakta', '42501');

-- E04: owner B ko garden A ka kharcha nahi dikhta
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-000000000002"}', false);
set role authenticated;
select public.e_check('E04 doosre garden ka kharcha nahi dikhta',
  (select count(*) = 0 from public.expenses where garden_id = :'garden_a'),
  'owner B ko 0 rows dikhi');
reset role;

-- E05: expense_summary sahi jod deta hai (owner)
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001"}', false);
set role authenticated;
select public.e_check('E05 expense_summary sahi total',
  (select coalesce(sum(total),0) = 8000 and count(*) = 2
   from public.expense_summary(:'garden_a', '2027-01-01', '2027-01-31')),
  'summary 8000 / 2 categories');
select public.e_check('E06 expense_summary date range ke bahar ignore',
  (select coalesce(sum(total),0) = 0
   from public.expense_summary(:'garden_a', '2027-02-01', '2027-02-28')),
  'Feb mein 0');
reset role;

-- E07: staff expense_summary call kare to OWNER_ONLY
select public.e_run('cccccccc-0000-0000-0000-000000000003',
  format('select * from public.expense_summary(%L, %L, %L)', :'garden_a', '2027-01-01', '2027-01-31'),
  'E07 staff expense_summary: OWNER_ONLY', '42501');

-- E08: amount 0 ya negative nahi chalega
select public.e_run('aaaaaaaa-0000-0000-0000-000000000001',
  format($f$insert into public.expenses (garden_id, expense_date, category, description, amount)
    values (%L, '2027-01-15', 'other', 'Zero amount', 0)$f$, :'garden_a'),
  'E08 zero/negative amount reject', '23514');

-- Summary
select label, pass, detail from public.exp_log order by id;
