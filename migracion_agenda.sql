-- Módulo Agenda: programaciones, actividades internas, equipos, horarios y detección de conflictos.
-- Reutiliza servicios, servicio_visitas, servicio_personal y perfiles. Se puede ejecutar más de una vez.

-- 0) Quién gestiona la agenda (crea, edita y elimina): administradores y supervisores.
create or replace function es_gestor()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from perfiles where id = auth.uid() and rol in ('admin', 'supervisor'));
$$;

-- 1) Perfiles: equipo habitual (solo informativo, ayuda a elegir personal).
alter table perfiles
  add column if not exists equipo_habitual text
  check (equipo_habitual in ('completo', 'a', 'b'));

-- 2) Programaciones: el patrón de repetición vive aquí; cada ocurrencia es una fila de servicio_visitas.
create table if not exists programaciones (
  id bigint generated always as identity primary key,
  servicio_id bigint not null references servicios(id) on delete cascade,
  regla jsonb not null,
  hora_inicio time,
  hora_fin time,
  turno turno not null default 'dia',
  equipo text not null default 'completo' check (equipo in ('completo', 'a', 'b')),
  vigente_desde date not null,
  vigente_hasta date,
  activa boolean not null default true,
  generada_hasta date,
  created_at timestamptz default now(),
  check (vigente_hasta is null or vigente_hasta >= vigente_desde),
  check (hora_inicio is null or hora_fin is null or hora_fin > hora_inicio)
);

-- 3) servicio_visitas: horario, equipo, estado y enlace a su programación.
--    Las visitas que ya existen se registraron cuando ocurrieron: quedan 'realizada'.
--    Luego el valor por defecto pasa a 'programada' para las que se agenden hacia adelante.
alter table servicio_visitas
  add column if not exists hora_inicio time,
  add column if not exists hora_fin time,
  add column if not exists equipo text not null default 'completo'
    check (equipo in ('completo', 'a', 'b')),
  add column if not exists estado text not null default 'realizada'
    check (estado in ('programada', 'realizada', 'reprogramada', 'cancelada')),
  add column if not exists programacion_id bigint references programaciones(id) on delete set null;

alter table servicio_visitas alter column estado set default 'programada';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'servicio_visitas_horas_chk') then
    alter table servicio_visitas
      add constraint servicio_visitas_horas_chk
      check (hora_inicio is null or hora_fin is null or hora_fin > hora_inicio);
  end if;
end $$;

-- 4) Actividades internas (reuniones, capacitaciones, mantenimiento...).
create table if not exists actividades (
  id bigint generated always as identity primary key,
  titulo text not null,
  tipo text not null check (tipo in ('reunion', 'capacitacion', 'mantenimiento', 'otro')),
  fecha date not null,
  hora_inicio time,
  hora_fin time,
  equipo text not null default 'completo' check (equipo in ('completo', 'a', 'b')),
  estado text not null default 'programada'
    check (estado in ('programada', 'realizada', 'reprogramada', 'cancelada')),
  notas text,
  serie_id uuid,
  regla_recurrencia jsonb,
  creada_por uuid default auth.uid() references perfiles(id) on delete set null,
  created_at timestamptz default now(),
  check (hora_inicio is null or hora_fin is null or hora_fin > hora_inicio)
);

create table if not exists actividad_personal (
  actividad_id bigint not null references actividades(id) on delete cascade,
  perfil_id uuid not null references perfiles(id) on delete cascade,
  primary key (actividad_id, perfil_id)
);

-- 5) Índices.
create index if not exists servicio_visitas_fecha_idx on servicio_visitas (fecha);
create index if not exists servicio_visitas_programacion_idx on servicio_visitas (programacion_id);
create index if not exists actividades_fecha_idx on actividades (fecha);
create index if not exists actividades_serie_idx on actividades (serie_id);
create index if not exists programaciones_servicio_idx on programaciones (servicio_id);

-- 6) Conflictos de agenda.
-- Hora de fin efectiva: sin fin (o fin inválido) se asume 1 hora.
create or replace function fin_efectivo(p_inicio time, p_fin time)
returns time
language sql
immutable
as $$
  select case
    when p_inicio is null then null
    when p_fin is not null and p_fin > p_inicio then p_fin
    when p_inicio < time '23:00' then p_inicio + interval '1 hour'
    else time '23:59:59'
  end;
$$;

create or replace function agenda_hora_texto(p_hora time)
returns text
language sql
immutable
as $$
  select to_char(timestamp '2000-01-01' + p_hora, 'FMHH12:MI')
         || case when p_hora < time '12:00' then ' a. m.' else ' p. m.' end;
$$;

