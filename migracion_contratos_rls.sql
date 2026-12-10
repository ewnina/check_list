-- Contratos, servicios sin cotización/factura y facturación mensual.  PARTE 2 de 2: función, vistas, RLS y Agenda.
-- Ejecútala DESPUÉS de migracion_contratos.sql. Se puede ejecutar más de una vez.

-- 1) Servicio autorizado sin cotización ni factura: servicio + autorización en una sola transacción.
create or replace function iniciar_servicio_autorizado(p_solicitud bigint, p_motivo text)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  so solicitudes%rowtype;
  motivo text := trim(coalesce(p_motivo, ''));
  nuevo bigint;
begin
  if not es_gestor() then
    raise exception 'Solo un administrador o supervisor puede autorizar un servicio' using errcode = 'P0001';
  end if;
  if length(motivo) < 5 then
    raise exception 'Escribe el motivo de la autorización (mínimo 5 caracteres)' using errcode = 'P0001';
  end if;

  select * into so from solicitudes where id = p_solicitud for update;
  if not found then
    raise exception 'Solicitud no encontrada' using errcode = 'P0001';
  end if;

  select id into nuevo from servicios where solicitud_id = so.id limit 1;
  if found then
    return nuevo;
  end if;
  if so.estado <> 'evaluada' then
    raise exception 'La solicitud debe estar en estado Evaluada para iniciar el servicio con autorización' using errcode = 'P0001';
  end if;

  insert into servicios (cliente_id, solicitud_id, sede_id, frecuencia, condicion)
  values (so.cliente_id, so.id, so.sede_id, so.frecuencia, 'sin_documento')
  returning id into nuevo;

  insert into servicio_autorizaciones (servicio_id, motivo, autorizado_por) values (nuevo, motivo, auth.uid());
  update solicitudes set estado = 'en_servicio' where id = so.id;
  return nuevo;
end;
$$;

revoke all on function iniciar_servicio_autorizado(bigint, text) from public, anon;
grant execute on function iniciar_servicio_autorizado(bigint, text) to authenticated;

-- 2) Vistas (solo empleados: el cliente no las ve aunque consulte la API).
create or replace view servicios_por_documentar with (security_invoker = true) as
select s.id as servicio_id,
       s.cliente_id,
       c.nombre as cliente,
       s.sede_id,
       se.nombre as sede,
       s.solicitud_id,
       s.estado,
       a.autorizado_at,
       a.motivo,
       (current_date - (a.autorizado_at at time zone 'America/Santo_Domingo')::date) as dias
  from servicios s
  join clientes c on c.id = s.cliente_id
  left join sedes se on se.id = s.sede_id
  left join servicio_autorizaciones a on a.servicio_id = s.id
 where s.condicion = 'sin_documento'
   and s.factura_id is null
   and es_empleado();

create or replace view visitas_por_facturar with (security_invoker = true) as
select v.id as visita_id,
       v.fecha,
       v.turno,
       v.servicio_id,
       s.condicion,
       s.cliente_id,
       c.nombre as cliente,
       s.contrato_id,
       ct.nombre as contrato,
       s.sede_id,
       se.nombre as sede
  from servicio_visitas v
  join servicios s on s.id = v.servicio_id
  join clientes c on c.id = s.cliente_id
  left join contratos ct on ct.id = s.contrato_id
  left join sedes se on se.id = s.sede_id
 where v.factura_id is null
   and v.estado = 'realizada'
   and (s.condicion = 'contrato' or (s.condicion = 'sin_documento' and s.factura_id is null))
   and es_empleado();

-- 3) RLS del cliente: ahora por cliente_id (servicios y facturas ya no dependen de una solicitud).
-- Se conservan las políticas "empleados todo"; las demás de estas tablas se eliminan y se vuelven a crear.
do $$
declare p record;
begin
  for p in
    select tablename, policyname from pg_policies
     where schemaname = 'public'
       and tablename in ('servicios', 'servicio_visitas', 'hallazgos', 'hallazgo_fotos', 'aplicaciones', 'facturas', 'factura_lineas')
       and policyname <> 'empleados todo'
  loop
    execute format('drop policy %I on %I', p.policyname, p.tablename);
  end loop;
end $$;

create policy "cliente ve sus facturas" on facturas
  for select using (cliente_id = mi_cliente() and estado <> 'borrador');

create policy "cliente ve lineas de sus facturas" on factura_lineas
  for select using (exists (select 1 from facturas f where f.id = factura_lineas.factura_id));

-- Servicios terminados de su empresa, o cuya factura ya puede ver (comportamiento anterior).
create policy "cliente ve sus servicios" on servicios
  for select using (
    cliente_id = mi_cliente()
    and (
      estado = 'terminado'
      or exists (select 1 from facturas f where f.id = servicios.factura_id and f.estado <> 'borrador')
    )
  );

