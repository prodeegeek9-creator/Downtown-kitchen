-- Explicit, least-privilege table grants for the Data API.
-- (This project does not auto-grant new tables to anon/authenticated.)
-- RLS policies from the schema migration still decide which ROWS each user sees.

-- Catalog + settings: readable by everyone (menu is public).
grant select on public.app_settings, public.meals, public.meal_sizes, public.addons,
  public.meal_proteins, public.weekly_schedule, public.menu_days
  to anon, authenticated;

-- Signed-in users: read their own data (RLS filters rows).
grant select on public.profiles, public.addresses, public.orders, public.deliveries,
  public.order_lines, public.wallet_transactions, public.prep
  to authenticated;

-- Customers manage their own addresses (RLS: own rows only).
grant insert, update, delete on public.addresses to authenticated;

-- Profiles: only the display name is client-editable.
grant update (full_name) on public.profiles to authenticated;

-- Staff edit the catalog and kitchen prep (RLS: is_staff()).
grant insert, update, delete on public.meals, public.meal_sizes, public.addons,
  public.meal_proteins, public.weekly_schedule, public.menu_days
  to authenticated;
grant insert, update on public.prep to authenticated;
grant update on public.app_settings to authenticated; -- RLS: admins only

-- Orders, deliveries, lines and wallet are written only by security-definer
-- functions (place_order, cancel_delivery, …), never directly by clients.

-- Server-side code (edge functions with the service role key) gets full access.
grant all on all tables in schema public to service_role;
grant usage on all sequences in schema public to service_role;
