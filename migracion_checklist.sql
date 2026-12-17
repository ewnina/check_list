-- Check List de Inspección de Control de Plagas (independiente de solicitudes, cotizaciones y facturas).
-- Ejecutar en el SQL Editor de Supabase.

-- 1) Número consecutivo CF-CHECK-100001, CF-CHECK-100002...
create sequence if not exists inspeccion_numero_seq start 100001;

create or replace function siguiente_numero_inspeccion()
returns text
language sql
security definer
set search_path = public
as $$
  select 'CF-CHECK-' || nextval('inspeccion_numero_seq')::text;
$$;

-- 2) Cabecera: cliente y sede, líder, estado y las dos firmas únicas del check list.
create table if not exists inspecciones (
  id bigint generated always as identity primary key,
  numero text not null unique default siguiente_numero_inspeccion(),
  cliente_id bigint not null references clientes(id),
  sede_id bigint not null references sedes(id),
  team_leader_id uuid not null references perfiles(id),
  team_leader_nombre text not null default '',
  creado_por uuid not null default auth.uid() references perfiles(id),
  estado text not null default 'borrador' check (estado in ('borrador', 'finalizada')),
  fecha_hora timestamptz not null default now(),
  finalizada_at timestamptz,
  nombre_realizo text,
  firma_realizo_url text,
  firma_realizo_at timestamptz,
  nombre_recibio text,
  firma_recibio_url text,
  firma_recibio_at timestamptz,
  created_at timestamptz not null default now(),
  -- Una inspección finalizada siempre tiene las dos firmas con su nombre.
  constraint inspeccion_firmas_completas check (
    estado <> 'finalizada' or (
      nullif(trim(nombre_realizo), '') is not null and firma_realizo_url is not null and
      nullif(trim(nombre_recibio), '') is not null and firma_recibio_url is not null
    )
  )
);

create index if not exists inspecciones_cliente_idx on inspecciones (cliente_id, fecha_hora desc);
create index if not exists inspecciones_sede_idx on inspecciones (sede_id);
create index if not exists inspecciones_estado_idx on inspecciones (estado);

-- 3) Secciones (copia del catálogo al momento de crear: editar el catálogo no cambia el historial).
create table if not exists inspeccion_areas (
  id bigint generated always as identity primary key,
  inspeccion_id bigint not null references inspecciones(id) on delete cascade,
  tipo_area_id bigint references tipos_area(id) on delete set null,
  area_nombre text not null,
  no_aplica boolean not null default false,
  orden int not null default 0
);

create index if not exists inspeccion_areas_inspeccion_idx on inspeccion_areas (inspeccion_id);

create table if not exists inspeccion_items (
  id bigint generated always as identity primary key,
  inspeccion_area_id bigint not null references inspeccion_areas(id) on delete cascade,
  item_id bigint references checklist_items(id) on delete set null,
  item text not null,
  resultado text check (resultado in ('ok', 'no')),
  observaciones text,
  orden int not null default 0
);

create index if not exists inspeccion_items_area_idx on inspeccion_items (inspeccion_area_id);

-- 4) RLS: empleados todo; el cliente solo ve las finalizadas de su empresa.
alter table inspecciones enable row level security;
alter table inspeccion_areas enable row level security;
alter table inspeccion_items enable row level security;

drop policy if exists "empleados todo" on inspecciones;
create policy "empleados todo" on inspecciones
  for all using (es_empleado()) with check (es_empleado());

drop policy if exists "cliente ve las suyas" on inspecciones;
create policy "cliente ve las suyas" on inspecciones
  for select using (cliente_id = mi_cliente() and estado = 'finalizada');

drop policy if exists "empleados todo" on inspeccion_areas;
create policy "empleados todo" on inspeccion_areas
  for all using (es_empleado()) with check (es_empleado());

drop policy if exists "cliente ve las suyas" on inspeccion_areas;
create policy "cliente ve las suyas" on inspeccion_areas
  for select using (exists (
    select 1 from inspecciones i
    where i.id = inspeccion_areas.inspeccion_id and i.cliente_id = mi_cliente() and i.estado = 'finalizada'
  ));

drop policy if exists "empleados todo" on inspeccion_items;
create policy "empleados todo" on inspeccion_items
  for all using (es_empleado()) with check (es_empleado());

drop policy if exists "cliente ve las suyas" on inspeccion_items;
create policy "cliente ve las suyas" on inspeccion_items
  for select using (exists (
    select 1 from inspeccion_areas a
    join inspecciones i on i.id = a.inspeccion_id
    where a.id = inspeccion_items.inspeccion_area_id and i.cliente_id = mi_cliente() and i.estado = 'finalizada'
  ));

-- 5) Guarda (crea o actualiza) una inspección completa en una sola transacción.
-- p_datos: { sede_id, team_leader_id, nombre_realizo, firma_realizo_url, nombre_recibio, firma_recibio_url,
--            areas: [{ tipo_area_id, area_nombre, no_aplica, items: [{ item_id, item, resultado, observaciones }] }] }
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
  v_area_id bigint;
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
    insert into inspeccion_areas (inspeccion_id, tipo_area_id, area_nombre, no_aplica, orden)
    values (
      v_id,
      nullif(v_area->>'tipo_area_id', '')::bigint,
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
      );
    end loop;
  end loop;

  return v_id;
end;
$$;
