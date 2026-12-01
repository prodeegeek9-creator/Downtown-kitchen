-- Downtown Kitchen: business rules as database functions.
-- Clients call these via supabase.rpc(); every rule (cutoff, menu, stock,
-- price, wallet) is checked here so the browser can't bypass it.

-- ───────── Calendar & menu ─────────

-- Ordering for a delivery day closes at cutoff_hour (Lagos time) the evening before.
create or replace function public.cutoff_for(p_day date)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select ((p_day - 1)::timestamp + make_interval(hours => s.cutoff_hour)) at time zone 'Africa/Lagos'
  from public.app_settings s;
$$;

-- Meal ids on the menu for a date: weekly rotation, minus removals, plus additions.
create or replace function public.day_menu(p_day date)
returns setof text
language sql
stable
set search_path = ''
as $$
  select w.meal_id
  from public.weekly_schedule w
  join public.meals m on m.id = w.meal_id and m.active
  where w.weekday = extract(dow from p_day)::smallint
    and not exists (
      select 1 from public.menu_days md
      where md.day = p_day and md.meal_id = w.meal_id and not md.available
    )
  union
  select md.meal_id
  from public.menu_days md
  join public.meals m on m.id = md.meal_id and m.active
  where md.day = p_day and md.available;
$$;

-- Portions already sold (non-cancelled deliveries). Security definer: counts
-- everyone's orders without exposing them.
create or replace function public.portions_sold(p_day date, p_meal text)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(l.qty), 0)::integer
  from public.order_lines l
  join public.deliveries d on d.id = l.delivery_id
  where d.day = p_day and l.meal_id = p_meal and d.cancelled_at is null;
$$;

create or replace function public.portions_left(p_day date, p_meal text)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(
    coalesce(
      (select md.portions from public.menu_days md where md.day = p_day and md.meal_id = p_meal),
      (select m.default_portions from public.meals m where m.id = p_meal),
      0
    ) - public.portions_sold(p_day, p_meal),
    0
  );
$$;

-- Menu + live availability for a date range (max 62 days). Public.
create or replace function public.menu_window(p_from date, p_to date)
returns table (day date, meal_id text, portions_left integer, portions_sold integer)
language sql
stable
security definer
set search_path = ''
as $$
  select d::date, x.meal_id,
         public.portions_left(d::date, x.meal_id),
         public.portions_sold(d::date, x.meal_id)
  from generate_series(p_from, least(p_to, p_from + 62), interval '1 day') d
  cross join lateral public.day_menu(d::date) as x(meal_id);
$$;

-- ───────── Wallet ─────────

create or replace function public.wallet_balance()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(amount), 0)::integer
  from public.wallet_transactions
  where user_id = (select auth.uid());
$$;

