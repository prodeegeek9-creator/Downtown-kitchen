-- Follow-ups from testing and the Supabase advisor.

-- Covering indexes for foreign keys (advisor: unindexed_foreign_keys).
create index if not exists meal_proteins_addon_idx on public.meal_proteins (addon_id);
create index if not exists menu_days_meal_idx on public.menu_days (meal_id);
create index if not exists prep_meal_idx on public.prep (meal_id);
create index if not exists weekly_schedule_meal_idx on public.weekly_schedule (meal_id);

-- place_order: store a clean selection (unknown keys such as a client-sent "price" are dropped).
create or replace function public.place_order(
  p_items jsonb,
  p_windows jsonb,
  p_address_id uuid,
  p_method public.payment_method,
  p_split_with_card boolean default false
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  s public.app_settings;
  v_addr public.addresses;
  v_item jsonb;
  v_day date;
  v_meal public.meals;
  v_size public.meal_sizes;
  v_addon public.addons;
  v_qty integer;
  v_sel jsonb;
  v_protein text;
  v_unit integer;
  v_detail text;
  v_lines jsonb := '[]'::jsonb;
  v_days date[] := '{}';
  v_subtotal integer := 0;
  v_fees integer;
  v_total integer;
  v_balance integer;
  v_from_wallet integer := 0;
  v_from_card integer := 0;
  v_from_transfer integer := 0;
  v_status public.payment_status := 'paid';
  v_order_id text;
  v_delivery_id bigint;
  v_pending integer;
  v_left integer;
  d date;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into s from public.app_settings;

  select * into v_addr from public.addresses where id = p_address_id and user_id = v_uid;
  if not found then raise exception 'ADDRESS_NOT_FOUND'; end if;

  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'EMPTY_CART';
  end if;
  if jsonb_array_length(p_items) > 40 then raise exception 'TOO_MANY_ITEMS'; end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_day := (v_item ->> 'day')::date;
    v_qty := (v_item ->> 'qty')::integer;
    -- Keep only known selection fields; anything else the client sends is dropped.
    v_sel := jsonb_strip_nulls(jsonb_build_object(
      'sizeId', v_item -> 'sel' -> 'sizeId',
      'proteinIds', coalesce(v_item -> 'sel' -> 'proteinIds', '[]'::jsonb),
      'swallowId', v_item -> 'sel' -> 'swallowId'
    ));
    if jsonb_typeof(v_sel -> 'proteinIds') is distinct from 'array' then raise exception 'BAD_PROTEIN'; end if;

    if v_qty is null or v_qty < 1 or v_qty > 20 then raise exception 'BAD_QTY'; end if;
    if not (extract(dow from v_day)::smallint = any (s.delivery_weekdays)) then
      raise exception 'NOT_A_DELIVERY_DAY:%', v_day;
    end if;
    if now() >= public.cutoff_for(v_day) then raise exception 'ORDERING_CLOSED:%', v_day; end if;
    if v_day > (now() at time zone 'Africa/Lagos')::date + s.order_ahead_days then
      raise exception 'TOO_FAR_AHEAD:%', v_day;
    end if;

    select * into v_meal from public.meals where id = v_item ->> 'mealId' and active;
    if not found or v_meal.id not in (select public.day_menu(v_day)) then
      raise exception 'NOT_ON_MENU:%:%', v_item ->> 'mealId', v_day;
    end if;

    select * into v_size from public.meal_sizes where meal_id = v_meal.id and id = v_sel ->> 'sizeId';
    if not found then raise exception 'BAD_SIZE:%', v_meal.id; end if;
    v_unit := v_size.price;
    v_detail := v_size.label;

    -- Swallow: only for sizes that include one.
    if v_size.includes_swallow then
      select * into v_addon from public.addons
      where id = coalesce(v_sel ->> 'swallowId', 'eba') and kind = 'swallow';
      if not found then raise exception 'BAD_SWALLOW'; end if;
      v_unit := v_unit + v_addon.price;
      v_detail := v_detail || ' · ' || v_addon.label;
      v_sel := jsonb_set(v_sel, '{swallowId}', to_jsonb(v_addon.id));
    else
      v_sel := v_sel - 'swallowId';
    end if;

    -- Proteins: de-duplicated, each must be allowed for this meal.
    v_sel := jsonb_set(v_sel, '{proteinIds}', (
      select coalesce(jsonb_agg(distinct x), '[]'::jsonb)
      from jsonb_array_elements_text(coalesce(v_sel -> 'proteinIds', '[]'::jsonb)) x
    ));
    for v_protein in select jsonb_array_elements_text(v_sel -> 'proteinIds') loop
      select a.* into v_addon
      from public.addons a
      join public.meal_proteins mp on mp.addon_id = a.id and mp.meal_id = v_meal.id
      where a.id = v_protein and a.kind = 'protein';
      if not found then raise exception 'BAD_PROTEIN:%', v_protein; end if;
      v_unit := v_unit + v_addon.price;
      v_detail := v_detail || ' · ' || v_addon.label;
    end loop;

    -- Stock: serialise per (day, meal) so two checkouts can't oversell.
    perform pg_advisory_xact_lock(hashtext('stock:' || v_day || ':' || v_meal.id));
    select coalesce(sum((x ->> 'qty')::integer), 0) into v_pending
    from jsonb_array_elements(v_lines) x
    where x ->> 'day' = v_day::text and x ->> 'mealId' = v_meal.id;
    v_left := public.portions_left(v_day, v_meal.id) - v_pending;
    if v_left < v_qty then
      raise exception 'SOLD_OUT:%:%:%', v_meal.id, v_day, greatest(v_left, 0);
    end if;

    v_lines := v_lines || jsonb_build_object(
      'day', v_day, 'mealId', v_meal.id, 'name', v_meal.name, 'detail', v_detail,
      'sel', v_sel, 'qty', v_qty, 'unit', v_unit
    );
    v_subtotal := v_subtotal + v_unit * v_qty;
    if not (v_day = any (v_days)) then v_days := v_days || v_day; end if;
  end loop;

  v_fees := coalesce(array_length(v_days, 1), 0) * s.delivery_fee;
  v_total := v_subtotal + v_fees;

  -- Payment. Serialise per user so the wallet can't be double-spent.
  perform pg_advisory_xact_lock(hashtext('wallet:' || v_uid));
  select coalesce(sum(amount), 0) into v_balance from public.wallet_transactions where user_id = v_uid;

  if p_method = 'wallet' then
    v_from_wallet := greatest(least(v_balance, v_total), 0);
    if v_from_wallet < v_total then
      if not coalesce(p_split_with_card, false) then raise exception 'INSUFFICIENT_WALLET:%', v_balance; end if;
      if not s.simulate_card_payments then raise exception 'CARD_NOT_AVAILABLE'; end if;
      v_from_card := v_total - v_from_wallet;
    end if;
  elsif p_method = 'card' then
    if not s.simulate_card_payments then raise exception 'CARD_NOT_AVAILABLE'; end if;
    v_from_card := v_total;
  else
    v_from_transfer := v_total;
    v_status := 'awaiting_transfer';
  end if;

  insert into public.orders (
    user_id, address, subtotal, fees, total, payment_method,
    from_wallet, from_card, from_transfer, payment_status
  ) values (
    v_uid,
    jsonb_build_object('id', v_addr.id, 'label', v_addr.label, 'line', v_addr.line, 'area', v_addr.area, 'kind', v_addr.kind),
    v_subtotal, v_fees, v_total, p_method,
    v_from_wallet, v_from_card, v_from_transfer, v_status
  ) returning id into v_order_id;

  foreach d in array v_days loop
    insert into public.deliveries (order_id, day, "window", fee)
    values (
      v_order_id, d,
      coalesce(nullif(p_windows ->> d::text, ''), 'lunch')::public.delivery_window,
      s.delivery_fee
    )
    returning id into v_delivery_id;

    insert into public.order_lines (delivery_id, meal_id, name, detail, selection, qty, unit_price)
    select v_delivery_id, x ->> 'mealId', x ->> 'name', x ->> 'detail', x -> 'sel',
           (x ->> 'qty')::integer, (x ->> 'unit')::integer
    from jsonb_array_elements(v_lines) x
    where x ->> 'day' = d::text;
  end loop;

  if v_from_wallet > 0 then
    insert into public.wallet_transactions (user_id, amount, kind, order_id, note)
    values (v_uid, -v_from_wallet, 'order', v_order_id, 'Order payment');
  end if;

  return v_order_id;
end;
$$;

-- Note on advisor warnings 0028/0029 (security definer functions callable via API):
-- intentional. Each RPC checks auth.uid()/is_staff()/ownership itself, and
-- is_staff()/is_admin() must stay executable because RLS policies call them.
