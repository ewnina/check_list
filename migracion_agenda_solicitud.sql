-- Agenda: la «Solicitud de servicio» se puede agendar en su fecha preferida.
-- Es una actividad de la agenda con tipo 'solicitud', enlazada con actividades.solicitud_id; el cliente va en
-- actividades.cliente_id y la sede en actividad_sedes (igual que el check list).
-- Ejecutar en el SQL Editor de Supabase antes de desplegar. Requiere migracion_agenda_checklist.sql.

begin;

alter table actividades drop constraint if exists actividades_tipo_check;
alter table actividades
  add constraint actividades_tipo_check
  check (tipo in ('reunion', 'capacitacion', 'mantenimiento', 'checklist', 'solicitud', 'otro'));

alter table actividades add column if not exists solicitud_id bigint references solicitudes(id) on delete set null;
create index if not exists actividades_solicitud_idx on actividades (solicitud_id);

commit;
