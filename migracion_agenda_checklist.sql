-- Agenda: eventos «Check list» (cita por cliente con varias sedes).
-- Reutiliza `actividades` (fecha, hora, equipo, estado, personal y repetición) con tipo 'checklist',
-- el cliente en actividades.cliente_id y las sedes en actividad_sedes.
-- Ejecutar en el SQL Editor de Supabase antes de desplegar. Requiere migracion_agenda.sql.

begin;

alter table actividades drop constraint if exists actividades_tipo_check;
alter table actividades
  add constraint actividades_tipo_check
  check (tipo in ('reunion', 'capacitacion', 'mantenimiento', 'checklist', 'otro'));

alter table actividades add column if not exists cliente_id bigint references clientes(id) on delete set null;
create index if not exists actividades_cliente_idx on actividades (cliente_id);

create table if not exists actividad_sedes (
  actividad_id bigint not null references actividades(id) on delete cascade,
  sede_id bigint not null references sedes(id) on delete cascade,
  primary key (actividad_id, sede_id)
);

create index if not exists actividad_sedes_sede_idx on actividad_sedes (sede_id);

-- Las sedes de un evento deben ser del cliente del evento.
create or replace function validar_sede_actividad()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1
      from actividades a
      join sedes s on s.id = new.sede_id
     where a.id = new.actividad_id and a.cliente_id is not null and s.cliente_id = a.cliente_id
  ) then
    raise exception 'La sede no pertenece al cliente del evento' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_validar_sede_actividad on actividad_sedes;
create trigger trg_validar_sede_actividad
  before insert or update on actividad_sedes
  for each row execute function validar_sede_actividad();

alter table actividad_sedes enable row level security;

drop policy if exists "empleados ven sedes de actividades" on actividad_sedes;
create policy "empleados ven sedes de actividades" on actividad_sedes
  for select using (es_empleado());

drop policy if exists "gestores escriben sedes de actividades" on actividad_sedes;
create policy "gestores escriben sedes de actividades" on actividad_sedes
  for all using (es_gestor()) with check (es_gestor());

commit;
