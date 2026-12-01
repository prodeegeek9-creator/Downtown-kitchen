-- Downtown Kitchen: core schema, row-level security and realtime.
-- Money, stock and cutoff rules are enforced in SQL functions (next migration);
-- clients can only read through RLS and write through those functions.

-- ───────── Types ─────────
create type public.app_role as enum ('customer', 'staff', 'admin');
create type public.payment_method as enum ('wallet', 'card', 'transfer');
create type public.payment_status as enum ('paid', 'awaiting_transfer');
create type public.delivery_window as enum ('lunch', 'dinner');
create type public.prep_status as enum ('todo', 'cooking', 'ready');
create type public.addon_kind as enum ('protein', 'swallow');
create type public.wallet_tx_kind as enum ('fund', 'order', 'refund', 'adjustment');

-- ───────── Settings (single row) ─────────
-- Keep in sync with src/lib/config.ts (the UI uses the same values for display).
create table public.app_settings (
  id boolean primary key default true check (id),
  cutoff_hour smallint not null default 20 check (cutoff_hour between 0 and 23),
  delivery_fee integer not null default 1500 check (delivery_fee >= 0),
  delivery_weekdays smallint[] not null default '{1,2,3,4,5}',
  order_ahead_days smallint not null default 21,
  -- Card payments and wallet top-ups are simulated until Paystack is wired up.
  -- MUST be false in production.
  simulate_card_payments boolean not null default true
);
insert into public.app_settings default values;

-- ───────── People ─────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 80),
  phone text,
  role public.app_role not null default 'customer',
  created_at timestamptz not null default now()
);

create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 30),
  line text not null check (char_length(line) between 3 and 200),
  area text not null default '' check (char_length(area) <= 60),
  kind text not null default 'home' check (kind in ('home', 'office')),
  created_at timestamptz not null default now()
);
create index addresses_user_idx on public.addresses (user_id);

-- ───────── Catalog ─────────
create table public.meals (
  id text primary key,
  name text not null,
  short text not null default '',
  description text not null default '',
  category text not null check (category in ('soup', 'rice', 'other')),
  tone text[] not null default '{#E8A33D,#B5651D}',
  image text,
  default_portions integer not null default 30 check (default_portions >= 0),
  sort smallint not null default 0,
  active boolean not null default true
);

create table public.meal_sizes (
  meal_id text not null references public.meals (id) on delete cascade,
  id text not null,
  label text not null,
  detail text,
  price integer not null check (price > 0),
  includes_swallow boolean not null default false,
  yield_unit text not null check (yield_unit in ('L', 'plates')),
  yield_amount numeric(6, 2) not null check (yield_amount > 0),
  sort smallint not null default 0,
  primary key (meal_id, id)
);

create table public.addons (
  id text primary key,
  kind public.addon_kind not null,
  label text not null,
  price integer not null default 0 check (price >= 0),
  sort smallint not null default 0
);

create table public.meal_proteins (
  meal_id text not null references public.meals (id) on delete cascade,
  addon_id text not null references public.addons (id) on delete cascade,
  primary key (meal_id, addon_id)
);

create table public.weekly_schedule (
  weekday smallint not null check (weekday between 0 and 6),
  meal_id text not null references public.meals (id) on delete cascade,
  primary key (weekday, meal_id)
);

-- Per-date changes on top of the weekly rotation.
create table public.menu_days (
  day date not null,
  meal_id text not null references public.meals (id) on delete cascade,
  available boolean not null default true, -- false removes a rotation meal for that day
  portions integer check (portions >= 0),  -- total for sale that day; null = meal default
  primary key (day, meal_id)
);

-- ───────── Orders ─────────
create sequence public.order_seq start 10428;

create table public.orders (
  id text primary key default ('DK-' || nextval('public.order_seq')),
  user_id uuid not null references public.profiles (id),
  address jsonb not null,
  subtotal integer not null check (subtotal >= 0),
  fees integer not null check (fees >= 0),
  total integer not null check (total >= 0),
  payment_method public.payment_method not null,
  from_wallet integer not null default 0,
  from_card integer not null default 0,
  from_transfer integer not null default 0,
  payment_status public.payment_status not null,
  refunded integer not null default 0,
  created_at timestamptz not null default now()
);
create index orders_user_idx on public.orders (user_id, created_at desc);

create table public.deliveries (
  id bigint generated always as identity primary key,
  order_id text not null references public.orders (id) on delete cascade,
  day date not null,
  "window" public.delivery_window not null,
  fee integer not null check (fee >= 0),
  stage smallint check (stage between 0 and 4), -- set by staff; null = estimate from clock
  delayed boolean not null default false,
  cancelled_at timestamptz,
  unique (order_id, day)
);
create index deliveries_day_idx on public.deliveries (day);

