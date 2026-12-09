-- Certificado y ficha técnica del servicio.

-- 1) Las áreas se clasifican como interior o exterior (agrupan las filas del certificado).
alter table areas
  add column if not exists ubicacion text not null default 'interior'
  check (ubicacion in ('interior', 'exterior'));

-- 2) Antídoto de cada producto del catálogo.
alter table productos
  add column if not exists antidoto text;

-- 3) Plagas por categoría, como las usa el certificado.
insert into plagas (nombre, descripcion) values
  ('Rastreros', 'Cucarachas, hormigas y otros insectos rastreros'),
  ('Voladores', 'Moscas, mosquitos y otros insectos voladores')
on conflict (nombre) do nothing;

-- 4) Productos que aparecen en el certificado de referencia (sin dosis: las define la empresa).
insert into productos (nombre, ingrediente_activo, metodo, antidoto) values
  ('Betacyrin', 'Beta cipermetrina (insecticida en polvo)', null, 'Tratamiento sintomático'),
  ('Gel Advion Cockroach', null, 'Gel', 'Tratamiento sintomático'),
  ('Guloya 5 SC', 'Bifentrina', 'Aspersión', 'Tratamiento sintomático'),
  ('Zapi Bloque', 'Brodifacoum (raticida en bloque parafinado)', 'Cebo', 'Vitamina K1')
on conflict (nombre) do nothing;
