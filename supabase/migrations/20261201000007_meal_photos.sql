-- Real meal photography (files in public/meals/<slug>-480.webp and -1200.webp).
-- meals.image holds the base path; the app picks the right size.
update public.meals m set image = v.image
from (values
  ('egusi', '/meals/egusi'),
  ('efo-riro', '/meals/efo-riro'),
  ('ogbono', '/meals/ogbono'),
  ('oha', '/meals/oha'),
  ('afang', '/meals/afang'),
  ('jollof', '/meals/jollof'),
  ('fried-rice', '/meals/fried-rice'),
  ('beans-plantain', '/meals/beans')
) as v(id, image)
where m.id = v.id;
