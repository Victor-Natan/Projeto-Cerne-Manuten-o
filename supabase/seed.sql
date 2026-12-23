insert into public.units (name) values
  ('Unidade 1'),
  ('Unidade 2'),
  ('Unidade 3'),
  ('Unidade 4'),
  ('Unidade 5'),
  ('Unidade 6');

insert into public.locations (unit_id, name)
select
  u.id,
  u.name || ' - Local de teste ' || n
from public.units u
cross join generate_series(1, 3) as n;
