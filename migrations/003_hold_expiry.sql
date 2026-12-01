-- migrations/003_hold_expiry.sql
-- Hold ki aakhri date (hold_until). schema.sql ke BAAD ek baar chalana hai.
-- Purana data nahi chhedta: sirf ek naya column jodta hai (sab purani rows mein NULL)
-- aur save_booking function ko naye version se badalta hai (kaam wahi, bas hold_until bhi save hota hai).
--
-- Rule: hold_until sirf status='hold' par maan rakhta hai. Confirmed/cancelled par hamesha NULL.
-- Expired hold ka data DELETE nahi hota; owner use confirm ya cancel karta hai.

alter table public.bookings
  add column if not exists hold_until date null;

comment on column public.bookings.hold_until is
  'Hold ki aakhri date (sirf status=hold par). Is date ke baad hold "expired" dikhata hai; data delete nahi hota.';

-- save_booking ka naya version: hold_until bhi save karta hai.
create or replace function public.save_booking(
  p_garden  uuid,
  p_booking jsonb,
  p_money   jsonb default null,
  p_lines   jsonb default '[]'::jsonb,
  p_id      uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_role text;
  v_id   uuid;
begin
  v_role := public.my_role(p_garden);
  if v_role is null then raise exception 'NOT_A_MEMBER' using errcode = '42501'; end if;

  if p_id is null then
    insert into public.bookings (garden_id, customer_name, phone, event_type, event_date, slot,
                                 guests, status, notes, hold_until, created_by)
    values (p_garden,
            trim(p_booking->>'customer_name'),
            p_booking->>'phone',
            p_booking->>'event_type',
            (p_booking->>'event_date')::date,
            p_booking->>'slot',
            coalesce((p_booking->>'guests')::int, 0),
            coalesce(p_booking->>'status', 'confirmed'),
            nullif(p_booking->>'notes', ''),
            -- hold_until sirf hold par; confirmed booking par hamesha NULL
            case when coalesce(p_booking->>'status', 'confirmed') = 'hold'
                 then nullif(p_booking->>'hold_until', '')::date else null end,
            auth.uid())
    returning id into v_id;
  else
    if v_role <> 'owner' then raise exception 'OWNER_ONLY' using errcode = '42501'; end if;
    update public.bookings set
      customer_name = trim(p_booking->>'customer_name'),
      phone         = p_booking->>'phone',
      event_type    = p_booking->>'event_type',
      event_date    = (p_booking->>'event_date')::date,
      slot          = p_booking->>'slot',
      guests        = coalesce((p_booking->>'guests')::int, 0),
      status        = coalesce(p_booking->>'status', status),
      notes         = nullif(p_booking->>'notes', ''),
      -- status confirm hote hi hold_until saaf; hold par nayi date save
      hold_until    = case when coalesce(p_booking->>'status', status) = 'hold'
                           then nullif(p_booking->>'hold_until', '')::date else null end,
      updated_at    = now()
    where id = p_id and garden_id = p_garden
    returning id into v_id;
    if v_id is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  end if;

  -- Paise aur rate lines sirf owner ke liye
  if v_role = 'owner' and p_money is not null then
    delete from public.booking_lines where booking_id = v_id;
    insert into public.booking_lines (booking_id, garden_id, rate_item_id, item_name, unit_type, quantity, unit_rate)
    select v_id, p_garden,
           nullif(l->>'rate_item_id', '')::uuid,
           l->>'item_name',
           coalesce(l->>'unit_type', 'event'),
           (l->>'quantity')::numeric,
           (l->>'unit_rate')::numeric
    from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) as l;

    -- subtotal = lines ka jod; baaki check constraints database khud dekhta hai
    update public.booking_money set
      discount     = coalesce((p_money->>'discount')::numeric, 0),
      advance      = coalesce((p_money->>'advance')::numeric, 0),
      balance_paid = coalesce((p_money->>'balance_paid')::numeric, 0),
      subtotal     = (select coalesce(sum(line_total), 0) from public.booking_lines where booking_id = v_id)
    where booking_id = v_id;
  end if;

  return v_id;
end $$;
