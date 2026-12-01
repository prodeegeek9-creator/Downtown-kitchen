-- Payment integrity fixes from the production review.
--  1. Bank-transfer orders get a payment deadline; unpaid orders stop holding stock after it
--     and are cancelled automatically (pg_cron, every 5 minutes).
--  2. Cancelling a delivery of an UNPAID order reduces the amount due (paid orders: wallet refund, as before).
--  3. Staff can only progress / dispatch PAID deliveries.
--  4. place_order is idempotent (client reference) and takes stock locks in a stable order.
--  5. Exact sales counts are staff-only; function EXECUTE is deny-by-default.
--  6. Order-ahead window matches the app (~10 delivery days).

-- ───────── Schema ─────────
alter table public.orders add column if not exists payment_due_at timestamptz;
alter table public.orders add column if not exists client_ref uuid;
create unique index if not exists orders_user_client_ref_key on public.orders (user_id, client_ref) where client_ref is not null;
create index if not exists orders_awaiting_due_idx on public.orders (payment_due_at) where payment_status = 'awaiting_transfer';

update public.app_settings set order_ahead_days = 14;

-- ───────── Stock: unpaid orders past their deadline don't hold portions ─────────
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
  join public.orders o on o.id = d.order_id
  where d.day = p_day and l.meal_id = p_meal and d.cancelled_at is null
    and (o.payment_status = 'paid' or o.payment_due_at is null or o.payment_due_at > now());
$$;

-- Public availability; exact sold counts only for staff.
create or replace function public.menu_window(p_from date, p_to date)
returns table (day date, meal_id text, portions_left integer, portions_sold integer)
language sql
stable
security definer
set search_path = ''
as $$
  select d::date, x.meal_id,
         public.portions_left(d::date, x.meal_id),
         case when public.is_staff() then public.portions_sold(d::date, x.meal_id) else 0 end
  from generate_series(p_from, least(p_to, p_from + 62), interval '1 day') d
  cross join lateral public.day_menu(d::date) as x(meal_id);
$$;

-- ───────── Orders ─────────
drop function if exists public.place_order(jsonb, jsonb, uuid, public.payment_method, boolean);

