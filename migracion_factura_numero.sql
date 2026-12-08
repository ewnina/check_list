-- Etapa 3: numeración interna correlativa de facturas (FAC-0001, FAC-0002, ...)
create sequence if not exists factura_numero_seq;

create or replace function siguiente_numero_factura()
returns text
language sql
security definer
set search_path = public
as $$
  select 'FAC-' || lpad(nextval('factura_numero_seq')::text, 4, '0');
$$;

alter table facturas
  alter column numero set default siguiente_numero_factura();
