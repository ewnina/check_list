-- Check list y evaluación se fusionan: se conserva la INSPECCIÓN (/checklist) y se ELIMINA la evaluación.
-- Estamos en desarrollo: los datos de evaluaciones se borran sin migrarse.
-- Ejecutar DESPUÉS de migracion_independiente.sql y de las migraciones del check list
-- (migracion_checklist.sql, migracion_checklist_fotos.sql). Se puede ejecutar más de una vez.
-- Es el ÚNICO SQL de esta unificación: agrega los vínculos de la inspección, el plan de acción de los hallazgos
-- y redefine guardar_inspeccion().

begin;

-- 0) Comprobación previa.
do $$
declare t text;
begin
  foreach t in array array['inspecciones', 'inspeccion_areas', 'inspeccion_items', 'cotizaciones', 'servicios', 'hallazgos', 'areas', 'solicitudes'] loop
    if to_regclass('public.' || t) is null then
      raise exception 'Falta la tabla %. Ejecuta antes las migraciones anteriores.', t;
    end if;
  end loop;
  if not exists (select 1 from pg_proc where proname = 'completar_origen_cotizacion') then
    raise exception 'Falta completar_origen_cotizacion(). Ejecuta antes migracion_independiente.sql.';
  end if;
end $$;

-- 1) Inspecciones: solicitud opcional (el cliente de la solicitud debe ser el de la inspección).
alter table inspecciones add column if not exists solicitud_id bigint references solicitudes(id) on delete set null;
create index if not exists inspecciones_solicitud_idx on inspecciones (solicitud_id);

create or replace function validar_vinculos_inspeccion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.solicitud_id is not null
     and not exists (select 1 from solicitudes where id = new.solicitud_id and cliente_id = new.cliente_id) then
    raise exception 'La solicitud no pertenece al cliente de la inspección' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_validar_vinculos_inspeccion on inspecciones;
create trigger trg_validar_vinculos_inspeccion
  before insert or update of cliente_id, solicitud_id on inspecciones
  for each row execute function validar_vinculos_inspeccion();

-- 2) Secciones: área real opcional de la sede (misma sede de la inspección y mismo tipo de área que la sección).
alter table inspeccion_areas add column if not exists area_id bigint references areas(id) on delete set null;
create index if not exists inspeccion_areas_area_idx on inspeccion_areas (area_id);

create or replace function validar_area_inspeccion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.area_id is not null
     and not exists (
       select 1
         from areas a
         join inspecciones i on i.id = new.inspeccion_id
        where a.id = new.area_id
          and a.sede_id = i.sede_id
          and a.tipo_area_id is not distinct from new.tipo_area_id
     ) then
    raise exception 'El área no pertenece a la sede de la inspección o es de otro tipo' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_validar_area_inspeccion on inspeccion_areas;
create trigger trg_validar_area_inspeccion
  before insert or update of area_id, tipo_area_id on inspeccion_areas
  for each row execute function validar_area_inspeccion();

-- 3) Cotizaciones: ya no nacen de una evaluación sino, opcionalmente, de una inspección.
drop trigger if exists trg_completar_origen_cotizacion on cotizaciones;
alter table cotizaciones drop column if exists evaluacion_id;
alter table cotizaciones add column if not exists inspeccion_id bigint references inspecciones(id) on delete set null;
create index if not exists cotizaciones_inspeccion_idx on cotizaciones (inspeccion_id);

create or replace function completar_origen_cotizacion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  so record;
  ins record;
begin
  if new.solicitud_id is not null then
    select cliente_id, sede_id into so from solicitudes where id = new.solicitud_id;
  end if;
  if new.inspeccion_id is not null then
    select cliente_id, sede_id into ins from inspecciones where id = new.inspeccion_id;
  end if;

  if new.cliente_id is null then
    new.cliente_id := coalesce(so.cliente_id, ins.cliente_id);
    if new.sede_id is null then new.sede_id := coalesce(so.sede_id, ins.sede_id); end if;
  end if;
  if new.cliente_id is null then
    raise exception 'Indica el cliente de la cotización' using errcode = 'P0001';
  end if;
  if (so.cliente_id is not null and so.cliente_id <> new.cliente_id)
     or (ins.cliente_id is not null and ins.cliente_id <> new.cliente_id) then
    raise exception 'La solicitud o la inspección no pertenecen al cliente de la cotización' using errcode = 'P0001';
  end if;
  if new.sede_id is not null
     and not exists (select 1 from sedes where id = new.sede_id and cliente_id = new.cliente_id) then
    raise exception 'La sede no pertenece al cliente' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger trg_completar_origen_cotizacion
  before insert or update of cliente_id, sede_id, solicitud_id, inspeccion_id on cotizaciones
  for each row execute function completar_origen_cotizacion();

