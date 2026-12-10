-- Contratos, servicios sin cotización/factura y facturación mensual.  PARTE 1 de 2: estructura, relleno y triggers.
-- No destructiva y por pasos: agrega columnas, rellena los datos existentes y solo después endurece (NOT NULL, checks).
-- Se puede ejecutar más de una vez. Ejecuta esta parte y luego migracion_contratos_rls.sql, ANTES de desplegar el código nuevo:
-- el código anterior sigue funcionando gracias a los triggers de compatibilidad del paso 7.

-- 0) Comprobación previa: las políticas "empleados todo" deben existir en las tablas cuyas políticas se reescriben (parte 2).
do $$
declare t text;
begin
  foreach t in array array['servicios','servicio_visitas','hallazgos','hallazgo_fotos','aplicaciones','facturas','factura_lineas'] loop
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = 'empleados todo') then
      raise exception 'La tabla % no tiene la política "empleados todo". Revisa pg_policies antes de migrar.', t;
    end if;
  end loop;
end $$;

-- 1) Quién gestiona (admin y supervisor). Igual que en migracion_agenda.sql.
create or replace function es_gestor()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from perfiles where id = auth.uid() and rol in ('admin', 'supervisor'));
$$;

-- 2) Contratos.
create table if not exists contratos (
  id bigint generated always as identity primary key,
  cliente_id bigint not null references clientes(id),
  sede_id bigint references sedes(id),
  nombre text not null,
  vigente_desde date not null,
  vigente_hasta date,
  modalidad_cobro text not null default 'cuota_fija' check (modalidad_cobro in ('cuota_fija', 'por_visita', 'manual')),
  tarifa numeric(12,2) not null default 0 check (tarifa >= 0),
  impuesto_pct numeric(5,2) not null default 18,
  ciclo_facturacion text not null default 'mensual' check (ciclo_facturacion in ('mensual', 'bajo_demanda')),
  dia_corte int check (dia_corte between 1 and 31),
  activo boolean not null default true,
  notas text,
  created_at timestamptz default now(),
  check (vigente_hasta is null or vigente_hasta >= vigente_desde)
);
create index if not exists contratos_cliente_idx on contratos (cliente_id);

alter table contratos enable row level security;

drop policy if exists "empleados ven contratos" on contratos;
create policy "empleados ven contratos" on contratos for select using (es_empleado());
drop policy if exists "admin gestiona contratos" on contratos;
create policy "admin gestiona contratos" on contratos for all using (es_admin()) with check (es_admin());
drop policy if exists "cliente ve sus contratos" on contratos;
create policy "cliente ve sus contratos" on contratos for select using (cliente_id = mi_cliente());

-- 3) Solicitudes: origen y contrato.
alter table solicitudes
  add column if not exists contrato_id bigint references contratos(id),
  add column if not exists origen text not null default 'cliente' check (origen in ('cliente', 'contrato', 'interno'));
create index if not exists solicitudes_contrato_idx on solicitudes (contrato_id);

-- 4) Servicios: ya no nacen necesariamente de una factura.
alter table servicios alter column factura_id drop not null;

alter table servicios
  add column if not exists cliente_id bigint references clientes(id),
  add column if not exists solicitud_id bigint references solicitudes(id),
  add column if not exists contrato_id bigint references contratos(id),
  add column if not exists periodo date,
  add column if not exists condicion text not null default 'factura' check (condicion in ('factura', 'contrato', 'sin_documento'));

update servicios s
   set cliente_id = so.cliente_id,
       solicitud_id = coalesce(s.solicitud_id, f.solicitud_id)
  from facturas f
  join solicitudes so on so.id = f.solicitud_id
 where f.id = s.factura_id
   and (s.cliente_id is null or s.solicitud_id is null);

do $$
begin
  if exists (select 1 from servicios where cliente_id is null) then
    raise exception 'Hay servicios sin cliente después del relleno; revísalos antes de continuar.';
  end if;