-- p_client_ref: a UUID the app generates per checkout attempt; retries return the same order.
create or replace function public.place_order(
  p_items jsonb,
  p_windows jsonb,
  p_address_id uuid,
  p_method public.payment_method,
  p_split_with_card boolean default false,
  p_client_ref uuid default null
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
  v_due timestamptz;
  v_order_id text;
  v_delivery_id bigint;
  v_pending integer;
  v_left integer;
  d date;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;

  -- Idempotency: a retried checkout returns the order it already created.
  if p_client_ref is not null then
    select id into v_order_id from public.orders where user_id = v_uid and client_ref = p_client_ref;
    if found then return v_order_id; end if;
  end if;

  select * into s from public.app_settings;

  select * into v_addr from public.addresses where id = p_address_id and user_id = v_uid;
  if not found then raise exception 'ADDRESS_NOT_FOUND'; end if;

  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'EMPTY_CART';
  end if;
  if jsonb_array_length(p_items) > 40 then raise exception 'TOO_MANY_ITEMS'; end if;

  -- Stable order (day, meal) so concurrent checkouts take stock locks in the same sequence.
  for v_item in
    select value from jsonb_array_elements(p_items) order by value ->> 'day', value ->> 'mealId'
  loop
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
    -- Pay within 2 hours, and before the earliest day's cutoff, or the order is released.
    select least(now() + interval '2 hours', min(public.cutoff_for(x))) into v_due from unnest(v_days) x;
  end if;

  insert into public.orders (
    user_id, address, subtotal, fees, total, payment_method,
    from_wallet, from_card, from_transfer, payment_status, payment_due_at, client_ref
  ) values (
    v_uid,
    jsonb_build_object('id', v_addr.id, 'label', v_addr.label, 'line', v_addr.line, 'area', v_addr.area, 'kind', v_addr.kind),
    v_subtotal, v_fees, v_total, p_method,
    v_from_wallet, v_from_card, v_from_transfer, v_status, v_due, p_client_ref
  ) returning id into v_order_id;

  foreach d in array v_days loop
    insert into public.deliveries (order_id, day, "window", fee)
    values (v_order_id, d, coalesce(nullif(p_windows ->> d::text, ''), 'lunch')::public.delivery_window, s.delivery_fee)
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

-- Cancel one day's delivery.
--   Paid order   → that day's money goes back to the customer's wallet (as before).
--   Unpaid order → that day comes off the amount still due (nothing to refund).
create or replace function public.cancel_delivery(p_delivery_id bigint)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_d public.deliveries;
  v_o public.orders;
  v_value integer;
  v_amount integer := 0;
  v_meals integer;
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

  select coalesce(sum(qty * unit_price), 0) into v_meals from public.order_lines where delivery_id = v_d.id;
  v_value := v_d.fee + v_meals;

  update public.deliveries set cancelled_at = now() where id = v_d.id;

  if v_o.payment_status = 'paid' then
    v_amount := v_value;
    insert into public.wallet_transactions (user_id, amount, kind, order_id, note)
    values (v_o.user_id, v_amount, 'refund', v_o.id, 'Refund: ' || to_char(v_d.day, 'Dy DD Mon') || ' cancelled');
    update public.orders set refunded = refunded + v_amount where id = v_o.id;
  else
    update public.orders
    set subtotal = greatest(subtotal - v_meals, 0),
        fees = greatest(fees - v_d.fee, 0),
        total = greatest(total - v_value, 0),
        from_transfer = greatest(from_transfer - v_value, 0)
    where id = v_o.id;
  end if;
  return v_amount;
end;
$$;

-- Releases unpaid transfer orders whose deadline passed (scheduled below; safe to run any time).
create or replace function public.expire_unpaid_orders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare v_count integer;
begin
  update public.deliveries d
  set cancelled_at = now()
  from public.orders o
  where o.id = d.order_id
    and o.payment_status = 'awaiting_transfer'
    and o.payment_due_at is not null and o.payment_due_at <= now()
    and d.cancelled_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ───────── Staff actions: paid deliveries only ─────────
create or replace function public.set_delivery_stage(p_delivery_id bigint, p_stage smallint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_staff() then raise exception 'FORBIDDEN'; end if;
  if p_stage < 0 or p_stage > 4 then raise exception 'BAD_STAGE'; end if;
  if exists (
    select 1 from public.deliveries d join public.orders o on o.id = d.order_id
    where d.id = p_delivery_id and o.payment_status <> 'paid'
  ) then raise exception 'NOT_PAID'; end if;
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
  if exists (
    select 1 from public.deliveries d join public.orders o on o.id = d.order_id
    where d.id = p_delivery_id and o.payment_status <> 'paid'
  ) then raise exception 'NOT_PAID'; end if;
  update public.deliveries set delayed = p_delayed
  where id = p_delivery_id and cancelled_at is null;
  if not found then raise exception 'NOT_FOUND'; end if;
end;
$$;

create or replace function public.dispatch_window(p_day date, p_window public.delivery_window)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare v_count integer;
begin
  if not public.is_staff() then raise exception 'FORBIDDEN'; end if;
  update public.deliveries d set stage = 3, delayed = false
  from public.orders o
  where o.id = d.order_id and o.payment_status = 'paid'
    and d.day = p_day and d."window" = p_window and d.cancelled_at is null and coalesce(d.stage, 0) < 3;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Confirming a transfer clears the deadline. Refused if every delivery was already released.
create or replace function public.confirm_transfer(p_order_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_staff() then raise exception 'FORBIDDEN'; end if;
  if not exists (select 1 from public.deliveries where order_id = p_order_id and cancelled_at is null) then
    raise exception 'ORDER_EXPIRED';
  end if;
  update public.orders set payment_status = 'paid', payment_due_at = null
  where id = p_order_id and payment_status = 'awaiting_transfer';
  if not found then raise exception 'NOT_FOUND'; end if;
end;
$$;

-- ───────── Function permissions: deny by default, then allowlist ─────────
revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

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
  public.place_order(jsonb, jsonb, uuid, public.payment_method, boolean, uuid),
  public.cancel_delivery(bigint),
  public.set_delivery_stage(bigint, smallint),
  public.set_delivery_delayed(bigint, boolean),
  public.dispatch_window(date, public.delivery_window),
  public.confirm_transfer(text),
  public.set_meal_on_day(date, text, boolean),
  public.set_portions_left(date, text, integer)
to authenticated;

-- ───────── Scheduler: release expired unpaid orders every 5 minutes ─────────
create extension if not exists pg_cron;
select cron.unschedule('expire-unpaid-orders') where exists (select 1 from cron.job where jobname = 'expire-unpaid-orders');
select cron.schedule('expire-unpaid-orders', '*/5 * * * *', 'select public.expire_unpaid_orders()');
