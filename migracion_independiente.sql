-- Procesos independientes: evaluación, cotización, factura y servicio dejan de depender unos de otros.
-- Cada documento lleva su propio cliente (y sede); solicitud, evaluación, cotización y factura pasan a ser vínculos OPCIONALES
-- que se asocian a mano. No borra datos y se puede ejecutar más de una vez.
-- Ejecútala en el SQL Editor de Supabase ANTES de desplegar el código nuevo: el código anterior sigue funcionando
-- porque los triggers completan cliente y sede a partir de la solicitud.
-- Requiere haber ejecutado antes migracion_contratos.sql, migracion_contratos_rls.sql y migracion_cotizaciones.sql.

begin;

-- 0) Comprobación previa.
do $$
declare t text;
begin
  foreach t in array array['evaluaciones', 'cotizaciones', 'cotizacion_lineas', 'facturas', 'servicios'] loop
    if to_regclass('public.' || t) is null then
      raise exception 'Falta la tabla %. Ejecuta antes las migraciones anteriores.', t;
    end if;
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = 'empleados todo') then
      raise exception 'La tabla % no tiene la política "empleados todo". Revisa pg_policies antes de migrar.', t;
    end if;
  end loop;
end $$;

-- 1) Evaluaciones: cliente y sede propios; la solicitud es opcional.
alter table evaluaciones
  add column if not exists cliente_id bigint references clientes(id),
  add column if not exists sede_id bigint references sedes(id);

update evaluaciones e
   set cliente_id = s.cliente_id,
       sede_id = coalesce(e.sede_id, s.sede_id)
  from solicitudes s
 where s.id = e.solicitud_id
   and (e.cliente_id is null or e.sede_id is null);

do $$
begin
  if exists (select 1 from evaluaciones where cliente_id is null) then
    raise exception 'Hay evaluaciones sin cliente después del relleno; revísalas antes de continuar.';
  end if;
end $$;
alter table evaluaciones alter column cliente_id set not null;
alter table evaluaciones alter column solicitud_id drop not null;
create index if not exists evaluaciones_cliente_idx on evaluaciones (cliente_id);
create index if not exists evaluaciones_solicitud_idx on evaluaciones (solicitud_id);

-- 2) Cotizaciones: cliente y sede propios; la solicitud y la evaluación son opcionales.
alter table cotizaciones
  add column if not exists cliente_id bigint references clientes(id),
  add column if not exists sede_id bigint references sedes(id),
  add column if not exists evaluacion_id bigint references evaluaciones(id) on delete set null;

update cotizaciones c
   set cliente_id = s.cliente_id,
       sede_id = coalesce(c.sede_id, s.sede_id)
  from solicitudes s
 where s.id = c.solicitud_id
   and (c.cliente_id is null or c.sede_id is null);

do $$
begin
  if exists (select 1 from cotizaciones where cliente_id is null) then
    raise exception 'Hay cotizaciones sin cliente después del relleno; revísalas antes de continuar.';
  end if;
end $$;
alter table cotizaciones alter column cliente_id set not null;
alter table cotizaciones alter column solicitud_id drop not null;
create index if not exists cotizaciones_cliente_idx on cotizaciones (cliente_id);
create index if not exists cotizaciones_evaluacion_idx on cotizaciones (evaluacion_id);

-- 3) Facturas: sede propia; ya no exigen solicitud ni contrato.
alter table facturas add column if not exists sede_id bigint references sedes(id);

update facturas f
   set sede_id = s.sede_id
  from solicitudes s
 where s.id = f.solicitud_id
   and f.sede_id is null;

alter table facturas drop constraint if exists facturas_origen_chk;
alter table facturas add constraint facturas_origen_chk check (
  periodo_desde is null or periodo_hasta is null or periodo_hasta >= periodo_desde
);
create index if not exists facturas_sede_idx on facturas (sede_id);
create index if not exists facturas_cotizacion_idx on facturas (cotizacion_id);