-- 4) Servicios: inspección de origen opcional (mismo cliente).
alter table servicios add column if not exists inspeccion_id bigint references inspecciones(id) on delete set null;
create index if not exists servicios_inspeccion_idx on servicios (inspeccion_id);

create or replace function completar_cliente_servicio()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  cli_fac bigint;
  cli_sol bigint;
  cli_con bigint;
  cli_ins bigint;
begin
  if new.factura_id is not null then select cliente_id into cli_fac from facturas where id = new.factura_id; end if;
  if new.solicitud_id is not null then select cliente_id into cli_sol from solicitudes where id = new.solicitud_id; end if;
  if new.contrato_id is not null then select cliente_id into cli_con from contratos where id = new.contrato_id; end if;
  if new.inspeccion_id is not null then select cliente_id into cli_ins from inspecciones where id = new.inspeccion_id; end if;

  if new.cliente_id is null then new.cliente_id := coalesce(cli_fac, cli_sol, cli_con, cli_ins); end if;
  if new.cliente_id is null then
    raise exception 'Indica el cliente del servicio' using errcode = 'P0001';
  end if;
  if (cli_fac is not null and cli_fac <> new.cliente_id)
     or (cli_sol is not null and cli_sol <> new.cliente_id)
     or (cli_con is not null and cli_con <> new.cliente_id)
     or (cli_ins is not null and cli_ins <> new.cliente_id) then
    raise exception 'El cliente no coincide con la factura, la solicitud, el contrato o la inspección' using errcode = 'P0001';
  end if;
  if new.sede_id is not null
     and not exists (select 1 from sedes where id = new.sede_id and cliente_id = new.cliente_id) then
    raise exception 'La sede no pertenece al cliente' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_completar_cliente_servicio on servicios;
create trigger trg_completar_cliente_servicio
  before insert or update of cliente_id, sede_id, factura_id, solicitud_id, contrato_id, inspeccion_id on servicios
  for each row execute function completar_cliente_servicio();

-- 5) Hallazgos: ítem de la inspección del que nacen y plan de acción (Word «Reporte de visita»).
alter table hallazgos
  add column if not exists inspeccion_item_id bigint references inspeccion_items(id) on delete set null,
  add column if not exists plan_estado text,
  add column if not exists plan_fecha date,
  add column if not exists plan_responsable text,
  add column if not exists plan_observaciones text;

alter table hallazgos drop constraint if exists hallazgos_plan_estado_chk;
alter table hallazgos add constraint hallazgos_plan_estado_chk
  check (plan_estado is null or plan_estado in ('pendiente', 'en_proceso', 'cumplido'));
create index if not exists hallazgos_inspeccion_item_idx on hallazgos (inspeccion_item_id);

-- 6) Se elimina la evaluación (tablas, funciones y políticas). Los datos de desarrollo se pierden.
drop trigger if exists trg_completar_origen_evaluacion on evaluaciones;
drop function if exists completar_origen_evaluacion();
drop table if exists evaluacion_respuestas cascade;
drop table if exists evaluaciones cascade;

-- 7) guardar_inspeccion(): ahora guarda el área real de cada sección y conserva la solicitud asociada
--    mientras siga siendo del mismo cliente (si cambia de cliente se desvincula).
-- p_datos: { sede_id, team_leader_id, nombre_realizo, firma_realizo_url, nombre_recibio, firma_recibio_url,
--            areas: [{ tipo_area_id, area_id, area_nombre, no_aplica, items: [{ item_id, item, resultado, observaciones, fotos }] }] }
create or replace function guardar_inspeccion(p_id bigint, p_datos jsonb, p_finalizar boolean)
returns bigint
language plpgsql
set search_path = public
as $$
declare
  v_id bigint := p_id;
  v_sede bigint := (p_datos->>'sede_id')::bigint;
  v_cliente bigint;
  v_area jsonb;
  v_item jsonb;
  v_ruta text;
  v_area_id bigint;
  v_item_id bigint;
  v_orden_area int := 0;
  v_orden_item int;
  v_actual inspecciones%rowtype;
  v_firma_realizo text := nullif(p_datos->>'firma_realizo_url', '');
  v_firma_recibio text := nullif(p_datos->>'firma_recibio_url', '');
