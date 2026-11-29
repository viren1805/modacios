create table if not exists public.products (
  id text primary key,
  name text not null check (length(trim(name)) > 0),
  material text not null check (length(trim(material)) > 0),
  price numeric not null check (price > 0),
  color text not null check (color ~ '^#[0-9a-fA-F]{6}$'),
  image_url text not null default '',
  description text not null default '',
  about text not null default ''
);

alter table public.products enable row level security;
revoke all on public.products from anon, authenticated;
grant all on public.products to service_role;

insert into public.products (
  id, name, material, price, color, image_url, description, about
) values
  (
    'jupiter-toga',
    'THE JUPITER TOGA',
    'Ivory linen',
    148,
    '#c6b487',
    '',
    'A generous ivory linen toga, cut to drape cleanly across the shoulder and move with ease through the day.',
    'Inspired by Jupiter, this piece pairs the clarity of natural linen with the bold, ceremonial silhouette of classical Rome. The fabric softens beautifully with wear.'
  ),
  (
    'juno-stola',
    'THE JUNO STOLA',
    'Madder red',
    212,
    '#a94e43',
    '',
    'A richly colored stola in warm madder red, designed with a fluid line and a quietly dramatic finish.',
    'Named for Juno, the stola is a study in grace and presence. Its saturated red recalls historic botanical dyes and brings depth to a timeless shape.'
  ),
  (
    'minerva-palla',
    'THE MINERVA PALLA',
    'Owl-grey wool',
    186,
    '#73878d',
    '',
    'A soft owl-grey wool palla made for generous layering, with a substantial hand and an easy, enveloping drape.',
    'Minerva''s palla celebrates considered craft. The cool grey wool is selected for warmth and texture, creating a versatile layer that feels as composed as it looks.'
  ),
  (
    '67e0bf7e-23e0-4ff5-ae1e-a2f78c503f23',
    'wjfhj',
    'fhj',
    313,
    '#c6b487',
    '',
    'uHFEU',
    'UHF'
  )
on conflict (id) do nothing;
