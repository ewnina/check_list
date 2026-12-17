-- Fotos por ítem del check list. Ejecutar después de migracion_checklist.sql.
-- Los archivos van al bucket `evidencias` (checklist_<uuid>/foto_<ts>_<n>.jpg); aquí solo se guarda la ruta.

create table if not exists inspeccion_item_fotos (
  id bigint generated always as identity primary key,
  inspeccion_item_id bigint not null references inspeccion_items(id) on delete cascade,
  storage_path text not null,
  created_at timestamptz not null default now()
);

create index if not exists inspeccion_item_fotos_item_idx on inspeccion_item_fotos (inspeccion_item_id);

alter table inspeccion_item_fotos enable row level security;

drop policy if exists "empleados todo" on inspeccion_item_fotos;
create policy "empleados todo" on inspeccion_item_fotos
  for all using (es_empleado()) with check (es_empleado());

drop policy if exists "cliente ve las suyas" on inspeccion_item_fotos;
create policy "cliente ve las suyas" on inspeccion_item_fotos
  for select using (exists (
    select 1 from inspeccion_items it
    join inspeccion_areas a on a.id = it.inspeccion_area_id
    join inspecciones i on i.id = a.inspeccion_id
    where it.id = inspeccion_item_fotos.inspeccion_item_id and i.cliente_id = mi_cliente() and i.estado = 'finalizada'
  ));

-- guardar_inspeccion ahora también guarda las fotos de cada ítem (item.fotos: arreglo de rutas).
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
