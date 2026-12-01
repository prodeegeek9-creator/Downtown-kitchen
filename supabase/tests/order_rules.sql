-- Downtown Cafeteria: business-rule regression tests.
--
-- Run the whole file as ONE statement (Supabase SQL editor, or the MCP execute_sql tool).
-- It creates throwaway users and orders, checks every rule, then raises an exception on
-- purpose so the transaction rolls back: NOTHING is left behind. The exception message is
-- the report, one line per test: "PASS …" or "FAIL …". Any FAIL means a rule regressed.

do $tests$
declare
  r text[] := '{}';
  cust uuid := '00000000-0000-4000-8000-00000000c001';
  other uuid := '00000000-0000-4000-8000-00000000c002';
  staff uuid := '00000000-0000-4000-8000-00000000c003';
  addr uuid;
  d1 date; d2 date; today date := (now() at time zone 'Africa/Lagos')::date;
  meal text := 'water'; meal_size text := '75cl'; price int;
  oid text; oid2 text; n int; v int; ref uuid := gen_random_uuid(); did bigint; due timestamptz;
  wd smallint[];
begin
  -- ── Setup (as postgres) ──
  insert into auth.users (id, instance_id, aud, role, phone, created_at, updated_at) values
    (cust,  '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '2348000000101', now(), now()),
    (other, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '2348000000102', now(), now()),
    (staff, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '2348000000103', now(), now());
  update public.profiles set role = 'staff' where id = staff;
  insert into public.addresses (user_id, label, line, area) values (cust, 'Home', '1 Test Street, Lekki', 'Lekki') returning id into addr;

  -- Two orderable delivery days that serve the test item.
  select delivery_weekdays into wd from public.app_settings;
  select min(g::date) into d1 from generate_series(today, today + 14, '1 day') g
    where meal in (select public.day_menu(g::date)) and now() < public.cutoff_for(g::date)
      and extract(dow from g)::smallint = any (wd);
  select min(g::date) into d2 from generate_series(d1 + 1, today + 14, '1 day') g
    where meal in (select public.day_menu(g::date)) and now() < public.cutoff_for(g::date)
      and extract(dow from g)::smallint = any (wd);
  select ms.price into price from public.meal_sizes ms where ms.meal_id = meal and ms.id = meal_size;
  -- Fix stock for the test item so oversell is testable: 5 portions on d1.
  insert into public.menu_days (day, meal_id, available, portions) values (d1, meal, true, 5 + public.portions_sold(d1, meal))
    on conflict (day, meal_id) do update set portions = excluded.portions;

  -- ── As the customer ──
  perform set_config('request.jwt.claims', json_build_object('sub', cust, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  -- 1. Price tampering is ignored; server prices the line.
  oid := public.place_order(jsonb_build_array(jsonb_build_object('mealId', meal, 'day', d1, 'qty', 1, 'sel', jsonb_build_object('sizeId', meal_size, 'price', 1))), '{}', addr, 'transfer');
  select l.unit_price into v from public.order_lines l join public.deliveries d on d.id = l.delivery_id where d.order_id = oid;
  r := r || (case when v = price then 'PASS' else 'FAIL' end || ' price tampering ignored (unit ' || v || ', expected ' || price || ')');

  -- 2. Transfer orders get a deadline ≤ 2h and ≤ first cutoff.
  select payment_due_at into due from public.orders where id = oid;
  r := r || (case when due is not null and due <= now() + interval '2 hours 1 minute' and due <= public.cutoff_for(d1) then 'PASS' else 'FAIL' end || ' transfer payment deadline set (' || coalesce(due::text, 'null') || ')');

  -- 3. Oversell blocked (4 left after test 1; ask for 5).
  begin
    perform public.place_order(jsonb_build_array(jsonb_build_object('mealId', meal, 'day', d1, 'qty', 5, 'sel', jsonb_build_object('sizeId', meal_size))), '{}', addr, 'transfer');
    r := r || 'FAIL oversell allowed'::text;
  exception when others then r := r || ('PASS oversell blocked: ' || sqlerrm); end;

  -- 4. Idempotency: same client ref → same order, created once.
  oid2 := public.place_order(jsonb_build_array(jsonb_build_object('mealId', meal, 'day', d1, 'qty', 1, 'sel', jsonb_build_object('sizeId', meal_size))), '{}', addr, 'transfer', false, ref);
  select count(*) into n from public.orders where user_id = cust and client_ref = ref;
  r := r || (case when public.place_order(jsonb_build_array(jsonb_build_object('mealId', meal, 'day', d1, 'qty', 1, 'sel', jsonb_build_object('sizeId', meal_size))), '{}', addr, 'transfer', false, ref) = oid2 and n = 1
                  then 'PASS' else 'FAIL' end || ' retried checkout returns the same order');

  -- 5. Closed day blocked.
  begin
    perform public.place_order(jsonb_build_array(jsonb_build_object('mealId', meal, 'day', today, 'qty', 1, 'sel', jsonb_build_object('sizeId', meal_size))), '{}', addr, 'transfer');
    r := r || 'FAIL order for a closed day allowed'::text;
  exception when others then r := r || ('PASS closed day blocked: ' || sqlerrm); end;

  -- 6. Wallet: not enough balance and no split → refused.
  begin
    perform public.place_order(jsonb_build_array(jsonb_build_object('mealId', meal, 'day', d1, 'qty', 1, 'sel', jsonb_build_object('sizeId', meal_size))), '{}', addr, 'wallet', false);
    r := r || 'FAIL empty wallet paid for an order'::text;
  exception when others then r := r || ('PASS empty wallet refused: ' || sqlerrm); end;

  -- 7. Cancelling one day of an UNPAID two-day order reduces the amount due, refunds nothing.
  if d2 is not null then
    oid := public.place_order(jsonb_build_array(
      jsonb_build_object('mealId', meal, 'day', d1, 'qty', 1, 'sel', jsonb_build_object('sizeId', meal_size)),
      jsonb_build_object('mealId', meal, 'day', d2, 'qty', 1, 'sel', jsonb_build_object('sizeId', meal_size))), '{}', addr, 'transfer');
    select id into did from public.deliveries where order_id = oid and day = d2;
    select from_transfer into n from public.orders where id = oid;
    v := public.cancel_delivery(did);
    select from_transfer - n into n from public.orders where id = oid;
    r := r || (case when v = 0 and n = -(price + (select delivery_fee from public.app_settings)) then 'PASS' else 'FAIL' end
               || ' unpaid cancel reduces amount due by ' || -n || ', refund ' || v);
  else
    r := r || 'SKIP unpaid cancel (no second orderable day)'::text;
  end if;

  -- 8. Customer cannot run internal / staff functions.
  begin perform public.expire_unpaid_orders(); r := r || 'FAIL customer ran expire_unpaid_orders'::text;
  exception when others then r := r || ('PASS customer blocked from expire_unpaid_orders: ' || sqlerrm); end;
  begin perform public.dispatch_window(d1, 'lunch'); r := r || 'FAIL customer dispatched'::text;
  exception when others then r := r || ('PASS customer blocked from dispatch: ' || sqlerrm); end;
  begin insert into public.wallet_transactions (user_id, amount, kind) values (cust, 100000, 'fund'); r := r || 'FAIL customer inserted wallet money'::text;
  exception when others then r := r || ('PASS customer cannot insert wallet money: ' || sqlerrm); end;
  begin update public.profiles set role = 'admin' where id = cust; r := r || 'FAIL customer made self admin'::text;
  exception when others then r := r || ('PASS customer cannot change own role: ' || sqlerrm); end;

  -- 9. Another customer sees none of these orders (RLS).
  perform set_config('request.jwt.claims', json_build_object('sub', other, 'role', 'authenticated')::text, true);
  select count(*) into n from public.orders where user_id = cust;
  r := r || (case when n = 0 then 'PASS' else 'FAIL' end || ' other customer sees ' || n || ' of my orders');

  -- 10. Public menu hides exact sales counts.
  select coalesce(sum(portions_sold), 0) into n from public.menu_window(d1, d1);
  r := r || (case when n = 0 then 'PASS' else 'FAIL' end || ' non-staff see sold count ' || n);

  -- ── As staff ──
  perform set_config('request.jwt.claims', json_build_object('sub', staff, 'role', 'authenticated')::text, true);
  select d.id into did from public.deliveries d join public.orders o on o.id = d.order_id
    where o.user_id = cust and o.payment_status = 'awaiting_transfer' and d.cancelled_at is null limit 1;

  -- 11. Staff cannot progress an unpaid delivery; dispatch skips it.
  begin perform public.set_delivery_stage(did, 2::smallint); r := r || 'FAIL unpaid delivery moved to Preparing'::text;
  exception when others then r := r || ('PASS unpaid delivery cannot progress: ' || sqlerrm); end;
  n := public.dispatch_window(d1, 'lunch');
  select count(*) into v from public.deliveries d join public.orders o on o.id = d.order_id where o.user_id = cust and d.stage = 3;
  r := r || (case when v = 0 then 'PASS' else 'FAIL' end || ' dispatch skipped unpaid deliveries (' || v || ' dispatched)');

  -- 12. Expiry releases stock; confirming an expired order is refused.
  execute 'reset role';
  select public.portions_left(d1, meal) into v;
  update public.orders set payment_due_at = now() - interval '1 minute' where user_id = cust and payment_status = 'awaiting_transfer';
  select public.portions_left(d1, meal) - v into n;
  r := r || (case when n > 0 then 'PASS' else 'FAIL' end || ' expired unpaid orders release ' || n || ' portions immediately');
  n := public.expire_unpaid_orders();
  r := r || (case when n > 0 then 'PASS' else 'FAIL' end || ' expiry job cancelled ' || n || ' unpaid deliveries');
  perform set_config('request.jwt.claims', json_build_object('sub', staff, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.confirm_transfer(oid); r := r || 'FAIL confirmed an expired order'::text;
  exception when others then r := r || ('PASS expired order cannot be confirmed: ' || sqlerrm); end;

  -- Report and roll everything back.
  raise exception using message = E'TEST REPORT (rolled back)\n' || array_to_string(r, E'\n');
end
$tests$;
