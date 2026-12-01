-- Standalone Proteins, Sides and Drinks (their own menu tabs), available every delivery day.

alter table public.meals drop constraint if exists meals_category_check;
alter table public.meals add constraint meals_category_check
  check (category in ('combo', 'soup', 'rice', 'other', 'protein', 'side', 'drink'));

-- Kitchen counts these in pieces/bottles rather than litres or plates.
alter table public.meal_sizes drop constraint if exists meal_sizes_yield_unit_check;
alter table public.meal_sizes add constraint meal_sizes_yield_unit_check
  check (yield_unit in ('L', 'plates', 'pieces', 'bottles'));

insert into public.meals (id, name, short, description, category, tone, default_portions, sort) values
  -- Proteins
  ('chicken', 'Chicken', 'Grilled or fried chicken quarter', 'A well-seasoned chicken quarter, grilled or fried. Add it to any meal or order on its own.', 'protein', array['#C8742A', '#7E3F12'], 60, 100),
  ('beef', 'Beef', 'Peppered beef, 3 pieces', 'Three pieces of tender beef in pepper sauce.', 'protein', array['#8A3B1C', '#4E1F0E'], 60, 101),
  ('assorted', 'Assorted Meat', 'Shaki, cow skin and beef', 'A mix of shaki (tripe), ponmo (cow skin) and beef, cooked soft and peppered.', 'protein', array['#A0522D', '#5C3317'], 60, 102),
  ('goat-meat', 'Goat Meat', 'Peppered goat meat, 3 pieces', 'Three pieces of goat meat, slow-cooked and peppered.', 'protein', array['#7A3A1F', '#3F1D0E'], 40, 103),
  ('fish', 'Fried Fish', 'Croaker, fried and peppered', 'A thick cut of croaker fish, fried crisp and finished in pepper sauce.', 'protein', array['#C99A4A', '#7A5320'], 40, 104),
  ('egg', 'Boiled Egg', '1 boiled egg', 'One boiled egg.', 'protein', array['#F2E6C9', '#E3B74A'], 100, 105),
  -- Sides
  ('dodo', 'Dodo', 'Fried ripe plantain', 'Sweet ripe plantain, sliced and fried golden.', 'side', array['#E8A33D', '#B5651D'], 80, 110),
  ('moi-moi', 'Moi Moi', 'Steamed bean pudding', 'Steamed bean pudding with pepper, onions and palm oil. Soft and filling.', 'side', array['#D9772B', '#A34A16'], 60, 111),
  ('coleslaw', 'Coleslaw', 'Creamy cabbage and carrot slaw', 'Fresh cabbage and carrot in a light creamy dressing.', 'side', array['#EDEBD7', '#B9C46A'], 60, 112),
  ('swallow', 'Extra Swallow', 'Eba, semo, amala, wheat or pounded yam', 'One extra wrap of swallow to go with your soup.', 'side', array['#F2E6C9', '#D8C08A'], 100, 113),
  ('white-rice', 'White Rice', 'Plain boiled rice', 'A plate of fluffy boiled white rice. Pairs with stew or pepper soup.', 'side', array['#F5F1E6', '#D9D0B8'], 60, 114),
  -- Drinks
  ('zobo', 'Zobo', 'Hibiscus drink with ginger, 50cl', 'Chilled homemade zobo (hibiscus) with ginger and pineapple. 50cl.', 'drink', array['#8E1B3A', '#4A0B1E'], 100, 120),
  ('chapman', 'Chapman', 'Fruity Nigerian mocktail, 50cl', 'Our Chapman: a fruity, fizzy mocktail with citrus and cucumber. 50cl.', 'drink', array['#C2361B', '#F2A33A'], 80, 121),
  ('soft-drink', 'Soft Drink', 'Coke, Fanta or Sprite, 50cl', 'A cold 50cl bottle of Coke, Fanta or Sprite.', 'drink', array['#B3121B', '#3A0A0C'], 150, 122),
  ('water', 'Bottled Water', '75cl table water', 'A 75cl bottle of table water.', 'drink', array['#BFE3F2', '#5EA8CF'], 150, 123)
on conflict (id) do nothing;

insert into public.meal_sizes (meal_id, id, label, detail, price, includes_swallow, yield_unit, yield_amount, sort) values
  ('chicken', 'grilled', 'Grilled', '1 quarter', 1800, false, 'pieces', 1, 0),
  ('chicken', 'fried', 'Fried', '1 quarter', 1800, false, 'pieces', 1, 1),
  ('beef', 'portion', '3 pieces', null, 1200, false, 'pieces', 3, 0),
  ('assorted', 'portion', 'Portion', 'Shaki, ponmo, beef', 1800, false, 'pieces', 3, 0),
  ('goat-meat', 'portion', '3 pieces', null, 2000, false, 'pieces', 3, 0),
  ('fish', 'portion', '1 cut', null, 1500, false, 'pieces', 1, 0),
  ('egg', 'one', '1 egg', null, 300, false, 'pieces', 1, 0),
  ('dodo', 'portion', 'Portion', 'About 8 slices', 800, false, 'plates', 1, 0),
  ('moi-moi', 'wrap', '1 wrap', null, 900, false, 'pieces', 1, 0),
  ('coleslaw', 'cup', '1 cup', null, 500, false, 'pieces', 1, 0),
  ('swallow', 'eba', 'Eba', '1 wrap', 400, false, 'pieces', 1, 0),
  ('swallow', 'semo', 'Semo', '1 wrap', 400, false, 'pieces', 1, 1),
  ('swallow', 'amala', 'Amala', '1 wrap', 400, false, 'pieces', 1, 2),
  ('swallow', 'wheat', 'Wheat', '1 wrap', 500, false, 'pieces', 1, 3),
  ('swallow', 'pounded-yam', 'Pounded yam', '1 wrap', 700, false, 'pieces', 1, 4),
  ('white-rice', 'plate', 'Plate', null, 1000, false, 'plates', 1, 0),
  ('zobo', '50cl', '50cl', null, 700, false, 'bottles', 1, 0),
  ('chapman', '50cl', '50cl', null, 1200, false, 'bottles', 1, 0),
  ('soft-drink', 'coke', 'Coke', '50cl', 500, false, 'bottles', 1, 0),
  ('soft-drink', 'fanta', 'Fanta', '50cl', 500, false, 'bottles', 1, 1),
  ('soft-drink', 'sprite', 'Sprite', '50cl', 500, false, 'bottles', 1, 2),
  ('water', '75cl', '75cl', null, 300, false, 'bottles', 1, 0)
on conflict do nothing;

-- On the menu every delivery weekday (Mon–Fri).
insert into public.weekly_schedule (weekday, meal_id)
select d, m from unnest(array[1, 2, 3, 4, 5]) d
cross join unnest(array['chicken', 'beef', 'assorted', 'goat-meat', 'fish', 'egg', 'dodo', 'moi-moi', 'coleslaw', 'swallow',
                        'white-rice', 'zobo', 'chapman', 'soft-drink', 'water']) m
on conflict do nothing;
