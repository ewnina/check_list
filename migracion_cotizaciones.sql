-- Cotizaciones: se emiten después de la evaluación y, una vez aprobadas, alimentan la factura.

create sequence if not exists cotizacion_numero_seq;

create or replace function siguiente_numero_cotizacion()
returns text
language sql
security definer
set search_path = public
as $$
  select 'CT-' || lpad(nextval('cotizacion_numero_seq')::text, 7, '0');
$$;

create table if not exists cotizaciones (
  id bigint generated always as identity primary key,
  solicitud_id bigint not null references solicitudes(id),
  numero text unique default siguiente_numero_cotizacion(),
  fecha date not null default current_date,
  vigencia_dias int not null default 15 check (vigencia_dias between 1 and 365),
  notas text,
  subtotal numeric(12,2) not null default 0,
  impuesto_pct numeric(5,2) not null default 18,
  impuesto numeric(12,2) generated always as (round(subtotal * impuesto_pct / 100, 2)) stored,
  total numeric(12,2) generated always as (subtotal + round(subtotal * impuesto_pct / 100, 2)) stored,
  estado text not null default 'borrador'
    check (estado in ('borrador', 'enviada', 'aprobada', 'rechazada', 'anulada')),
  motivo_rechazo text,
  respondida_at timestamptz,
  created_at timestamptz default now()
);

create index if not exists cotizaciones_solicitud_idx on cotizaciones (solicitud_id);

create table if not exists cotizacion_lineas (
  id bigint generated always as identity primary key,
  cotizacion_id bigint not null references cotizaciones(id) on delete cascade,
  area_id bigint references areas(id),
  descripcion text not null,
  cantidad numeric(10,2) not null default 1,
  precio_unitario numeric(12,2) not null,
  importe numeric(12,2) generated always as (cantidad * precio_unitario) stored
);

create index if not exists cotizacion_lineas_cotizacion_idx on cotizacion_lineas (cotizacion_id);

-- La factura recuerda de qué cotización salió.
alter table facturas
  add column if not exists cotizacion_id bigint references cotizaciones(id);

alter table cotizaciones enable row level security;
alter table cotizacion_lineas enable row level security;

drop policy if exists "empleados todo" on cotizaciones;
create policy "empleados todo" on cotizaciones
  for all
  using (es_empleado())
  with check (es_empleado());

drop policy if exists "empleados todo" on cotizacion_lineas;
create policy "empleados todo" on cotizacion_lineas
  for all
  using (es_empleado())
  with check (es_empleado());

-- El cliente solo ve las cotizaciones de su empresa que ya no están en borrador.
drop policy if exists "cliente ve sus cotizaciones" on cotizaciones;
create policy "cliente ve sus cotizaciones" on cotizaciones
  for select
  using (
    estado <> 'borrador'
    and exists (
      select 1 from solicitudes s
      where s.id = cotizaciones.solicitud_id and s.cliente_id = mi_cliente()
    )
  );

drop policy if exists "cliente ve lineas de sus cotizaciones" on cotizacion_lineas;
create policy "cliente ve lineas de sus cotizaciones" on cotizacion_lineas
  for select
  using (
    exists (
      select 1 from cotizaciones c
      where c.id = cotizacion_lineas.cotizacion_id
        and c.estado <> 'borrador'
        and exists (
          select 1 from solicitudes s
          where s.id = c.solicitud_id and s.cliente_id = mi_cliente()
        )
    )
  );

-- El cliente aprueba o rechaza una cotización enviada de su empresa (no tiene permiso de update directo).
create or replace function responder_cotizacion(p_cotizacion bigint, p_aprobar boolean, p_motivo text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  c record;
begin
  select c0.id, c0.estado, s.cliente_id
    into c
    from cotizaciones c0
    join solicitudes s on s.id = c0.solicitud_id
   where c0.id = p_cotizacion
   for update of c0;

  if not found or c.cliente_id is distinct from mi_cliente() then
    raise exception 'Cotización no encontrada' using errcode = 'P0001';
  end if;
  if c.estado <> 'enviada' then
    raise exception 'La cotización ya no está pendiente de respuesta' using errcode = 'P0001';
  end if;

  update cotizaciones
     set estado = case when p_aprobar then 'aprobada' else 'rechazada' end,
         motivo_rechazo = case when p_aprobar then null else nullif(left(trim(coalesce(p_motivo, '')), 500), '') end,
         respondida_at = now()
   where id = p_cotizacion;
end;
$$;

revoke all on function responder_cotizacion(bigint, boolean, text) from public;
grant execute on function responder_cotizacion(bigint, boolean, text) to authenticated;
