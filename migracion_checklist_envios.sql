-- PDF guardado e historial de envíos del check list. Ejecutar después de migracion_checklist_fotos.sql.

-- 1) Bucket privado para los PDF (solo empleados; los enlaces se firman con vencimiento).
insert into storage.buckets (id, name, public)
values ('inspecciones-pdf', 'inspecciones-pdf', false)
on conflict (id) do nothing;

drop policy if exists "empleados leen pdf checklist" on storage.objects;
create policy "empleados leen pdf checklist" on storage.objects
  for select using (bucket_id = 'inspecciones-pdf' and es_empleado());

drop policy if exists "empleados suben pdf checklist" on storage.objects;
create policy "empleados suben pdf checklist" on storage.objects
  for insert with check (bucket_id = 'inspecciones-pdf' and es_empleado());

drop policy if exists "empleados actualizan pdf checklist" on storage.objects;
create policy "empleados actualizan pdf checklist" on storage.objects
  for update using (bucket_id = 'inspecciones-pdf' and es_empleado());

-- 2) Ruta del PDF guardado (una inspección finalizada no cambia, así que se genera una sola vez).
alter table inspecciones
  add column if not exists pdf_path text,
  add column if not exists pdf_generado_at timestamptz;

-- 3) Historial de envíos.
create table if not exists inspeccion_envios (
  id bigint generated always as identity primary key,
  inspeccion_id bigint not null references inspecciones(id) on delete cascade,
  canal text not null check (canal in ('email', 'whatsapp')),
  destinatario text not null,
  estado text not null check (estado in ('enviado', 'error')),
  error_msg text,
  enviado_por uuid not null default auth.uid() references perfiles(id),
  enviado_at timestamptz not null default now()
);

create index if not exists inspeccion_envios_inspeccion_idx on inspeccion_envios (inspeccion_id, enviado_at desc);

alter table inspeccion_envios enable row level security;

drop policy if exists "empleados todo" on inspeccion_envios;
create policy "empleados todo" on inspeccion_envios
  for all using (es_empleado()) with check (es_empleado());
