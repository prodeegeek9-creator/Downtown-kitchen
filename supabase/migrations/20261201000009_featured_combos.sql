-- Featured combos + a "combo" category for the home carousel and category tabs.

alter table public.meals add column if not exists featured boolean not null default false;

alter table public.meals drop constraint if exists meals_category_check;
alter table public.meals add constraint meals_category_check
  check (category in ('combo', 'soup', 'rice', 'other'));

insert into public.meals (id, name, short, description, category, tone, image, featured, sort) values
  ('jollof-chicken-combo', 'Jollof & Chicken Combo', 'Jollof, dodo and a chicken quarter',
   'Our smoky party jollof with sweet fried plantain and a well-seasoned grilled chicken quarter. Lunch sorted.',
   'combo', array['#E2551C', '#A3300B'], '/meals/jollof', true, -3),
  ('fried-rice-chicken-combo', 'Fried Rice & Chicken Combo', 'Fried rice, dodo and a chicken quarter',
   'Nigerian fried rice with mixed veg and liver, sweet fried plantain and a grilled chicken quarter.',
   'combo', array['#D9A520', '#7C8F2A'], '/meals/fried-rice', true, -2),
  ('rice-duo-combo', 'Rice Duo Combo', 'Half jollof, half fried rice, dodo, chicken',
   'Can''t decide? Half jollof, half fried rice, with fried plantain and a grilled chicken quarter.',
   'combo', array['#E2551C', '#D9A520'], '/meals/rice-duo', true, -1)
on conflict (id) do nothing;

insert into public.meal_sizes (meal_id, id, label, detail, price, includes_swallow, yield_unit, yield_amount, sort) values
  ('jollof-chicken-combo', 'single', 'Single', '1 plate, 1 chicken quarter', 4800, false, 'plates', 1, 0),
  ('jollof-chicken-combo', 'for-two', 'For two', '2 plates, 2 chicken quarters', 9200, false, 'plates', 2, 1),
  ('fried-rice-chicken-combo', 'single', 'Single', '1 plate, 1 chicken quarter', 5000, false, 'plates', 1, 0),
  ('fried-rice-chicken-combo', 'for-two', 'For two', '2 plates, 2 chicken quarters', 9600, false, 'plates', 2, 1),
  ('rice-duo-combo', 'single', 'Single', '1 plate, 1 chicken quarter', 5500, false, 'plates', 1, 0),
  ('rice-duo-combo', 'for-two', 'For two', '2 plates, 2 chicken quarters', 10500, false, 'plates', 2, 1)
on conflict do nothing;

-- Extra protein on top of the included chicken.
insert into public.meal_proteins (meal_id, addon_id) values
  ('jollof-chicken-combo', 'chicken'), ('jollof-chicken-combo', 'beef'), ('jollof-chicken-combo', 'fish'), ('jollof-chicken-combo', 'goat'),
  ('fried-rice-chicken-combo', 'chicken'), ('fried-rice-chicken-combo', 'beef'), ('fried-rice-chicken-combo', 'fish'),
  ('rice-duo-combo', 'chicken'), ('rice-duo-combo', 'beef'), ('rice-duo-combo', 'fish')
on conflict do nothing;

-- Combos are cooked on the days their rice is: jollof Mon/Tue/Thu/Fri, fried rice Tue/Fri.
insert into public.weekly_schedule (weekday, meal_id) values
  (1, 'jollof-chicken-combo'), (2, 'jollof-chicken-combo'), (4, 'jollof-chicken-combo'), (5, 'jollof-chicken-combo'),
  (2, 'fried-rice-chicken-combo'), (5, 'fried-rice-chicken-combo'),
  (2, 'rice-duo-combo'), (5, 'rice-duo-combo')
on conflict do nothing;