-- 4) Servicios: ya no exigen factura. Nueva condición 'independiente' (la predeterminada); las existentes se conservan.
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
     where conrelid = 'public.servicios'::regclass
       and contype = 'c'
       and pg_get_constraintdef(oid) ilike '%sin_documento%'
  loop
    execute format('alter table servicios drop constraint %I', c.conname);
  end loop;
end $$;

alter table servicios drop constraint if exists servicios_condicion_chk;
alter table servicios drop constraint if exists servicios_condicion_valores_chk;
alter table servicios add constraint servicios_condicion_valores_chk
  check (condicion in ('independiente', 'factura', 'contrato', 'sin_documento'));
alter table servicios add constraint servicios_condicion_chk check (
  (condicion <> 'contrato' or (contrato_id is not null and periodo is not null))
  and (periodo is null or extract(day from periodo) = 1)
);
alter table servicios alter column condicion set default 'independiente';

-- 5) Triggers de vínculos: completan cliente y sede desde lo que se asocie y exigen que todo pertenezca al mismo cliente.
create or replace function completar_origen_evaluacion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  so record;
begin
  if new.solicitud_id is not null then
    select cliente_id, sede_id into so from solicitudes where id = new.solicitud_id;
    if new.cliente_id is null then
      new.cliente_id := so.cliente_id;
      if new.sede_id is null then new.sede_id := so.sede_id; end if;
    elsif so.cliente_id <> new.cliente_id then
      raise exception 'La solicitud no pertenece al cliente de la evaluación' using errcode = 'P0001';
    end if;
  end if;
  if new.cliente_id is null then
    raise exception 'Indica el cliente de la evaluación' using errcode = 'P0001';
  end if;
  if new.sede_id is not null
     and not exists (select 1 from sedes where id = new.sede_id and cliente_id = new.cliente_id) then
    raise exception 'La sede no pertenece al cliente' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_completar_origen_evaluacion on evaluaciones;
create trigger trg_completar_origen_evaluacion
  before insert or update of cliente_id, sede_id, solicitud_id on evaluaciones
  for each row execute function completar_origen_evaluacion();

create or replace function completar_origen_cotizacion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  so record;
  ev record;
begin
  if new.solicitud_id is not null then
    select cliente_id, sede_id into so from solicitudes where id = new.solicitud_id;
  end if;
  if new.evaluacion_id is not null then
    select cliente_id, sede_id into ev from evaluaciones where id = new.evaluacion_id;
  end if;

  if new.cliente_id is null then
    new.cliente_id := coalesce(so.cliente_id, ev.cliente_id);
    if new.sede_id is null then new.sede_id := coalesce(so.sede_id, ev.sede_id); end if;
  end if;
  if new.cliente_id is null then
    raise exception 'Indica el cliente de la cotización' using errcode = 'P0001';
  end if;
  if (so.cliente_id is not null and so.cliente_id <> new.cliente_id)
     or (ev.cliente_id is not null and ev.cliente_id <> new.cliente_id) then
    raise exception 'La solicitud o la evaluación no pertenecen al cliente de la cotización' using errcode = 'P0001';
  end if;
  if new.sede_id is not null
     and not exists (select 1 from sedes where id = new.sede_id and cliente_id = new.cliente_id) then
    raise exception 'La sede no pertenece al cliente' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_completar_origen_cotizacion on cotizaciones;
create trigger trg_completar_origen_cotizacion
  before insert or update of cliente_id, sede_id, solicitud_id, evaluacion_id on cotizaciones
  for each row execute function completar_origen_cotizacion();

create or replace function completar_cliente_factura()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  so record;
  cot record;
  cli_con bigint;