end $$;
alter table servicios alter column cliente_id set not null;

-- 'factura' exige factura_id; 'contrato' exige contrato y período (primer día del mes).
-- Un servicio 'sin_documento' conserva esa condición aunque luego se documente (queda el rastro de la excepción);
-- "por documentar" es sin_documento con factura_id nulo.
alter table servicios drop constraint if exists servicios_condicion_chk;
alter table servicios add constraint servicios_condicion_chk check (
  (condicion <> 'factura' or factura_id is not null)
  and (condicion <> 'contrato' or (contrato_id is not null and periodo is not null))
  and (periodo is null or extract(day from periodo) = 1)
);

-- Un servicio por contrato, sede y mes (sede nula = contrato sin sede fija).
create unique index if not exists servicios_contrato_periodo_uk
  on servicios (contrato_id, coalesce(sede_id, 0), periodo)
  where contrato_id is not null;
create index if not exists servicios_cliente_idx on servicios (cliente_id);
create index if not exists servicios_solicitud_idx on servicios (solicitud_id);

-- 5) Autorización de servicios sin documento (solo empleados: el cliente no ve el motivo).
create table if not exists servicio_autorizaciones (
  servicio_id bigint primary key references servicios(id) on delete cascade,
  motivo text not null check (length(trim(motivo)) >= 5),
  autorizado_por uuid not null references perfiles(id),
  autorizado_at timestamptz not null default now()
);
alter table servicio_autorizaciones enable row level security;
drop policy if exists "empleados ven autorizaciones" on servicio_autorizaciones;
create policy "empleados ven autorizaciones" on servicio_autorizaciones for select using (es_empleado());
drop policy if exists "gestores escriben autorizaciones" on servicio_autorizaciones;
create policy "gestores escriben autorizaciones" on servicio_autorizaciones for all using (es_gestor()) with check (es_gestor());

-- Todo servicio sin_documento debe tener su autorización al terminar la transacción.
create or replace function exigir_autorizacion_servicio()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.condicion = 'sin_documento'
     and not exists (select 1 from servicio_autorizaciones where servicio_id = new.id) then
    raise exception 'Un servicio sin documento requiere una autorización registrada';
  end if;
  return null;
end;
$$;

drop trigger if exists trg_exigir_autorizacion on servicios;
create constraint trigger trg_exigir_autorizacion
  after insert or update of condicion on servicios
  deferrable initially deferred
  for each row execute function exigir_autorizacion_servicio();

-- 6) Visitas: factura en la que se cobraron.
alter table servicio_visitas add column if not exists factura_id bigint references facturas(id) on delete set null;
create index if not exists servicio_visitas_factura_idx on servicio_visitas (factura_id);

-- 6b) Facturas: pueden no tener solicitud (facturación de contrato).
alter table facturas alter column solicitud_id drop not null;

alter table facturas
  add column if not exists cliente_id bigint references clientes(id),
  add column if not exists contrato_id bigint references contratos(id),
  add column if not exists periodo_desde date,
  add column if not exists periodo_hasta date;

update facturas f set cliente_id = so.cliente_id
  from solicitudes so
 where so.id = f.solicitud_id and f.cliente_id is null;

do $$
begin
  if exists (select 1 from facturas where cliente_id is null) then
    raise exception 'Hay facturas sin cliente después del relleno; revísalas antes de continuar.';
  end if;
end $$;
alter table facturas alter column cliente_id set not null;

alter table facturas drop constraint if exists facturas_origen_chk;
alter table facturas add constraint facturas_origen_chk check (
  (solicitud_id is not null or contrato_id is not null)
  and (periodo_desde is null or periodo_hasta is null or periodo_hasta >= periodo_desde)
);

-- No facturar dos veces el mismo período de un contrato.
create unique index if not exists facturas_contrato_periodo_uk
  on facturas (contrato_id, periodo_desde, periodo_hasta)
  where contrato_id is not null and estado <> 'anulada';