-- Devuelve el mensaje del primer conflicto, o null si no hay.
-- Reglas: el equipo "completo" bloquea todo lo que no sea reunión; A y B pueden coincidir;
-- un mismo equipo no se solapa; las reuniones no se solapan entre sí pero sí con eventos operativos.
create or replace function hay_conflicto_agenda(
  p_fecha date,
  p_inicio time,
  p_fin time,
  p_equipo text,
  p_es_reunion boolean,
  p_ignorar_visita bigint default null,
  p_ignorar_actividad bigint default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  fin_nuevo time := fin_efectivo(p_inicio, p_fin);
  r record;
  choca boolean;
begin
  if p_inicio is null then
    return null;
  end if;
  -- El mensaje incluye nombres de clientes: solo empleados (auth.uid() es null en el SQL Editor).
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
      left join facturas f on f.id = s.factura_id
      left join solicitudes so on so.id = f.solicitud_id
      left join clientes c on c.id = so.cliente_id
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
$$;

-- Triggers: red de seguridad. El bloqueo por fecha evita que dos inserciones simultáneas pasen ambas la validación.
create or replace function validar_conflicto_visita()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  mensaje text;
begin
  if new.estado = 'cancelada' or new.hora_inicio is null then
    return new;
  end if;
  if tg_op = 'UPDATE'
     and new.fecha = old.fecha
     and new.hora_inicio is not distinct from old.hora_inicio
     and new.hora_fin is not distinct from old.hora_fin
     and new.equipo = old.equipo
     and old.estado <> 'cancelada' then
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtext('agenda:' || new.fecha::text));
  mensaje := hay_conflicto_agenda(
    new.fecha, new.hora_inicio, new.hora_fin, new.equipo, false,
    case when tg_op = 'UPDATE' then new.id else null end, null
  );
  if mensaje is not null then
    raise exception '%', mensaje using errcode = 'AG001';
  end if;
  return new;
end;
$$;

create or replace function validar_conflicto_actividad()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  mensaje text;
begin
  if new.estado = 'cancelada' or new.hora_inicio is null then
    return new;
  end if;
  if tg_op = 'UPDATE'
     and new.fecha = old.fecha
     and new.hora_inicio is not distinct from old.hora_inicio
     and new.hora_fin is not distinct from old.hora_fin
     and new.equipo = old.equipo
     and new.tipo = old.tipo
     and old.estado <> 'cancelada' then
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtext('agenda:' || new.fecha::text));
  mensaje := hay_conflicto_agenda(
    new.fecha, new.hora_inicio, new.hora_fin, new.equipo, new.tipo = 'reunion',
    null, case when tg_op = 'UPDATE' then new.id else null end
  );
  if mensaje is not null then
    raise exception '%', mensaje using errcode = 'AG001';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_conflicto_visita on servicio_visitas;
create trigger trg_conflicto_visita
  before insert or update on servicio_visitas
  for each row execute function validar_conflicto_visita();

drop trigger if exists trg_conflicto_actividad on actividades;
create trigger trg_conflicto_actividad
  before insert or update on actividades
  for each row execute function validar_conflicto_actividad();

-- 7) RLS: los empleados ven todo; solo administradores y supervisores escriben. Los clientes no ven nada de esto.
alter table programaciones enable row level security;
alter table actividades enable row level security;
alter table actividad_personal enable row level security;

drop policy if exists "empleados ven programaciones" on programaciones;
create policy "empleados ven programaciones" on programaciones
  for select using (es_empleado());
drop policy if exists "gestores escriben programaciones" on programaciones;
create policy "gestores escriben programaciones" on programaciones
  for all using (es_gestor()) with check (es_gestor());

drop policy if exists "empleados ven actividades" on actividades;
create policy "empleados ven actividades" on actividades
  for select using (es_empleado());
drop policy if exists "gestores escriben actividades" on actividades;
create policy "gestores escriben actividades" on actividades
  for all using (es_gestor()) with check (es_gestor());

drop policy if exists "empleados ven actividad_personal" on actividad_personal;
create policy "empleados ven actividad_personal" on actividad_personal
  for select using (es_empleado());
drop policy if exists "gestores escriben actividad_personal" on actividad_personal;
create policy "gestores escriben actividad_personal" on actividad_personal
  for all using (es_gestor()) with check (es_gestor());

-- 8) Turnos de noche por persona en un período (el personal se toma de servicio_personal, por servicio).
--    Administradores y supervisores ven a todos; un técnico solo se ve a sí mismo.
create or replace function turnos_noche_periodo(p_desde date, p_hasta date)
returns table (perfil_id uuid, nombre text, turnos bigint, fechas date[])
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not es_empleado() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  return query
    select p.id,
           p.nombre,
           count(distinct v.id),
           array_agg(distinct v.fecha order by v.fecha)
      from servicio_visitas v
      join servicio_personal sp on sp.servicio_id = v.servicio_id
      join perfiles p on p.id = sp.perfil_id
     where v.turno = 'noche'
       and v.estado = 'realizada'
       and v.fecha between p_desde and p_hasta
       and (es_gestor() or p.id = auth.uid())
     group by p.id, p.nombre
     order by p.nombre;
end;
$$;

revoke all on function turnos_noche_periodo(date, date) from public;
grant execute on function turnos_noche_periodo(date, date) to authenticated;
revoke all on function hay_conflicto_agenda(date, time, time, text, boolean, bigint, bigint) from public;
grant execute on function hay_conflicto_agenda(date, time, time, text, boolean, bigint, bigint) to authenticated;
