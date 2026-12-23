-- Corrige el error «record "ins" is not assigned yet» al crear una cotización (o una factura) sin solicitud o
-- inspección: los triggers leían campos de variables `record` que nunca se asignaban. Se reemplazan por
-- variables escalares (null cuando no hay origen). Se puede ejecutar más de una vez.
-- Ejecutar en el SQL Editor de Supabase.

begin;

create or replace function completar_origen_cotizacion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  cli_sol bigint;
  sede_sol bigint;
  cli_ins bigint;
  sede_ins bigint;
begin
  if new.solicitud_id is not null then
    select cliente_id, sede_id into cli_sol, sede_sol from solicitudes where id = new.solicitud_id;
  end if;
  if new.inspeccion_id is not null then
    select cliente_id, sede_id into cli_ins, sede_ins from inspecciones where id = new.inspeccion_id;
  end if;

  if new.cliente_id is null then
    new.cliente_id := coalesce(cli_sol, cli_ins);
    if new.sede_id is null then new.sede_id := coalesce(sede_sol, sede_ins); end if;
  end if;
  if new.cliente_id is null then
    raise exception 'Indica el cliente de la cotización' using errcode = 'P0001';
  end if;
  if (cli_sol is not null and cli_sol <> new.cliente_id)
     or (cli_ins is not null and cli_ins <> new.cliente_id) then
    raise exception 'La solicitud o la inspección no pertenecen al cliente de la cotización' using errcode = 'P0001';
  end if;
  if new.sede_id is not null
     and not exists (select 1 from sedes where id = new.sede_id and cliente_id = new.cliente_id) then
    raise exception 'La sede no pertenece al cliente' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create or replace function completar_cliente_factura()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  cli_sol bigint;
  sede_sol bigint;
  cli_cot bigint;
  sede_cot bigint;
  cli_con bigint;
begin
  if new.solicitud_id is not null then
    select cliente_id, sede_id into cli_sol, sede_sol from solicitudes where id = new.solicitud_id;
  end if;
  if new.cotizacion_id is not null then
    select cliente_id, sede_id into cli_cot, sede_cot from cotizaciones where id = new.cotizacion_id;
  end if;
  if new.contrato_id is not null then
    select cliente_id into cli_con from contratos where id = new.contrato_id;
  end if;

  if new.cliente_id is null then
    new.cliente_id := coalesce(cli_sol, cli_cot, cli_con);
    if new.sede_id is null then new.sede_id := coalesce(sede_sol, sede_cot); end if;
  end if;
  if new.cliente_id is null then
    raise exception 'Indica el cliente de la factura' using errcode = 'P0001';
  end if;
  if (cli_sol is not null and cli_sol <> new.cliente_id)
     or (cli_cot is not null and cli_cot <> new.cliente_id)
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

commit;
