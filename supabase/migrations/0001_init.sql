-- Recetario CL: esquema para sincronizar entre dispositivos (opcional).
-- La app funciona local-first (IndexedDB); estas tablas replican ese modelo por usuario.

create table public.recipes (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  name text not null,
  description text,
  image text,
  servings int not null default 4,
  prep_min int not null default 0,
  cook_min int not null default 0,
  difficulty text not null check (difficulty in ('facil','media','dificil')),
  tags text[] not null default '{}',           -- "proteina:pollo", "estacion:invierno", "propia:<id>"
  ingredients jsonb not null default '[]',     -- [{key,name,qty,unit,note,group}]
  steps jsonb not null default '[]',           -- [{text,timerMin}]
  source text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.recipes using gin (tags);

create table public.user_recipe (
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  recipe_id uuid not null,
  favorite boolean not null default false,
  rating smallint check (rating between 0 and 5),
  notes text,
  cooked jsonb not null default '[]',           -- [{date, servings}]
  primary key (user_id, recipe_id)
);

create table public.custom_tags (
  id text primary key,
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  label text not null
);

create table public.pantry (
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  key text not null,
  label text not null,
  primary key (user_id, key)
);

create table public.preferred_products (
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  ingredient_key text not null,
  store text not null,
  product jsonb not null,                      -- Product normalizado
  saved_at timestamptz not null default now(),
  primary key (user_id, ingredient_key, store)
);

create table public.shopping_lists (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  name text not null,
  recipes jsonb not null default '[]',         -- [{recipeId, servings}]
  extras jsonb not null default '[]',
  checked jsonb not null default '{}',
  store_mode text not null default 'cheapest',
  created_at timestamptz not null default now()
);

-- Caché compartida de precios (la escribe solo la Edge Function con service role).
create table public.price_cache (
  store text not null,
  term text not null,
  products jsonb not null,
  fetched_at timestamptz not null default now(),
  error text,
  primary key (store, term)
);

alter table public.recipes enable row level security;
alter table public.user_recipe enable row level security;
alter table public.custom_tags enable row level security;
alter table public.pantry enable row level security;
alter table public.preferred_products enable row level security;
alter table public.shopping_lists enable row level security;
alter table public.price_cache enable row level security;

do $$ declare t text; begin
  foreach t in array array['recipes','user_recipe','custom_tags','pantry','preferred_products','shopping_lists'] loop
    execute format('create policy "own rows" on public.%I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;
create policy "read prices" on public.price_cache for select using (true);