create policy "cliente ve visitas de sus servicios" on servicio_visitas
  for select using (exists (select 1 from servicios s where s.id = servicio_visitas.servicio_id));

create policy "cliente ve aplicaciones de sus servicios" on aplicaciones
  for select using (exists (select 1 from servicio_visitas v where v.id = aplicaciones.visita_id));

create policy "cliente ve hallazgos de sus servicios" on hallazgos
  for select using (exists (select 1 from servicio_visitas v where v.id = hallazgos.visita_id));

create policy "cliente ve fotos de sus servicios" on hallazgo_fotos
  for select using (exists (select 1 from hallazgos h where h.id = hallazgo_fotos.hallazgo_id));

-- 4) nombres_servicio(): misma visibilidad que la política de servicios.
create or replace function nombres_servicio(p_servicio bigint)
returns table (perfil_id uuid, nombre text)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.nombre
  from perfiles p
  where (
      es_empleado()
      or exists (
        select 1
        from servicios s
        where s.id = p_servicio
          and s.cliente_id = mi_cliente()
          and (
            s.estado = 'terminado'
            or exists (select 1 from facturas f where f.id = s.factura_id and f.estado <> 'borrador')
          )
      )
    )
    and p.id in (
      select sp.perfil_id from servicio_personal sp where sp.servicio_id = p_servicio
      union
      select h.supervisor_id
      from hallazgos h
      join servicio_visitas v on v.id = h.visita_id
      where v.servicio_id = p_servicio and h.supervisor_id is not null
    );
$$;

revoke execute on function nombres_servicio(bigint) from public, anon;
grant execute on function nombres_servicio(bigint) to authenticated;

-- 5) Agenda (solo si ya se ejecutó migracion_agenda.sql): programaciones de contrato.
do $$
begin
  if to_regclass('public.programaciones') is not null then
    alter table programaciones alter column servicio_id drop not null;
    alter table programaciones add column if not exists contrato_id bigint references contratos(id);
    alter table programaciones drop constraint if exists programaciones_destino_chk;
    alter table programaciones add constraint programaciones_destino_chk check (servicio_id is not null or contrato_id is not null);
  end if;
end $$;

-- 5b) Agenda: la etiqueta del cliente en los conflictos ya no pasa por facturas → solicitudes.
do $$
begin
  if to_regprocedure('public.hay_conflicto_agenda(date,time without time zone,time without time zone,text,boolean,bigint,bigint)') is not null then
    execute $fn$
      create or replace function hay_conflicto_agenda(
        p_fecha date, p_inicio time, p_fin time, p_equipo text, p_es_reunion boolean,
        p_ignorar_visita bigint default null, p_ignorar_actividad bigint default null
      )
      returns text
      language plpgsql
      security definer
      set search_path = public
      as $body$
      declare
        fin_nuevo time := fin_efectivo(p_inicio, p_fin);
        r record;
        choca boolean;
      begin
        if p_inicio is null then
          return null;
        end if;
        if auth.uid() is not null and not es_empleado() then
          raise exception 'No autorizado' using errcode = '42501';
        end if;

        for r in
          select v.hora_inicio as ini,
                 fin_efectivo(v.hora_inicio, v.hora_fin) as fin,
                 v.equipo,
                 false as es_reunion,
                 coalesce(c.nombre, 'un servicio') as etiqueta
            from servicio_visitas v
            left join servicios s on s.id = v.servicio_id
            left join clientes c on c.id = s.cliente_id
           where v.fecha = p_fecha
             and v.estado <> 'cancelada'
             and v.hora_inicio is not null
             and v.id is distinct from p_ignorar_visita
          union all
          select a.hora_inicio,
                 fin_efectivo(a.hora_inicio, a.hora_fin),
                 a.equipo,
                 a.tipo = 'reunion',
                 a.titulo
            from actividades a
           where a.fecha = p_fecha
             and a.estado <> 'cancelada'
             and a.hora_inicio is not null
             and a.id is distinct from p_ignorar_actividad
        loop
          if not (p_inicio < r.fin and r.ini < fin_nuevo) then
            continue;
          end if;

          if p_es_reunion and r.es_reunion then
            choca := true;
          elsif p_es_reunion or r.es_reunion then
            choca := false;
          else
            choca := p_equipo = 'completo' or r.equipo = 'completo' or p_equipo = r.equipo;
          end if;

          if choca then
            return format(
              'El %s %s ya está ocupado de %s a %s con %s',
              to_char(p_fecha, 'DD-MM-YYYY'),
              case when r.es_reunion then 'hay una reunión' else
                case r.equipo when 'a' then 'el Equipo A' when 'b' then 'el Equipo B' else 'el equipo completo' end
              end,
              agenda_hora_texto(r.ini),
              agenda_hora_texto(r.fin),
              r.etiqueta
            );
          end if;
        end loop;

        return null;
      end;
      $body$
    $fn$;
  end if;
end $$;
