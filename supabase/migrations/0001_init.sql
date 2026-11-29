-- Recetario CL: sincronización entre dispositivos.
-- La app es local-first (IndexedDB). Cada registro local (receta, nota, despensa, lista...)
-- se guarda aquí como un documento JSON por usuario. Conflictos: gana el cambio más reciente.
-- Cómo aplicarlo: Supabase → SQL Editor → pegar este archivo → Run.

create table if not exists public.sync_docs (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  coll text not null check (coll in ('recipes','userRecipes','customTags','pantry','preferred','lists')),
  id text not null,
  data jsonb,                                   -- null si fue eliminado
  deleted boolean not null default false,
  updated_at bigint not null,                   -- momento del cambio en el dispositivo (ms)
  server_updated_at timestamptz not null default clock_timestamp(),  -- cursor para bajar cambios
  primary key (user_id, coll, id)
);
create index if not exists sync_docs_cursor on public.sync_docs (user_id, server_updated_at);

-- Proyectos nuevos de Supabase no dan permisos por defecto: solo usuarios con sesión (cada uno ve lo suyo por RLS).
revoke all on public.sync_docs from anon;
grant select, insert, update, delete on public.sync_docs to authenticated;

alter table public.sync_docs enable row level security;
drop policy if exists "solo mis documentos" on public.sync_docs;
create policy "solo mis documentos" on public.sync_docs
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Sube cambios: solo reemplaza si el cambio entrante es igual o más nuevo (last-write-wins).
create or replace function public.sync_push(rows jsonb)
returns void
language sql
security invoker
set search_path = public
as $$
  insert into public.sync_docs as d (user_id, coll, id, data, deleted, updated_at, server_updated_at)
  select auth.uid(), r->>'coll', r->>'id', r->'data', coalesce((r->>'deleted')::boolean, false),
         (r->>'updated_at')::bigint, clock_timestamp()
  from jsonb_array_elements(rows) r
  on conflict (user_id, coll, id) do update
    set data = excluded.data,
        deleted = excluded.deleted,
        updated_at = excluded.updated_at,
        server_updated_at = clock_timestamp()
    where d.updated_at <= excluded.updated_at;
$$;

revoke all on function public.sync_push(jsonb) from public, anon;
grant execute on function public.sync_push(jsonb) to authenticated;
