-- Etapa 5: permite que un cliente lea los nombres del personal de SUS servicios (no ve la tabla perfiles completa).
-- Empleados: cualquier servicio. Clientes: solo servicios de su empresa con factura no borrador.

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
        join facturas f on f.id = s.factura_id
        join solicitudes so on so.id = f.solicitud_id
        where s.id = p_servicio
          and so.cliente_id = mi_cliente()
          and f.estado <> 'borrador'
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
