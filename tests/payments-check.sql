-- =====================================================================
-- tests/payments-check.sql — payment ledger (migrations/005) ke SQL checks.
-- Plain SQL (koi psql \ command nahi), isliye psql aur PGlite dono par chalta hai.
-- Pehle chalana: auth stub (tests/stub-auth.sql), schema.sql, migrations 002-005. Chalane ka tarika: tests/run-payments-check.mjs
-- Result pay_log table mein: label, pass, detail.
-- =====================================================================
create table public.pay_log (id serial primary key, label text, pass boolean, detail text);
grant all on public.pay_log to authenticated, anon;
grant usage, select on sequence public.pay_log_id_seq to authenticated, anon;
create table public.pay_ids (k text primary key, v uuid);
grant all on public.pay_ids to authenticated, anon;

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'ownerA@x.com'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'ownerB@x.com'),
  ('cccccccc-0000-0000-0000-000000000003', 'staffA@x.com');

-- Helper: SQL ko kisi user ke roop mein chalao; expected SQLSTATE (+ optional message ka hissa)
create or replace function public.p_run(p_uid uuid, p_sql text, p_label text, p_expect text, p_msg text default null)
returns void language plpgsql as $$
declare v_state text := 'OK'; v_msg text := ''; begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid)::text, true);
  begin
    execute 'set local role authenticated';
    execute p_sql;
  exception when others then v_state := sqlstate; v_msg := sqlerrm; end;
  execute 'reset role';
  insert into public.pay_log(label, pass, detail)
  values (p_label, v_state = p_expect and (p_msg is null or v_msg like '%' || p_msg || '%'), 'got ' || v_state || ' ' || v_msg);
end $$;
create or replace function public.p_check(p_label text, p_pass boolean, p_detail text)
returns void language sql as $$ insert into public.pay_log(label, pass, detail) values (p_label, coalesce(p_pass, false), p_detail) $$;

