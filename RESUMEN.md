# Resumen de lo construido – Cleanerfumi

Se partió de un proyecto con solicitudes y evaluaciones (etapas 1 y 2) y se llegó al ciclo completo, con administración, reportes y PDF.
Todo compila con `npm run build`, pero **no se ha probado todavía en el navegador ni con la base de datos real**.

## 1. Flujo de negocio
- **Etapa 3, Factura:** líneas generadas desde las áreas evaluadas, ITBIS 18 %, estados borrador → emitida → pagada → anulada. Número interno `FC-0000001`.
- **Control de NCF:** secuencias autorizadas por la DGII (tipo, rango y vencimiento). Se asigna el siguiente NCF al emitir, de forma atómica. El NCF de una factura anulada no se reutiliza.
- **Etapa 4, Servicio:** nace de una factura emitida o pagada. Registra personal, visitas (fecha y turno), productos aplicados, hallazgos con fotos y receptor con firma dibujada. Al finalizar, la solicitud queda completada.
- **Etapa 5, Resumen al cliente:** reporte de visita con el formato del papel, solo de servicios terminados.
- **Solicitud:** el detalle muestra Evaluación, Factura y Servicio como 3 pasos horizontales con su estado.

## 2. Administración
| Módulo | Ruta |
|---|---|
| Clientes y sedes (con áreas y datos de NCF) | `/admin/clientes` |
| Usuarios y roles | `/admin/usuarios` |
| Catálogo de checklist | `/admin/checklist` |
| Control de NCF | `/admin/ncf` |
| Catálogo de plagas | `/admin/plagas` |
| Catálogo de productos (autocompleta ingrediente, dosis y método) | `/admin/productos` |

## 3. Reportes y PDF
- **Reportes** (`/reportes`): filtros, indicadores, rankings de áreas y productos, y exportación de hallazgos a CSV.
- **Operaciones** (`/operaciones`): solicitudes, evaluaciones, visitas y facturación por fecha, con CSV y PDF.
- **PDF** (`@react-pdf/renderer`, código en `lib/pdf/`): facturas (`/facturas/[id]/pdf`), reportes de servicio (`/reportes/[id]/pdf`) y operaciones (`/operaciones/pdf`).

## 4. Interfaz
- **Layout AdminLTE:** sidebar con logo, barra superior, tarjetas y footer. Colores de la paleta del proyecto más el celeste y el azul marino del logo, usados en los encabezados de tabla.
- **Menú:** agrupado por secciones y como acordeón (solo se expande la sección de la página activa).
- **Menú de usuario:** "Mi perfil", "Usuarios" (solo admin) y "Cerrar sesión".
- **Mi perfil** (`/perfil`): cada usuario edita su nombre y teléfono.
- **Todas las listas** comparten formato: tabla con filtros, paginación en el servidor, filas alternadas, íconos de acción y mes actual por defecto en las fechas. Piezas reutilizables en `lib/listas.ts` y `components/layout/`.
- **Dashboard:** tarjetas por estado y servicios del mes.

## 5. Seguridad
- Protección en capas: `proxy.ts`, `requireSesion`/`requireRol` en cada página y acción, y RLS en la base de datos.
- Los errores internos no se muestran: se registran y el usuario ve un mensaje genérico. Las validaciones se muestran como aviso dentro de la página.
- Un trigger impide que un no-admin cambie su rol o su empresa.

## 6. Migraciones SQL por ejecutar en Supabase (SQL Editor)
1. `migracion_factura_numero.sql`
2. `migracion_perfiles_rol.sql`
3. `migracion_servicio_rls.sql`
4. `migracion_resumen.sql`
5. `migracion_ncf.sql`
6. `migracion_plagas.sql`
7. `migracion_productos.sql`
8. `migracion_perfil_propio.sql`

## 7. Documentación y limpieza
- `CLAUDE.md` (estado, reglas, menú, patrón de listas) y `BASE_DE_DATOS.md` están al día.
- Se eliminaron los restos de la plantilla de Next.js y Supabase que ya no se usaban.

## Pendiente
1. Ejecutar las 8 migraciones en Supabase.
2. Asignar el rol admin a `edernina@gmail.com` (la cuenta debe existir):
   ```sql
   update perfiles set rol = 'admin', cliente_id = null
   where id = (select id from auth.users where email = 'edernina@gmail.com');
   ```
3. Completar el RNC, la dirección, el teléfono y el correo de Cleanerfumi en `lib/pdf/empresa.ts`.
4. Probar el flujo completo como admin y como cliente: subida de fotos y firma desde el celular, y un PDF de reporte con fotos reales.
5. Hacer commit y push (`npm run build` antes de publicar en Vercel).

`/tareas` es una página anterior del proyecto: quedó fuera del layout nuevo y del menú.
