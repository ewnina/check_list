-- Cada usuario puede editar su propio perfil (nombre y teléfono).
-- El trigger trg_proteger_cambio_rol (migracion_perfiles_rol.sql) sigue impidiendo
-- que un no-admin cambie su rol o su empresa (cliente_id).
drop policy if exists "usuario edita su perfil" on perfiles;
create policy "usuario edita su perfil" on perfiles
  for update
  using (id = auth.uid())
  with check (id = auth.uid());
