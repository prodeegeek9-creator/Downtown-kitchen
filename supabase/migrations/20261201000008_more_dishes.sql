-- New dishes from the photo set: Banga, Okra, Ewedu, Gbegiri, Abula (combo),
-- Chicken Stew, Akara & Pap. Starting prices are editable in Admin → Menu.

insert into public.meals (id, name, short, description, category, tone, image) values
  ('banga', 'Banga Soup', 'Palm nut soup, beletete, catfish',
   'Delta-style palm fruit soup simmered with beletete and oburunbebe stick, rich and aromatic, with fresh catfish.',
   'soup', array['#C4581B', '#7A2E0E'], '/meals/banga'),
  ('okra', 'Okra Soup', 'Fresh okra, ugu leaves, assorted',
   'Chopped fresh okra cooked in a light palm-oil base with ugu leaves, crayfish and assorted meat. Light and drawy.',
   'soup', array['#6E8B2E', '#B5781D'], '/meals/okra'),
  ('ewedu', 'Ewedu', 'Jute leaf soup, smooth and light',
   'Silky jute-leaf soup blended smooth with locust beans. Best with amala, on its own or with gbegiri.',
   'soup', array['#3F6B1F', '#7DA33A'], '/meals/ewedu'),
  ('gbegiri', 'Gbegiri', 'Bean soup, palm oil, iru',
   'Velvety soup of peeled beans cooked down with palm oil, pepper and iru. Classic with amala and ewedu.',
   'soup', array['#E3A23B', '#B8741C'], '/meals/gbegiri'),
  ('abula', 'Abula (Ewedu + Gbegiri)', 'Ewedu and gbegiri together',
   'The Ibadan favourite: ewedu and gbegiri served together. Order a plate with amala, or a litre of each for home.',
   'soup', array['#7DA33A', '#E3A23B'], '/meals/abula'),
  ('stew', 'Chicken Stew', 'Rich tomato and pepper stew, chicken',
   'Slow-fried Nigerian red stew of tomatoes, tatashe and scotch bonnet with tender chicken. Goes with rice, yam or swallow.',
   'other', array['#C2361B', '#7E1F0E'], '/meals/stew'),
  ('akara-pap', 'Akara & Pap', 'Bean fritters with smooth pap',
   'Crispy, fluffy akara made fresh from blended beans and pepper, served with smooth hot pap (ogi).',
   'other', array['#D9762B', '#F2D27A'], '/meals/akara-pap')
on conflict (id) do nothing;

insert into public.meal_sizes (meal_id, id, label, detail, price, includes_swallow, yield_unit, yield_amount, sort) values
  ('banga', 'plate', 'Plate', 'With 1 swallow', 4000, true, 'L', 0.4, 0),
  ('banga', '1l', '1 Litre', 'Serves 3–4', 6000, false, 'L', 1, 1),
  ('banga', '2l', '2 Litres', 'Serves 6–8', 12000, false, 'L', 2, 2),
  ('banga', '5l', '5 Litres', 'Family / freezer', 28000, false, 'L', 5, 3),
  ('okra', 'plate', 'Plate', 'With 1 swallow', 3500, true, 'L', 0.4, 0),
  ('okra', '1l', '1 Litre', 'Serves 3–4', 4500, false, 'L', 1, 1),
  ('okra', '2l', '2 Litres', 'Serves 6–8', 9000, false, 'L', 2, 2),
  ('okra', '5l', '5 Litres', 'Family / freezer', 21000, false, 'L', 5, 3),
  ('ewedu', 'plate', 'Plate', 'With 1 swallow', 2500, true, 'L', 0.4, 0),
  ('ewedu', '1l', '1 Litre', 'Serves 3–4', 3000, false, 'L', 1, 1),
  ('ewedu', '2l', '2 Litres', 'Serves 6–8', 6000, false, 'L', 2, 2),
  ('ewedu', '5l', '5 Litres', 'Family / freezer', 14000, false, 'L', 5, 3),
  ('gbegiri', 'plate', 'Plate', 'With 1 swallow', 2500, true, 'L', 0.4, 0),
  ('gbegiri', '1l', '1 Litre', 'Serves 3–4', 3500, false, 'L', 1, 1),
  ('gbegiri', '2l', '2 Litres', 'Serves 6–8', 7000, false, 'L', 2, 2),
  ('gbegiri', '5l', '5 Litres', 'Family / freezer', 16500, false, 'L', 5, 3),
  ('abula', 'plate', 'Plate', 'Both soups + 1 swallow', 3500, true, 'L', 0.5, 0),
  ('abula', '1l-each', '1 Litre each', 'Ewedu + gbegiri, serves 4', 6000, false, 'L', 2, 1),
  ('stew', 'bowl', 'Bowl', '2 pieces of chicken', 4500, false, 'L', 0.5, 0),
  ('stew', '1l', '1 Litre', '4 pieces of chicken', 9000, false, 'L', 1, 1),
  ('stew', '2l', '2 Litres', '8 pieces of chicken', 17000, false, 'L', 2, 2),
  ('akara-pap', 'regular', 'Regular', '5 akara + pap', 2500, false, 'plates', 1, 0),
  ('akara-pap', 'large', 'Large', '8 akara + large pap', 3800, false, 'plates', 1.5, 1)
on conflict do nothing;

insert into public.meal_proteins (meal_id, addon_id) values
  ('banga', 'beef'), ('banga', 'fish'), ('banga', 'assorted'), ('banga', 'goat'),
  ('okra', 'beef'), ('okra', 'chicken'), ('okra', 'fish'), ('okra', 'assorted'),
  ('ewedu', 'beef'), ('ewedu', 'chicken'), ('ewedu', 'assorted'),
  ('gbegiri', 'beef'), ('gbegiri', 'chicken'), ('gbegiri', 'assorted'),
  ('abula', 'beef'), ('abula', 'chicken'), ('abula', 'assorted'), ('abula', 'goat'),
  ('stew', 'beef'), ('stew', 'fish'), ('stew', 'assorted')
on conflict do nothing;

-- Rotation: each weekday ends up with 6–7 choices.
insert into public.weekly_schedule (weekday, meal_id) values
  (1, 'okra'), (1, 'stew'),
  (2, 'banga'),
  (3, 'ewedu'), (3, 'gbegiri'), (3, 'abula'),
  (4, 'akara-pap'), (4, 'stew'),
  (5, 'akara-pap'), (5, 'banga')
on conflict do nothing;

-- Menu order: soups, then rice, then the rest.
update public.meals m set sort = v.sort
from (values
  ('egusi', 0), ('oha', 1), ('ogbono', 2), ('afang', 3), ('efo-riro', 4), ('banga', 5), ('okra', 6),
  ('ewedu', 7), ('gbegiri', 8), ('abula', 9),
  ('jollof', 10), ('fried-rice', 11), ('ofada', 12),
  ('beans-plantain', 13), ('stew', 14), ('akara-pap', 15), ('pepper-soup', 16)
) as v(id, sort)
where m.id = v.id;