create table public.order_lines (
  id bigint generated always as identity primary key,
  delivery_id bigint not null references public.deliveries (id) on delete cascade,
  meal_id text not null references public.meals (id),
  name text not null,
  detail text not null,
  selection jsonb not null,
  qty integer not null check (qty between 1 and 50),
  unit_price integer not null check (unit_price >= 0)
);
create index order_lines_delivery_idx on public.order_lines (delivery_id);
create index order_lines_meal_idx on public.order_lines (meal_id);

-- ───────── Wallet ledger (balance = sum of amounts) ─────────
create table public.wallet_transactions (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  amount integer not null check (amount <> 0),
  kind public.wallet_tx_kind not null,
  order_id text references public.orders (id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);
create index wallet_tx_user_idx on public.wallet_transactions (user_id, created_at desc);
create index wallet_tx_order_idx on public.wallet_transactions (order_id);

-- ───────── Kitchen ─────────
create table public.prep (
  day date not null,
  meal_id text not null references public.meals (id) on delete cascade,
  status public.prep_status not null default 'todo',
  updated_at timestamptz not null default now(),
  primary key (day, meal_id)
);

-- ───────── Helpers ─────────
create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role in ('staff', 'admin')
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

-- New auth user → profile row.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, phone)
  values (new.id, new.phone)
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────── Row-level security ─────────
alter table public.app_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.addresses enable row level security;
alter table public.meals enable row level security;
alter table public.meal_sizes enable row level security;
alter table public.addons enable row level security;
alter table public.meal_proteins enable row level security;
alter table public.weekly_schedule enable row level security;
alter table public.menu_days enable row level security;
alter table public.orders enable row level security;
alter table public.deliveries enable row level security;
alter table public.order_lines enable row level security;
alter table public.wallet_transactions enable row level security;
alter table public.prep enable row level security;

-- Settings: everyone reads, admins change.
create policy "settings readable" on public.app_settings for select to anon, authenticated using (true);
create policy "admins update settings" on public.app_settings for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Profiles: own row, staff see all. Only full_name is client-updatable (column grant below).
create policy "read own profile or staff" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_staff()));
create policy "update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
revoke update on public.profiles from anon, authenticated;
grant update (full_name) on public.profiles to authenticated;

-- Addresses: owner manages; staff read.
create policy "read own addresses or staff" on public.addresses for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_staff()));
create policy "insert own addresses" on public.addresses for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "update own addresses" on public.addresses for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "delete own addresses" on public.addresses for delete to authenticated
  using (user_id = (select auth.uid()));

-- Catalog: public read, staff write.
do $$
declare t text;
begin
  foreach t in array array['meals', 'meal_sizes', 'addons', 'meal_proteins', 'weekly_schedule', 'menu_days'] loop
    execute format('create policy "public read %1$s" on public.%1$I for select to anon, authenticated using (true)', t);
    execute format('create policy "staff insert %1$s" on public.%1$I for insert to authenticated with check ((select public.is_staff()))', t);
    execute format('create policy "staff update %1$s" on public.%1$I for update to authenticated using ((select public.is_staff())) with check ((select public.is_staff()))', t);
    execute format('create policy "staff delete %1$s" on public.%1$I for delete to authenticated using ((select public.is_staff()))', t);
  end loop;
end $$;

-- Orders & children: owner or staff read. All writes go through security-definer functions.
create policy "read own orders or staff" on public.orders for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_staff()));
create policy "read own deliveries or staff" on public.deliveries for select to authenticated
  using (
    (select public.is_staff())
    or exists (select 1 from public.orders o where o.id = order_id and o.user_id = (select auth.uid()))
  );
create policy "read own lines or staff" on public.order_lines for select to authenticated
  using (
    (select public.is_staff())
    or exists (
      select 1 from public.deliveries d join public.orders o on o.id = d.order_id
      where d.id = delivery_id and o.user_id = (select auth.uid())
    )
  );
create policy "read own wallet or staff" on public.wallet_transactions for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_staff()));

-- Kitchen prep: staff only.
create policy "staff read prep" on public.prep for select to authenticated using ((select public.is_staff()));
create policy "staff insert prep" on public.prep for insert to authenticated with check ((select public.is_staff()));
create policy "staff update prep" on public.prep for update to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));

-- Belt and braces: clients never write money/order tables directly.
revoke insert, update, delete on public.orders, public.deliveries, public.order_lines, public.wallet_transactions
  from anon, authenticated;

-- ───────── Realtime (RLS applies to change events) ─────────
alter publication supabase_realtime add table
  public.orders, public.deliveries, public.menu_days, public.prep, public.wallet_transactions, public.meal_sizes;
