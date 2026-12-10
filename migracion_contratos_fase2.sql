-- Contratos, Fase 2: servicio mensual de contrato y programaciones de contrato.
-- Ejecútala DESPUÉS de migracion_contratos.sql y migracion_contratos_rls.sql. Se puede ejecutar más de una vez.

-- 1) Programaciones de contrato: sede en la que se generan las visitas (contratos de todas las sedes).
do $$
begin
  if to_regclass('public.programaciones') is not null then
    alter table programaciones add column if not exists sede_id bigint references sedes(id);
  end if;
end $$;

-- 2) Devuelve (o crea) el servicio de un contrato para un mes y sede. Solo admin y supervisor.
create or replace function servicio_de_contrato(p_contrato bigint, p_sede bigint, p_periodo date)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  c contratos%rowtype;
  per date := (date_trunc('month', p_periodo))::date;
  fin_mes date := ((date_trunc('month', p_periodo)) + interval '1 month')::date - 1;
  sede bigint;
  serv servicios%rowtype;
begin
  if not es_gestor() then
    raise exception 'Solo un administrador o supervisor puede abrir el servicio del mes' using errcode = 'P0001';
  end if;

  select * into c from contratos where id = p_contrato;
  if not found then
    raise exception 'Contrato no encontrado' using errcode = 'P0001';
  end if;
  if not c.activo then
    raise exception 'El contrato no está activo' using errcode = 'P0001';
  end if;
  if per > coalesce(c.vigente_hasta, per) or fin_mes < c.vigente_desde then
    raise exception 'Ese mes queda fuera de la vigencia del contrato' using errcode = 'P0001';
  end if;

  if c.sede_id is not null and p_sede is not null and p_sede <> c.sede_id then
    raise exception 'La sede no corresponde a la del contrato' using errcode = 'P0001';
  end if;
  sede := coalesce(c.sede_id, p_sede);
  if sede is null then
    raise exception 'Elige la sede del servicio' using errcode = 'P0001';
  end if;
  if not exists (select 1 from sedes where id = sede and cliente_id = c.cliente_id) then
    raise exception 'La sede no pertenece al cliente del contrato' using errcode = 'P0001';
  end if;

  select * into serv from servicios
   where contrato_id = c.id and coalesce(sede_id, 0) = sede and periodo = per;
  if found then
    if serv.estado = 'terminado' then
      raise exception 'El servicio de ese mes ya está terminado' using errcode = 'P0001';
    end if;
    return serv.id;
  end if;

  begin
    insert into servicios (cliente_id, contrato_id, sede_id, periodo, condicion)
    values (c.cliente_id, c.id, sede, per, 'contrato')
    returning * into serv;
  exception when unique_violation then
    select * into serv from servicios
     where contrato_id = c.id and coalesce(sede_id, 0) = sede and periodo = per;
  end;
  return serv.id;
end;
$$;

revoke all on function servicio_de_contrato(bigint, bigint, date) from public, anon;
grant execute on function servicio_de_contrato(bigint, bigint, date) to authenticated;
