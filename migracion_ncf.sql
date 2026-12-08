-- 1) Número interno de factura con formato FC-0000001 (las facturas ya creadas conservan su número).
create or replace function siguiente_numero_factura()
returns text
language sql
security definer
set search_path = public
as $$
  select 'FC-' || lpad(nextval('factura_numero_seq')::text, 7, '0');
$$;

-- 2) Cliente: si exige NCF y de qué tipo por defecto.
alter table clientes
  add column if not exists requiere_ncf boolean not null default false,
  add column if not exists tipo_ncf text not null default 'B01';

-- 3) Factura: tipo de comprobante elegido, NCF asignado y vencimiento de la secuencia.
alter table facturas
  add column if not exists ncf_tipo text,
  add column if not exists ncf text unique,
  add column if not exists ncf_vence date;

-- 4) Secuencias de NCF autorizadas por la DGII.
create table if not exists ncf_secuencias (
  id bigint generated always as identity primary key,
  tipo text not null check (tipo ~ '^B(01|02|03|04|11|12|13|14|15|16|17)$'),
  desde bigint not null check (desde >= 1),
  hasta bigint not null check (hasta <= 99999999),
  siguiente bigint not null,
  vence date not null,
  activa boolean not null default true,
  created_at timestamptz default now(),
  check (hasta >= desde),
  check (siguiente >= desde and siguiente <= hasta + 1)
);

alter table ncf_secuencias enable row level security;

drop policy if exists "admin todo" on ncf_secuencias;
create policy "admin todo" on ncf_secuencias
  for all
  using (es_admin())
  with check (es_admin());

-- 5) Asigna el siguiente NCF a una factura de forma atómica (idempotente: si ya tiene NCF lo devuelve).
create or replace function asignar_ncf(p_factura bigint)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  f record;
  sec record;
  n text;
begin
  if not es_admin() then
    raise exception 'Solo un administrador puede asignar NCF';
  end if;

  select id, ncf, ncf_tipo into f from facturas where id = p_factura for update;
  if not found then
    raise exception 'Factura no encontrada';
  end if;
  if f.ncf is not null then
    return f.ncf;
  end if;
  if f.ncf_tipo is null then
    return null;
  end if;

  select * into sec
  from ncf_secuencias
  where tipo = f.ncf_tipo and activa and vence >= current_date and siguiente <= hasta
  order by vence, desde
  limit 1
  for update;
  if not found then
    raise exception 'No hay una secuencia de NCF % vigente con números disponibles', f.ncf_tipo;
  end if;

  n := sec.tipo || lpad(sec.siguiente::text, 8, '0');
  update ncf_secuencias set siguiente = siguiente + 1 where id = sec.id;
  update facturas set ncf = n, ncf_vence = sec.vence where id = p_factura;
  return n;
end;
$$;

revoke execute on function asignar_ncf(bigint) from public, anon;
grant execute on function asignar_ncf(bigint) to authenticated;
