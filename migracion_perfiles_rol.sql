-- Solo un administrador puede cambiar el rol o la empresa (cliente_id) de un perfil.
-- Sin esto, la política "empleados todo" permitiría que un supervisor o técnico se auto-promueva.

create or replace function es_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from perfiles where id = auth.uid() and rol = 'admin');
$$;

create or replace function proteger_cambio_rol()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- auth.uid() es null cuando se ejecuta desde el SQL Editor de Supabase: se permite.
  if (new.rol is distinct from old.rol or new.cliente_id is distinct from old.cliente_id)
     and auth.uid() is not null
     and not es_admin() then
    raise exception 'Solo un administrador puede cambiar el rol o la empresa de un usuario';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_proteger_cambio_rol on perfiles;
create trigger trg_proteger_cambio_rol
  before update on perfiles
  for each row execute function proteger_cambio_rol();