begin
  if new.solicitud_id is not null then select cliente_id, sede_id into so from solicitudes where id = new.solicitud_id; end if;
  if new.cotizacion_id is not null then select cliente_id, sede_id into cot from cotizaciones where id = new.cotizacion_id; end if;
  if new.contrato_id is not null then select cliente_id into cli_con from contratos where id = new.contrato_id; end if;

  if new.cliente_id is null then
    new.cliente_id := coalesce(so.cliente_id, cot.cliente_id, cli_con);
    if new.sede_id is null then new.sede_id := coalesce(so.sede_id, cot.sede_id); end if;
  end if;
  if new.cliente_id is null then
    raise exception 'Indica el cliente de la factura' using errcode = 'P0001';
  end if;
  if (so.cliente_id is not null and so.cliente_id <> new.cliente_id)
     or (cot.cliente_id is not null and cot.cliente_id <> new.cliente_id)
     or (cli_con is not null and cli_con <> new.cliente_id) then
    raise exception 'El cliente no coincide con la solicitud, la cotización o el contrato' using errcode = 'P0001';
  end if;
  if new.sede_id is not null
     and not exists (select 1 from sedes where id = new.sede_id and cliente_id = new.cliente_id) then
    raise exception 'La sede no pertenece al cliente' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_completar_cliente_factura on facturas;
create trigger trg_completar_cliente_factura
  before insert or update of cliente_id, sede_id, solicitud_id, contrato_id, cotizacion_id on facturas
  for each row execute function completar_cliente_factura();

-- Un servicio ya no hereda la solicitud de su factura: los vínculos se asocian a mano.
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
begin
  if new.factura_id is not null then select cliente_id into cli_fac from facturas where id = new.factura_id; end if;
  if new.solicitud_id is not null then select cliente_id into cli_sol from solicitudes where id = new.solicitud_id; end if;
  if new.contrato_id is not null then select cliente_id into cli_con from contratos where id = new.contrato_id; end if;

  if new.cliente_id is null then new.cliente_id := coalesce(cli_fac, cli_sol, cli_con); end if;
  if new.cliente_id is null then
    raise exception 'Indica el cliente del servicio' using errcode = 'P0001';
  end if;
  if (cli_fac is not null and cli_fac <> new.cliente_id)
     or (cli_sol is not null and cli_sol <> new.cliente_id)
     or (cli_con is not null and cli_con <> new.cliente_id) then
    raise exception 'El cliente no coincide con la factura, la solicitud o el contrato' using errcode = 'P0001';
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
  before insert or update of cliente_id, sede_id, factura_id, solicitud_id, contrato_id on servicios
  for each row execute function completar_cliente_servicio();

-- 6) RLS del cliente por cliente_id (evaluaciones y cotizaciones ya no pasan por la solicitud).
-- Se conservan las políticas "empleados todo"; las demás de estas tablas se eliminan y se vuelven a crear.
do $$
declare p record;
begin
  for p in
    select tablename, policyname from pg_policies
     where schemaname = 'public'
       and tablename in ('evaluaciones', 'cotizaciones', 'cotizacion_lineas')
       and policyname <> 'empleados todo'
  loop
    execute format('drop policy %I on %I', p.policyname, p.tablename);
  end loop;
end $$;

create policy "cliente ve sus evaluaciones" on evaluaciones
  for select using (cliente_id = mi_cliente());

create policy "cliente ve sus cotizaciones" on cotizaciones
  for select using (cliente_id = mi_cliente() and estado <> 'borrador');

create policy "cliente ve lineas de sus cotizaciones" on cotizacion_lineas
  for select using (exists (select 1 from cotizaciones c where c.id = cotizacion_lineas.cotizacion_id));

-- evaluacion_respuestas conserva su política en cadena (migracion_servicio_rls.sql): ve las respuestas de las evaluaciones que ve.

-- 7) El cliente aprueba o rechaza una cotización enviada de su empresa, sin pasar por la solicitud.
create or replace function responder_cotizacion(p_cotizacion bigint, p_aprobar boolean, p_motivo text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  c record;
begin
  select c0.id, c0.estado, c0.cliente_id
    into c
    from cotizaciones c0
   where c0.id = p_cotizacion
   for update;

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

revoke all on function responder_cotizacion(bigint, boolean, text) from public, anon;
grant execute on function responder_cotizacion(bigint, boolean, text) to authenticated;

commit;
