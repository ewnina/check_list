-- Catálogo de plagas (alimenta la solicitud y los productos aplicados).
create table if not exists plagas (
  id bigint generated always as identity primary key,
  nombre text not null unique,
  descripcion text,
  activa boolean not null default true,
  created_at timestamptz default now()
);

alter table plagas enable row level security;

drop policy if exists "autenticados ven plagas" on plagas;
create policy "autenticados ven plagas" on plagas
  for select
  using (auth.uid() is not null);

drop policy if exists "admin gestiona plagas" on plagas;
create policy "admin gestiona plagas" on plagas
  for all
  using (es_admin())
  with check (es_admin());

insert into plagas (nombre, descripcion) values
  ('Cucarachas', 'Cucarachas alemanas y americanas'),
  ('Roedores', 'Ratas y ratones'),
  ('Mosquitos', 'Mosquitos y zancudos'),
  ('Moscas', 'Moscas domésticas y de drenaje'),
  ('Hormigas', null),
  ('Termitas', 'Comején'),
  ('Pulgas', null),
  ('Chinches de cama', null),
  ('Garrapatas', null),
  ('Arañas', null),
  ('Alacranes', null),
  ('Avispas', null)
on conflict (nombre) do nothing;
