-- REINICIO DEL SISTEMA: borra TODOS los datos operativos. NO SE PUEDE DESHACER.
--
-- Borra:     solicitudes, check list (con fotos y envíos), resúmenes de check list, cotizaciones, facturas,
--            servicios, visitas, productos aplicados, hallazgos, agenda (programaciones y actividades),
--            autorizaciones y excepciones.
-- Conserva:  usuarios y perfiles, invitaciones, clientes, sedes, áreas, contratos, catálogos (check list,
--            plagas, productos) y las secuencias de NCF autorizadas por la DGII.
-- Reinicia:  los ids y los números CF-CHECK-100001, CT-0000001 y FC-0000001.
-- No toca:   los archivos de Storage (fotos, firmas y PDF de los buckets «evidencias» e «inspecciones-pdf»);
--            quedan huérfanos y se vacían a mano desde Supabase → Storage.
--
-- NCF: el contador «siguiente» de ncf_secuencias NO se reinicia a propósito: los comprobantes ya emitidos
-- no se pueden reutilizar. Si fueron solo pruebas, ajusta «siguiente» a mano en /admin/ncf o en la tabla.
--
-- Cómo usarlo:
--   1. Haz una copia de seguridad (Supabase → Database → Backups).
--   2. Cambia 'NO' por 'REINICIAR' en la línea marcada (SOLO en el script que vas a ejecutar).
--   3. Ejecútalo completo en el SQL Editor de Supabase.

do $$
declare
  confirmacion constant text := 'NO';   -- <<< cambia 'NO' por 'REINICIAR' para ejecutar
begin
  if confirmacion <> 'REINICIAR' then
    raise exception 'Reinicio cancelado: cambia la confirmación a REINICIAR para ejecutarlo.';
  end if;
end $$;

begin;

do $$
declare
  tabla text;
  existentes text[] := '{}';
  antes bigint;
  total bigint := 0;
  -- Solo tablas operativas. TRUNCATE va sin CASCADE a propósito: si alguna tabla conservada dependiera
  -- de estas, fallaría en lugar de borrarla.
  operativas constant text[] := array[
    'hallazgo_fotos', 'hallazgos', 'aplicaciones', 'servicio_visitas', 'servicio_personal',
    'servicio_autorizaciones', 'programaciones', 'servicios',
    'factura_excepciones', 'factura_lineas', 'facturas',
    'cotizacion_lineas', 'cotizaciones',
    'inspeccion_envios', 'inspeccion_item_fotos', 'inspeccion_items', 'inspeccion_areas', 'inspeccion_sedes', 'inspecciones',
    'reporte_checklist_sedes', 'reportes_checklist',
    'actividad_sedes', 'actividad_personal', 'actividades',
    'solicitudes'
  ];
begin
  foreach tabla in array operativas loop
    if to_regclass('public.' || tabla) is not null then
      execute format('select count(*) from public.%I', tabla) into antes;
      total := total + antes;
      existentes := array_append(existentes, format('public.%I', tabla));
    end if;
  end loop;

  execute 'truncate table ' || array_to_string(existentes, ', ') || ' restart identity';
  raise notice 'Se borraron % filas de % tablas.', total, cardinality(existentes);
end $$;

-- Números consecutivos.
do $$
begin
  if to_regclass('public.inspeccion_numero_seq') is not null then
    alter sequence inspeccion_numero_seq restart with 100001;
  end if;
  if to_regclass('public.cotizacion_numero_seq') is not null then
    alter sequence cotizacion_numero_seq restart with 1;
  end if;
  if to_regclass('public.factura_numero_seq') is not null then
    alter sequence factura_numero_seq restart with 1;
  end if;
end $$;

commit;
