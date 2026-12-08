-- Catálogo de productos (plaguicidas) que alimenta los productos aplicados de cada visita.
create table if not exists productos (
  id bigint generated always as identity primary key,
  nombre text not null unique,
  ingrediente_activo text,
  dosis_sugerida text,
  metodo text check (metodo in ('Aspersión', 'Nebulización', 'Cebo', 'Gel')),
  registro_sanitario text,
  activo boolean not null default true,
  created_at timestamptz default now()
);

alter table productos enable row level security;

drop policy if exists "autenticados ven productos" on productos;
create policy "autenticados ven productos" on productos
  for select
  using (auth.uid() is not null);

drop policy if exists "admin gestiona productos" on productos;
create policy "admin gestiona productos" on productos
  for all
  using (es_admin())
  with check (es_admin());