begin
  if not es_empleado() then
    raise exception 'Sin permiso';
  end if;

  select cliente_id into v_cliente from sedes where id = v_sede;
  if v_cliente is null then
    raise exception 'Sede no válida';
  end if;

  if v_id is null then
    insert into inspecciones (cliente_id, sede_id, team_leader_id)
    values (v_cliente, v_sede, (p_datos->>'team_leader_id')::uuid)
    returning id into v_id;
    select * into v_actual from inspecciones where id = v_id;
  else
    select * into v_actual from inspecciones where id = v_id for update;
    if not found then
      raise exception 'Inspección no encontrada';
    end if;
    if v_actual.estado = 'finalizada' then
      raise exception 'La inspección ya fue finalizada';
    end if;
  end if;

  update inspecciones set
    cliente_id = v_cliente,
    sede_id = v_sede,
    solicitud_id = case
      when solicitud_id is not null
       and exists (select 1 from solicitudes s where s.id = inspecciones.solicitud_id and s.cliente_id = v_cliente)
        then solicitud_id
      else null end,
    team_leader_id = (p_datos->>'team_leader_id')::uuid,
    team_leader_nombre = coalesce((select nombre from perfiles where id = (p_datos->>'team_leader_id')::uuid), ''),
    nombre_realizo = nullif(trim(p_datos->>'nombre_realizo'), ''),
    firma_realizo_url = v_firma_realizo,
    firma_realizo_at = case
      when v_firma_realizo is null then null
      when v_firma_realizo is not distinct from v_actual.firma_realizo_url then v_actual.firma_realizo_at
      else now() end,
    nombre_recibio = nullif(trim(p_datos->>'nombre_recibio'), ''),
    firma_recibio_url = v_firma_recibio,
    firma_recibio_at = case
      when v_firma_recibio is null then null
      when v_firma_recibio is not distinct from v_actual.firma_recibio_url then v_actual.firma_recibio_at
      else now() end,
    estado = case when p_finalizar then 'finalizada' else 'borrador' end,
    finalizada_at = case when p_finalizar then now() else null end
  where id = v_id;

  delete from inspeccion_areas where inspeccion_id = v_id;

  for v_area in select * from jsonb_array_elements(coalesce(p_datos->'areas', '[]'::jsonb)) loop
    v_orden_area := v_orden_area + 1;
    insert into inspeccion_areas (inspeccion_id, tipo_area_id, area_id, area_nombre, no_aplica, orden)
    values (
      v_id,
      nullif(v_area->>'tipo_area_id', '')::bigint,
      nullif(v_area->>'area_id', '')::bigint,
      v_area->>'area_nombre',
      coalesce((v_area->>'no_aplica')::boolean, false),
      v_orden_area
    )
    returning id into v_area_id;

    v_orden_item := 0;
    for v_item in select * from jsonb_array_elements(coalesce(v_area->'items', '[]'::jsonb)) loop
      v_orden_item := v_orden_item + 1;
      insert into inspeccion_items (inspeccion_area_id, item_id, item, resultado, observaciones, orden)
      values (
        v_area_id,
        nullif(v_item->>'item_id', '')::bigint,
        v_item->>'item',
        nullif(v_item->>'resultado', ''),
        nullif(trim(v_item->>'observaciones'), ''),
        v_orden_item
      )
      returning id into v_item_id;

      for v_ruta in select jsonb_array_elements_text(coalesce(v_item->'fotos', '[]'::jsonb)) loop
        insert into inspeccion_item_fotos (inspeccion_item_id, storage_path) values (v_item_id, v_ruta);
      end loop;
    end loop;
  end loop;

  return v_id;
end;
$$;

commit;