create index if not exists facturas_cliente_idx on facturas (cliente_id);
create index if not exists facturas_contrato_idx on facturas (contrato_id);

-- Excepción «factura sin cotización»: solo empleados (el cliente no ve el motivo).
create table if not exists factura_excepciones (
  factura_id bigint primary key references facturas(id) on delete cascade,
  sin_cotizacion_motivo text not null check (length(trim(sin_cotizacion_motivo)) >= 5),
  registrado_por uuid not null default auth.uid() references perfiles(id),
  registrado_at timestamptz not null default now()
);
alter table factura_excepciones enable row level security;
drop policy if exists "empleados ven excepciones" on factura_excepciones;
create policy "empleados ven excepciones" on factura_excepciones for select using (es_empleado());
drop policy if exists "admin escribe excepciones" on factura_excepciones;
create policy "admin escribe excepciones" on factura_excepciones for all using (es_admin()) with check (es_admin());

-- 7) Triggers de compatibilidad e integridad: completan cliente_id y validan que coincida con la solicitud, el contrato y la factura.
create or replace function completar_cliente_factura()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  cli_sol bigint;
  cli_con bigint;
begin
  if new.solicitud_id is not null then select cliente_id into cli_sol from solicitudes where id = new.solicitud_id; end if;
  if new.contrato_id is not null then select cliente_id into cli_con from contratos where id = new.contrato_id; end if;
  if new.cliente_id is null then new.cliente_id := coalesce(cli_sol, cli_con); end if;
  if (cli_sol is not null and cli_sol <> new.cliente_id) or (cli_con is not null and cli_con <> new.cliente_id) then
    raise exception 'El cliente no coincide con la solicitud o el contrato' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_completar_cliente_factura on facturas;
create trigger trg_completar_cliente_factura
  before insert or update of cliente_id, solicitud_id, contrato_id on facturas
  for each row execute function completar_cliente_factura();

create or replace function completar_cliente_servicio()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  fac record;
  cli_sol bigint;
  cli_con bigint;
begin
  if new.factura_id is not null then
    select cliente_id, solicitud_id into fac from facturas where id = new.factura_id;
    if new.solicitud_id is null then new.solicitud_id := fac.solicitud_id; end if;
  end if;
  if new.solicitud_id is not null then select cliente_id into cli_sol from solicitudes where id = new.solicitud_id; end if;
  if new.contrato_id is not null then select cliente_id into cli_con from contratos where id = new.contrato_id; end if;
  if new.cliente_id is null then new.cliente_id := coalesce(fac.cliente_id, cli_sol, cli_con); end if;
  if (fac.cliente_id is not null and fac.cliente_id <> new.cliente_id)
     or (cli_sol is not null and cli_sol <> new.cliente_id)
     or (cli_con is not null and cli_con <> new.cliente_id) then
    raise exception 'El cliente no coincide con la factura, la solicitud o el contrato' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_completar_cliente_servicio on servicios;
create trigger trg_completar_cliente_servicio
  before insert or update of cliente_id, factura_id, solicitud_id, contrato_id on servicios
  for each row execute function completar_cliente_servicio();

create or replace function validar_solicitud_contrato()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.contrato_id is not null
     and not exists (select 1 from contratos where id = new.contrato_id and cliente_id = new.cliente_id) then
    raise exception 'El contrato no pertenece al cliente de la solicitud' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_validar_solicitud_contrato on solicitudes;
create trigger trg_validar_solicitud_contrato
  before insert or update of contrato_id, cliente_id on solicitudes
  for each row execute function validar_solicitud_contrato();

-- Al anular una factura se liberan sus visitas para poder volver a facturarlas.
create or replace function liberar_visitas_factura()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.estado = 'anulada' and old.estado <> 'anulada' then
    update servicio_visitas set factura_id = null where factura_id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_liberar_visitas_factura on facturas;
create trigger trg_liberar_visitas_factura
  after update of estado on facturas
  for each row execute function liberar_visitas_factura();