do $$
declare
  oa uuid := 'aaaaaaaa-0000-0000-0000-000000000001'; ob uuid := 'bbbbbbbb-0000-0000-0000-000000000002';
  sa uuid := 'cccccccc-0000-0000-0000-000000000003';
  ga uuid; gb uuid; b1 uuid; b2 uuid; bc uuid; bb uuid; r record; n int; v_bal numeric; v_paid numeric; v_status text; v_pay uuid;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', oa)::text, true);
  set local role authenticated; ga := public.create_garden('Garden A', '9000000001'); reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', ob)::text, true);
  set local role authenticated; gb := public.create_garden('Garden B', '9000000002'); reset role;
  insert into public.garden_members (garden_id, user_id, role, display_name) values (ga, sa, 'staff', 'Staff A');

  perform set_config('request.jwt.claims', json_build_object('sub', oa)::text, true);
  set local role authenticated;
  -- b1: total 1,00,000, advance 30,000 (purana tareeka). b2: total 50,000, koi advance nahi. bc: cancelled.
  b1 := public.save_booking(ga, '{"customer_name":"Ramesh","phone":"9876543210","event_type":"shaadi","event_date":"2027-02-10","slot":"din","guests":100,"status":"confirmed"}'::jsonb,
    '{"discount":0,"advance":30000,"balance_paid":0}'::jsonb, '[{"item_name":"Hall","unit_type":"event","quantity":1,"unit_rate":100000}]'::jsonb, null);
  b2 := public.save_booking(ga, '{"customer_name":"Sunita","phone":"9123456780","event_type":"reception","event_date":"2027-02-12","slot":"raat","guests":100,"status":"confirmed"}'::jsonb,
    '{"discount":0,"advance":0,"balance_paid":0}'::jsonb, '[{"item_name":"Hall","unit_type":"event","quantity":1,"unit_rate":50000}]'::jsonb, null);
  bc := public.save_booking(ga, '{"customer_name":"Cancel","phone":"9000000009","event_type":"shaadi","event_date":"2027-02-14","slot":"din","guests":10,"status":"confirmed"}'::jsonb,
    '{"discount":0,"advance":0,"balance_paid":0}'::jsonb, '[{"item_name":"Hall","unit_type":"event","quantity":1,"unit_rate":10000}]'::jsonb, null);
  reset role;
  update public.bookings set status = 'cancelled' where id = bc;
  perform set_config('request.jwt.claims', json_build_object('sub', ob)::text, true);
  set local role authenticated;
  bb := public.save_booking(gb, '{"customer_name":"B Cust","phone":"9000000008","event_type":"shaadi","event_date":"2027-02-10","slot":"din","guests":10,"status":"confirmed"}'::jsonb,
    '{"discount":0,"advance":0,"balance_paid":0}'::jsonb, '[{"item_name":"Hall","unit_type":"event","quantity":1,"unit_rate":20000}]'::jsonb, null);
  reset role;
  insert into public.pay_ids values ('ga', ga), ('gb', gb), ('b1', b1), ('b2', b2), ('bc', bc), ('bb', bb);

  select count(*) into n from public.booking_payments;
  perform public.p_check('P00 ledger starts empty, old advance untouched', n = 0 and (select balance from public.booking_money where booking_id = b1) = 70000, 'rows=' || n);

  -- P01 owner pehli payment
  perform public.p_run(oa, format('select * from public.add_payment(%L, 20000, ''upi'', ''2027-01-05'', ''pehli kisht'')', b1), 'P01 owner adds payment', 'OK');
  select balance, balance_paid, payment_status into v_bal, v_paid, v_status from public.booking_money where booking_id = b1;
  perform public.p_check('P01b balance 50000, balance_paid 20000, pending', v_bal = 50000 and v_paid = 20000 and v_status = 'pending', format('bal=%s paid=%s %s', v_bal, v_paid, v_status));
  select receipt_no into n from public.booking_payments where booking_id = b1 order by created_at limit 1;
  perform public.p_check('P01c first receipt number is 1', n = 1, 'receipt=' || coalesce(n::text, 'null'));

  -- P02 doosri payment: receipt 2
  perform public.p_run(oa, format('select * from public.add_payment(%L, 10000, ''cash'', ''2027-01-20'', null)', b1), 'P02 second payment', 'OK');
  select max(receipt_no) into n from public.booking_payments where garden_id = ga;
  select balance into v_bal from public.booking_money where booking_id = b1;
  perform public.p_check('P02b receipt 2, balance 40000', n = 2 and v_bal = 40000, format('receipt=%s bal=%s', n, v_bal));

  -- P03 overpay rok diya, kuch nahi badla
  perform public.p_run(oa, format('select * from public.add_payment(%L, 40000.01, ''cash'', ''2027-01-21'', null)', b1), 'P03 overpay rejected', 'P0001', 'OVERPAY');
  select balance into v_bal from public.booking_money where booking_id = b1;
  select count(*) into n from public.booking_payments where booking_id = b1;
  perform public.p_check('P03b overpay changed nothing', v_bal = 40000 and n = 2, format('bal=%s rows=%s', v_bal, n));
  select receipt_seq into n from public.gardens where id = ga;
  perform public.p_check('P03c failed payment did not use a receipt number', n = 2, 'seq=' || n);

  -- P04 poora baaki: paid
  perform public.p_run(oa, format('select * from public.add_payment(%L, 40000, ''bank'', ''2027-01-25'', null)', b1), 'P04 exact remaining accepted', 'OK');
  select balance, payment_status into v_bal, v_status from public.booking_money where booking_id = b1;
  perform public.p_check('P04b balance 0 and paid', v_bal = 0 and v_status = 'paid', format('bal=%s %s', v_bal, v_status));
  perform public.p_run(oa, format('select * from public.add_payment(%L, 1, ''cash'', ''2027-01-26'', null)', b1), 'P04c payment on fully paid booking rejected', 'P0001', 'OVERPAY');

  -- P05 staff
  perform public.p_run(sa, format('select * from public.add_payment(%L, 100, ''cash'', ''2027-01-26'', null)', b2), 'P05 staff cannot add payment', '42501');
  perform public.p_run(sa, format('insert into public.booking_payments (booking_id, garden_id, receipt_no, paid_on, amount) values (%L, %L, 99, ''2027-01-26'', 100)', b2, ga), 'P05b staff direct insert denied', '42501');
  perform set_config('request.jwt.claims', json_build_object('sub', sa)::text, true);
  set local role authenticated; select count(*) into n from public.booking_payments; reset role;
  perform public.p_check('P05c staff sees 0 payment rows', n = 0, 'rows=' || n);
  perform public.p_run(sa, format('select public.void_payment(%L)', (select id from public.booking_payments limit 1)), 'P05d staff cannot void', '42501');

  -- P06 doosra owner
  perform public.p_run(ob, format('select * from public.add_payment(%L, 100, ''cash'', ''2027-01-26'', null)', b2), 'P06 other owner cannot pay on A booking', '42501');
  perform set_config('request.jwt.claims', json_build_object('sub', ob)::text, true);
  set local role authenticated; select count(*) into n from public.booking_payments; reset role;
  perform public.p_check('P06b other owner sees 0 of A payments', n = 0, 'rows=' || n);
  perform public.p_run(ob, format('delete from public.booking_payments where garden_id = %L', ga), 'P06c other owner direct delete denied', '42501');
  perform public.p_run(oa, format('delete from public.booking_payments where garden_id = %L', ga), 'P06d owner direct delete denied too (only via functions)', '42501');
  perform public.p_run(oa, format('update public.booking_payments set amount = 1 where garden_id = %L', ga), 'P06e owner direct update denied', '42501');

  -- P07 garden B numbering alag
  perform public.p_run(ob, format('select * from public.add_payment(%L, 5000, ''cash'', ''2027-01-26'', null)', bb), 'P07 garden B first payment', 'OK');
  select receipt_no into n from public.booking_payments where garden_id = gb;
  perform public.p_check('P07b garden B receipt starts at 1', n = 1, 'receipt=' || n);

  -- P08 cancelled
  perform public.p_run(oa, format('select * from public.add_payment(%L, 100, ''cash'', ''2027-01-26'', null)', bc), 'P08 cancelled booking rejected', 'P0001', 'BOOKING_CANCELLED');

  -- P09 galat input
  perform public.p_run(oa, format('select * from public.add_payment(%L, 0, ''cash'', ''2027-01-26'', null)', b2), 'P09 zero amount rejected', 'P0001', 'AMOUNT_INVALID');
  perform public.p_run(oa, format('select * from public.add_payment(%L, -5, ''cash'', ''2027-01-26'', null)', b2), 'P09b negative rejected', 'P0001', 'AMOUNT_INVALID');
  perform public.p_run(oa, format('select * from public.add_payment(%L, 100, ''cheque'', ''2027-01-26'', null)', b2), 'P09c bad mode rejected', 'P0001', 'MODE_INVALID');
  perform public.p_run(oa, format('select * from public.add_payment(%L, 100, ''cash'', null, null)', b2), 'P09d null date rejected', 'P0001', 'DATE_INVALID');
  perform public.p_run(oa, format('select * from public.add_payment(%L, 100, ''cash'', ''2027-01-26'', %L)', b2, repeat('x', 201)), 'P09e note over 200 chars rejected', '23514');
  perform public.p_run(oa, 'select * from public.add_payment(gen_random_uuid(), 100, ''cash'', ''2027-01-26'', null)', 'P09f unknown booking', 'P0002');

  -- P10 void
  select id into v_pay from public.booking_payments where booking_id = b1 and receipt_no = 2;
  perform public.p_run(oa, format('select public.void_payment(%L)', v_pay), 'P10 owner voids payment', 'OK');
  select balance, payment_status into v_bal, v_status from public.booking_money where booking_id = b1;
  perform public.p_check('P10b void gives back 10000 to balance, pending again', v_bal = 10000 and v_status = 'pending', format('bal=%s %s', v_bal, v_status));
  select count(*) into n from public.booking_payments where id = v_pay and voided_at is not null;
  perform public.p_check('P10c voided row is kept', n = 1, 'rows=' || n);
  perform public.p_run(oa, format('select public.void_payment(%L)', v_pay), 'P10d void twice rejected', 'P0001', 'ALREADY_VOIDED');
  perform public.p_run(oa, format('select * from public.add_payment(%L, 10000, ''cash'', ''2027-02-01'', null)', b1), 'P10e pay again after void', 'OK');
  select max(receipt_no) into n from public.booking_payments where garden_id = ga;
  perform public.p_check('P10f receipt numbers never reused (next is 4)', n = 4, 'max=' || n);

  -- P11 booking form se jama kam kiya to void rukta hai
  perform set_config('request.jwt.claims', json_build_object('sub', oa)::text, true);
  set local role authenticated;
  perform public.save_booking(ga, '{"customer_name":"Sunita","phone":"9123456780","event_type":"reception","event_date":"2027-02-12","slot":"raat","guests":100,"status":"confirmed"}'::jsonb,
    '{"discount":0,"advance":0,"balance_paid":0}'::jsonb, '[{"item_name":"Hall","unit_type":"event","quantity":1,"unit_rate":50000}]'::jsonb, b2);
  reset role;
  perform public.p_run(oa, format('select * from public.add_payment(%L, 15000, ''cash'', ''2027-02-02'', null)', b2), 'P11 payment on b2', 'OK');
  select id into v_pay from public.booking_payments where booking_id = b2 limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub', oa)::text, true);
  set local role authenticated;
  perform public.save_booking(ga, '{"customer_name":"Sunita","phone":"9123456780","event_type":"reception","event_date":"2027-02-12","slot":"raat","guests":100,"status":"confirmed"}'::jsonb,
    '{"discount":0,"advance":0,"balance_paid":0}'::jsonb, '[{"item_name":"Hall","unit_type":"event","quantity":1,"unit_rate":50000}]'::jsonb, b2);
  reset role;
  perform public.p_run(oa, format('select public.void_payment(%L)', v_pay), 'P11b void blocked when form lowered jama', 'P0001', 'LEDGER_MISMATCH');

  -- P12 anon
  perform public.p_check('P12 anon has no execute on add_payment', not has_function_privilege('anon', 'public.add_payment(uuid, numeric, text, date, text)', 'execute'), 'anon');
  perform public.p_check('P12b anon has no select on booking_payments', not has_table_privilege('anon', 'public.booking_payments', 'select'), 'anon');
  perform public.p_check('P12c authenticated has no direct insert on booking_payments', not has_table_privilege('authenticated', 'public.booking_payments', 'insert'), 'auth');

  -- P13 purani booking (koi ledger payment nahi) ka hisaab nahi badla
  select balance, balance_paid into v_bal, v_paid from public.booking_money where booking_id = bb;
  perform public.p_check('P13 other-garden booking money only changed by its own payment', v_bal = 15000 and v_paid = 5000, format('bal=%s paid=%s', v_bal, v_paid));
end $$;
