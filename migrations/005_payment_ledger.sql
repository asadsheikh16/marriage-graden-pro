-- =====================================================================
-- migrations/005_payment_ledger.sql — payment ledger (har payment ki alag entry + receipt number).
-- schema.sql + 002 + 003 + 004 ke BAAD chalana hai. Sirf ADD karta hai: koi purani table/column/row
-- nahi badalti ya hatati. Purani bookings ka advance / balance_paid jaisa tha waisa hi rehta hai.
-- Fresh project par ye file schema ke saath chalayein (is file ko schema.sql mein copy nahi kiya gaya).
--
-- Rule: payments PAISA hain, isliye OWNER ONLY (booking_money jaisa). Staff ko koi row nahi dikhti.
-- Likhna sirf functions se: add_payment aur void_payment (direct insert/update/delete band).
--
-- Hisaab: booking_money.balance_paid mein ledger ki har payment jud jaati hai (generated columns
-- balance/payment_status khud update ho jaate hain). Purana jama (advance + ledger se pehle ka balance_paid)
-- ledger mein "pehle ka jama" ki tarah dikhta hai, uski koi row nahi banti.
-- Hatane ke bajay payment "void" hoti hai (row rehti hai), receipt number kabhi dobara use nahi hota.
-- =====================================================================

-- Garden ka agla receipt number (har garden ka apna 1, 2, 3...)
alter table public.gardens add column if not exists receipt_seq integer not null default 0;

create table if not exists public.booking_payments (
  id          uuid primary key default gen_random_uuid(),
  booking_id  uuid not null references public.bookings(id) on delete cascade,
  garden_id   uuid not null references public.gardens(id) on delete cascade,
  receipt_no  integer not null check (receipt_no > 0),
  paid_on     date not null,
  amount      numeric(12,2) not null check (amount > 0),
  mode        text not null default 'cash' check (mode in ('cash','upi','bank','other')),
  note        text check (note is null or char_length(note) <= 200),
  voided_at   timestamptz,
  voided_by   uuid references auth.users(id) on delete set null,
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (garden_id, receipt_no)
);
create index if not exists booking_payments_booking_idx on public.booking_payments (booking_id, created_at);

alter table public.booking_payments enable row level security;

-- Sirf owner padh sakta hai. Insert/update/delete ki koi policy nahi, isliye direct likhna band hai.
drop policy if exists booking_payments_owner_select on public.booking_payments;
create policy booking_payments_owner_select on public.booking_payments for select to authenticated
  using (public.is_owner(garden_id));
revoke all on public.booking_payments from anon, authenticated;
grant select on public.booking_payments to authenticated;

-- Nayi payment likho (OWNER ONLY). Overpay aur cancelled booking par rokta hai.
create or replace function public.add_payment(
  p_booking uuid, p_amount numeric, p_mode text, p_paid_on date, p_note text default null
) returns table (payment_id uuid, receipt_no integer)
language plpgsql security definer set search_path = public as $$
declare
  v_garden uuid; v_status text; v_balance numeric; v_no integer; v_id uuid;
begin
  select b.garden_id, b.status into v_garden, v_status from public.bookings b where b.id = p_booking;
  if v_garden is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if public.my_role(v_garden) is distinct from 'owner' then
    raise exception 'OWNER_ONLY' using errcode = '42501';
  end if;
  if v_status = 'cancelled' then raise exception 'BOOKING_CANCELLED' using errcode = 'P0001'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'AMOUNT_INVALID' using errcode = 'P0001'; end if;
  if p_paid_on is null then raise exception 'DATE_INVALID' using errcode = 'P0001'; end if;
  if p_mode is null or p_mode not in ('cash','upi','bank','other') then
    raise exception 'MODE_INVALID' using errcode = 'P0001';
  end if;

  -- Booking ke paise ki row lock: do payment ek saath aayein to bhi overpay nahi ho sakta
  select m.balance into v_balance from public.booking_money m where m.booking_id = p_booking for update;
  if v_balance is null then raise exception 'NO_MONEY_ROW' using errcode = 'P0001'; end if;
  if p_amount > v_balance then raise exception 'OVERPAY' using errcode = 'P0001'; end if;

  update public.gardens g set receipt_seq = g.receipt_seq + 1 where g.id = v_garden returning g.receipt_seq into v_no;

  insert into public.booking_payments (booking_id, garden_id, receipt_no, paid_on, amount, mode, note, created_by)
  values (p_booking, v_garden, v_no, p_paid_on, p_amount, p_mode, nullif(trim(p_note), ''), auth.uid())
  returning id into v_id;

  update public.booking_money set balance_paid = balance_paid + p_amount where booking_id = p_booking;
  return query select v_id, v_no;
end $$;

-- Galat payment void karo (OWNER ONLY). Row rehti hai, paisa wapas baaki mein jud jaata hai.
create or replace function public.void_payment(p_payment uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_pay public.booking_payments%rowtype; v_paid numeric;
begin
  select * into v_pay from public.booking_payments where id = p_payment;
  if v_pay.id is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if public.my_role(v_pay.garden_id) is distinct from 'owner' then
    raise exception 'OWNER_ONLY' using errcode = '42501';
  end if;
  if v_pay.voided_at is not null then raise exception 'ALREADY_VOIDED' using errcode = 'P0001'; end if;

  select m.balance_paid into v_paid from public.booking_money m where m.booking_id = v_pay.booking_id for update;
  -- Agar booking form se jama kam kar diya gaya ho to hisaab milta nahi: chupke se na badlo, rok do
  if v_paid is null or v_paid < v_pay.amount then raise exception 'LEDGER_MISMATCH' using errcode = 'P0001'; end if;

  update public.booking_payments set voided_at = now(), voided_by = auth.uid() where id = p_payment;
  update public.booking_money set balance_paid = balance_paid - v_pay.amount where booking_id = v_pay.booking_id;
end $$;

revoke all on function public.add_payment(uuid, numeric, text, date, text) from public, anon;
revoke all on function public.void_payment(uuid) from public, anon;
grant execute on function public.add_payment(uuid, numeric, text, date, text) to authenticated;
grant execute on function public.void_payment(uuid) to authenticated;
