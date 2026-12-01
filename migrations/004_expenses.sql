-- =====================================================================
-- migrations/004_expenses.sql — kharcha (expenses) module.
-- schema.sql + 002 + 003 ke BAAD chalana hai (purane projects ke liye).
-- Fresh project par schema.sql mein ye sab pehle se hai; ye file na chalayein.
--
-- Rule: kharcha PAISA hai, isliye OWNER ONLY (jaise booking_money).
-- Staff ko expenses ki koi row nahi dikhti aur na likh sakta.
-- =====================================================================

-- Garden ka kharcha: decoration, catering, staff salary, maintenance wagera.
create table if not exists public.expenses (
  id           uuid primary key default gen_random_uuid(),
  garden_id    uuid not null references public.gardens(id) on delete cascade,
  expense_date date not null,
  category     text not null default 'other'
               check (category in ('decoration','catering','staff','light_tent','dj_sound','safai','maintenance','other')),
  description  text not null check (char_length(trim(description)) >= 2),
  amount       numeric(12,2) not null check (amount > 0),
  created_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index if not exists expenses_garden_date_idx on public.expenses (garden_id, expense_date);

-- Mahine/season ka kharcha, category ke hisaab se (OWNER ONLY).
create or replace function public.expense_summary(p_garden uuid, p_from date, p_to date)
returns table (category text, entry_count bigint, total numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if public.my_role(p_garden) is distinct from 'owner' then
    raise exception 'OWNER_ONLY' using errcode = '42501';
  end if;
  return query
    select e.category, count(*)::bigint, coalesce(sum(e.amount), 0)
    from public.expenses e
    where e.garden_id = p_garden and e.expense_date between p_from and p_to
    group by e.category
    order by coalesce(sum(e.amount), 0) desc;
end $$;

alter table public.expenses enable row level security;

-- expenses: OWNER ONLY (paisa hai). Staff ko kuch nahi dikhta, kuch nahi kar sakta.
drop policy if exists expenses_owner_all on public.expenses;
create policy expenses_owner_all on public.expenses for all to authenticated
  using (public.is_owner(garden_id)) with check (public.is_owner(garden_id));

grant select, insert, update, delete on public.expenses to authenticated;
grant execute on function public.expense_summary(uuid, date, date) to authenticated;