-- SIMULATED top-up until Paystack is integrated (blocked when simulate_card_payments = false).
create or replace function public.fund_wallet(p_amount integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not (select simulate_card_payments from public.app_settings) then
    raise exception 'CARD_NOT_AVAILABLE';
  end if;
  if p_amount is null or p_amount < 500 or p_amount > 1000000 then
    raise exception 'BAD_AMOUNT';
  end if;
  insert into public.wallet_transactions (user_id, amount, kind, note)
  values (v_uid, p_amount, 'fund', 'Wallet top-up (simulated card)');
  return public.wallet_balance();
end;
$$;

-- ───────── Orders ─────────

-- p_items: [{ mealId, day: 'YYYY-MM-DD', qty, sel: { sizeId, proteinIds: [], swallowId } }]
-- p_windows: { 'YYYY-MM-DD': 'lunch' | 'dinner' }
-- Returns the new order id. Errors are raised as 'CODE:detail' for the UI to map.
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
    v_sel := coalesce(v_item -> 'sel', '{}'::jsonb);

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

-- Cancel one day's delivery. Customers: own orders, before cutoff. Staff: any, until dispatched.
-- Paid money for that day goes back to the customer's wallet. Returns the refund.
create or replace function public.cancel_delivery(p_delivery_id bigint)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_d public.deliveries;
  v_o public.orders;
  v_amount integer := 0;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into v_d from public.deliveries where id = p_delivery_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  select * into v_o from public.orders where id = v_d.order_id for update;

  if not public.is_staff() then
    if v_o.user_id is distinct from auth.uid() then raise exception 'NOT_FOUND'; end if;
    if now() >= public.cutoff_for(v_d.day) then raise exception 'CHANGES_CLOSED'; end if;
  end if;
  if v_d.cancelled_at is not null then raise exception 'ALREADY_CANCELLED'; end if;
  if coalesce(v_d.stage, 0) >= 3 then raise exception 'ALREADY_DISPATCHED'; end if;

  update public.deliveries set cancelled_at = now() where id = v_d.id;

  if v_o.payment_status = 'paid' then
    select v_d.fee + coalesce(sum(qty * unit_price), 0) into v_amount
    from public.order_lines where delivery_id = v_d.id;
    insert into public.wallet_transactions (user_id, amount, kind, order_id, note)
    values (v_o.user_id, v_amount, 'refund', v_o.id, 'Refund: ' || to_char(v_d.day, 'Dy DD Mon') || ' cancelled');
    update public.orders set refunded = refunded + v_amount where id = v_o.id;
  end if;
  return v_amount;
end;
$$;

-- ───────── Staff actions ─────────

create or replace function public.set_delivery_stage(p_delivery_id bigint, p_stage smallint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_staff() then raise exception 'FORBIDDEN'; end if;
  if p_stage < 0 or p_stage > 4 then raise exception 'BAD_STAGE'; end if;
  update public.deliveries set stage = p_stage, delayed = false
  where id = p_delivery_id and cancelled_at is null;
  if not found then raise exception 'NOT_FOUND'; end if;
end;
$$;

create or replace function public.set_delivery_delayed(p_delivery_id bigint, p_delayed boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_staff() then raise exception 'FORBIDDEN'; end if;
  update public.deliveries set delayed = p_delayed
  where id = p_delivery_id and cancelled_at is null;
  if not found then raise exception 'NOT_FOUND'; end if;
end;
$$;

-- Bulk dispatch: every live delivery for a day + window that isn't out yet.
create or replace function public.dispatch_window(p_day date, p_window public.delivery_window)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare v_count integer;
begin
  if not public.is_staff() then raise exception 'FORBIDDEN'; end if;
  update public.deliveries set stage = 3, delayed = false
  where day = p_day and "window" = p_window and cancelled_at is null and coalesce(stage, 0) < 3;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function public.confirm_transfer(p_order_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_staff() then raise exception 'FORBIDDEN'; end if;
  update public.orders set payment_status = 'paid'
  where id = p_order_id and payment_status = 'awaiting_transfer';
  if not found then raise exception 'NOT_FOUND'; end if;
end;
$$;

-- Put a meal on / take it off a date's menu. Locked (past-cutoff) days can't change.
create or replace function public.set_meal_on_day(p_day date, p_meal text, p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_staff() then raise exception 'FORBIDDEN'; end if;
  if now() >= public.cutoff_for(p_day) then raise exception 'DAY_LOCKED'; end if;
  insert into public.menu_days (day, meal_id, available)
  values (p_day, p_meal, p_on)
  on conflict (day, meal_id) do update set available = excluded.available;
end;
$$;

-- Set how many portions are still for sale (null = back to the meal default).
create or replace function public.set_portions_left(p_day date, p_meal text, p_left integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_staff() then raise exception 'FORBIDDEN'; end if;
  if now() >= public.cutoff_for(p_day) then raise exception 'DAY_LOCKED'; end if;
  if p_meal not in (select public.day_menu(p_day)) then raise exception 'NOT_ON_MENU'; end if;
  if p_left is not null and p_left < 0 then raise exception 'BAD_AMOUNT'; end if;
  insert into public.menu_days (day, meal_id, available, portions)
  values (p_day, p_meal, true, case when p_left is null then null else public.portions_sold(p_day, p_meal) + p_left end)
  on conflict (day, meal_id) do update set portions = excluded.portions;
end;
$$;

-- ───────── Permissions ─────────
-- Supabase grants EXECUTE to anon/authenticated by default; tighten it.
revoke execute on all functions in schema public from public, anon;

grant execute on function
  public.cutoff_for(date),
  public.day_menu(date),
  public.menu_window(date, date),
  public.is_staff(),
  public.is_admin()
to anon, authenticated;

grant execute on function
  public.wallet_balance(),
  public.fund_wallet(integer),
  public.place_order(jsonb, jsonb, uuid, public.payment_method, boolean),
  public.cancel_delivery(bigint),
  public.set_delivery_stage(bigint, smallint),
  public.set_delivery_delayed(bigint, boolean),
  public.dispatch_window(date, public.delivery_window),
  public.confirm_transfer(text),
  public.set_meal_on_day(date, text, boolean),
  public.set_portions_left(date, text, integer)
to authenticated;

-- Internal helpers: not callable over the API.
revoke execute on function public.portions_sold(date, text), public.portions_left(date, text), public.handle_new_user()
  from authenticated;
