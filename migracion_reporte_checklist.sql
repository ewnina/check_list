-- Reporte resumen de check list: check list finalizados de un cliente, varias sedes y un rango de fechas.
-- Se guardan los parámetros (header); el detalle se calcula al abrir desde los check list finalizados.
-- Ejecutar en el SQL Editor de Supabase antes de desplegar. Requiere migracion_checklist_sedes.sql.

begin;

create table if not exists reportes_checklist (
  id bigint generated always as identity primary key,
  cliente_id bigint not null references clientes(id),
  departamento text,
  desde date not null,
  hasta date not null,
  receptores text[] not null default '{}',
  supervisores text[] not null default '{}',
  aplicadores text[] not null default '{}',
  created_by uuid references perfiles(id) default auth.uid(),
  created_at timestamptz not null default now(),
  constraint reportes_checklist_rango check (hasta >= desde)
);

create index if not exists reportes_checklist_cliente_idx on reportes_checklist (cliente_id, created_at desc);

create table if not exists reporte_checklist_sedes (
  reporte_id bigint not null references reportes_checklist(id) on delete cascade,
  sede_id bigint not null references sedes(id),
  orden int not null default 0,
  primary key (reporte_id, sede_id)
);

alter table reportes_checklist enable row level security;
alter table reporte_checklist_sedes enable row level security;

drop policy if exists "empleados todo" on reportes_checklist;
create policy "empleados todo" on reportes_checklist
  for all using (es_empleado()) with check (es_empleado());

drop policy if exists "empleados todo" on reporte_checklist_sedes;
create policy "empleados todo" on reporte_checklist_sedes
  for all using (es_empleado()) with check (es_empleado());

-- p_datos: { cliente_id, departamento, desde, hasta, receptores: [], supervisores: [], aplicadores: [], sede_ids: [] }
create or replace function crear_reporte_checklist(p_datos jsonb)
returns bigint
language plpgsql
set search_path = public
as $$
declare
  v_id bigint;
  v_cliente bigint := (p_datos->>'cliente_id')::bigint;
  v_desde date := (p_datos->>'desde')::date;
  v_hasta date := (p_datos->>'hasta')::date;
  v_sedes bigint[] := coalesce(
    (select array_agg(id order by primero) from (
       select x::bigint as id, min(n) as primero
         from jsonb_array_elements_text(coalesce(p_datos->'sede_ids', '[]'::jsonb)) with ordinality as t(x, n)
        group by x::bigint
     ) q),
    '{}'
  );
  v_s bigint;
  v_orden int := 0;
begin
  if not es_empleado() then
    raise exception 'Sin permiso';
  end if;
  if v_cliente is null or v_desde is null or v_hasta is null or v_hasta < v_desde or cardinality(v_sedes) = 0 then
    raise exception 'Datos inválidos';
  end if;
  if (select count(*) from sedes where id = any (v_sedes) and cliente_id = v_cliente) <> cardinality(v_sedes) then
    raise exception 'Sede no válida o de otro cliente';
  end if;

  insert into reportes_checklist (cliente_id, departamento, desde, hasta, receptores, supervisores, aplicadores)
  values (
    v_cliente,
    nullif(trim(p_datos->>'departamento'), ''),
    v_desde,
    v_hasta,
    array(select jsonb_array_elements_text(coalesce(p_datos->'receptores', '[]'::jsonb))),
    array(select jsonb_array_elements_text(coalesce(p_datos->'supervisores', '[]'::jsonb))),
    array(select jsonb_array_elements_text(coalesce(p_datos->'aplicadores', '[]'::jsonb)))
  )
  returning id into v_id;

  foreach v_s in array v_sedes loop
    insert into reporte_checklist_sedes (reporte_id, sede_id, orden) values (v_id, v_s, v_orden);
    v_orden := v_orden + 1;
  end loop;

  return v_id;
end;
$$;

-- Nombres de quienes han recibido servicios (para sugerir en «Personal receptor»).
create or replace function receptores_historicos()
returns table (nombre text)
language plpgsql
stable
set search_path = public
as $$
begin
  if not es_empleado() then
    return;
  end if;
  return query
    select distinct trim(n) as nombre
      from (
        select nombre_recibio as n from inspecciones
        union all select receptor_nombre from servicios
        union all select receptor_nombre from hallazgos
      ) t
     where nullif(trim(n), '') is not null
     order by 1
     limit 500;
end;
$$;

commit;
