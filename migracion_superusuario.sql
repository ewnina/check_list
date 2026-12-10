-- Creación de usuarios en entorno controlado: solo se pueden registrar correos invitados por un superusuario.
-- El superusuario es un administrador (rol 'admin') con la marca es_superusuario = true.

alter table perfiles
  add column if not exists es_superusuario boolean not null default false;

create or replace function es_superusuario()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from perfiles where id = auth.uid() and rol = 'admin' and es_superusuario);
$$;

-- Invitaciones: correo autorizado + rol y empresa con que entrará.
create table if not exists invitaciones (
  id bigint generated always as identity primary key,
  email text not null,
  nombre text,
  rol rol_usuario not null default 'cliente',
  cliente_id bigint references clientes(id),
  creada_por uuid references auth.users(id) on delete set null,
  usada_at timestamptz,
  created_at timestamptz default now(),
  check (rol <> 'cliente' or cliente_id is not null),
  check (email = lower(trim(email)))
);

create unique index if not exists invitaciones_email_idx on invitaciones (email);

alter table invitaciones enable row level security;

drop policy if exists "superusuario gestiona invitaciones" on invitaciones;
create policy "superusuario gestiona invitaciones" on invitaciones
  for all
  using (es_superusuario())
  with check (es_superusuario());

-- Bloquea el registro de correos sin invitación pendiente.
create or replace function validar_invitacion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from invitaciones where email = lower(trim(new.email)) and usada_at is null
  ) then
    raise exception 'Correo no autorizado: solicita una invitación al superusuario';
  end if;
  return new;
end;
$$;

drop trigger if exists antes_de_crear_usuario on auth.users;
create trigger antes_de_crear_usuario
  before insert on auth.users
  for each row execute function validar_invitacion();

-- El perfil toma rol, empresa y nombre de la invitación.
create or replace function crear_perfil()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  inv invitaciones%rowtype;
begin
  select * into inv from invitaciones where email = lower(trim(new.email)) and usada_at is null;

  insert into perfiles (id, nombre, rol, cliente_id)
  values (
    new.id,
    coalesce(nullif(inv.nombre, ''), new.email),
    coalesce(inv.rol, 'cliente'),
    inv.cliente_id
  )
  on conflict (id) do nothing;

  if inv.id is not null then
    update invitaciones set usada_at = now() where id = inv.id;
  end if;
  return new;
end;
$$;

-- Solo un superusuario puede cambiar la marca es_superusuario; el rol y la empresa siguen siendo del admin.
create or replace function proteger_cambio_rol()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- auth.uid() es null desde el SQL Editor de Supabase: se permite.
  if auth.uid() is not null then
    if new.es_superusuario is distinct from old.es_superusuario and not es_superusuario() then
      raise exception 'Solo un superusuario puede asignar o quitar el rol de superusuario';
    end if;
    if (new.rol is distinct from old.rol or new.cliente_id is distinct from old.cliente_id) and not es_admin() then
      raise exception 'Solo un administrador puede cambiar el rol o la empresa de un usuario';
    end if;
  end if;
  return new;
end;
$$;

-- Superusuario inicial. Si la cuenta aún no existe, queda invitada como admin y hay que volver a ejecutar el update.
insert into invitaciones (email, nombre, rol)
select 'edernina@gmail.com', 'Eder Nina', 'admin'
where not exists (select 1 from auth.users where email = 'edernina@gmail.com')
on conflict (email) do nothing;

update perfiles
   set rol = 'admin', es_superusuario = true
 where id = (select id from auth.users where email = 'edernina@gmail.com');
