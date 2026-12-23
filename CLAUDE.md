# Cleanerfumi – App de gestión de servicios de fumigación

App web para una empresa de control de plagas. Cubre los procesos **Solicitud, Inspección (check list), Cotización, Factura, Servicio y Reporte al cliente, que son INDEPENDIENTES entre sí** (`migracion_independiente.sql`): cada documento lleva su propio `cliente_id` y `sede_id` y se puede crear solo. Los vínculos (`solicitud_id`, `inspeccion_id`, `cotizacion_id`, `factura_id`) son opcionales y se asocian a mano con el bloque «Asociar a» (`lib/vinculos.ts`, `components/layout/selector-vinculo.tsx`; deben ser del mismo cliente). Ningún proceso exige otro ni cambia su estado: el estado de la solicitud es manual (admin y supervisor). Ver `FLUJO_DE_TRABAJO.md`.

Cada servicio tiene una condición comercial (`servicios.condicion`): `factura` (flujo anterior), `contrato` (cliente recurrente con contrato: sin cotización, se cobra con factura mensual o bajo demanda) o `sin_documento` (ejecutado antes de tener cotización o factura, autorizado por admin o supervisor con motivo; se documenta después). El estado de la solicitud refleja el avance operativo y nunca retrocede por la facturación. Los servicios y las facturas ya no dependen de una solicitud: llevan su propio `cliente_id`, así que las consultas deben usar `servicios.clientes` y `facturas.clientes`, no la cadena `facturas → solicitudes`.

Se basa en dos formatos en papel de la empresa:
- *CheckList de Inspección de áreas* (Word) → **inspección** (`/checklist`, ya unifica la antigua evaluación).
- *Reporte de visita control de plagas Cleanerfumi* (PDF) → etapa de **servicio** y **resumen**.

El primer cliente de demo es **Barrick Pueblo Viejo** (República Dominicana), con las sedes *Campamento Taino* y *3000*.

## Stack

- **Next.js 16** (App Router, TypeScript, Server Components y Server Actions), a partir de la plantilla `with-supabase`.
- **Supabase**: Postgres, Auth (email y contraseña), Storage (bucket `evidencias`) y RLS.
- **Tailwind CSS** y shadcn/ui (`components/ui`).
- Deploy en **Vercel**, que publica solo con cada `git push` a `main`.
- Desarrollo en Windows (`C:\Projects\check_list`).

## Comandos

```bash
npm run dev      # http://localhost:3000
npm run build    # SIEMPRE correrlo antes de hacer push: Vercel falla si el build falla
npm run lint
```

Variables en `.env.local` (no se suben a git; en Vercel están en Environment Variables):
```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
```

## Reglas importantes

### 1. `cacheComponents: true` está activo (next.config.ts)
Todo lo que lea cookies, la sesión, `params`, `searchParams` o la base de datos **debe ir dentro de `<Suspense>`**. Si no, `next build` falla con *"uncached or runtime data during prerendering"*.

Patrón obligatorio para cada página:
```tsx
async function Contenido({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, perfil, esEmpleado } = await getSesion();
  // ...consultas y JSX
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Contenido params={params} />
    </Suspense>
  );
}
```
- El `export default` de la página **no** es async y no hace `await`.
- `params` se pasa como promesa al componente interno.

### 2. Cliente de Supabase
- En el servidor usa `await createClient()` de `@/lib/supabase/server`, y créalo dentro de cada función, nunca en una variable global.
- Para la sesión y el perfil usa `getSesion()` de `@/lib/fumi`. Devuelve `{ supabase, user, perfil, esEmpleado }` y redirige a `/auth/login` si no hay sesión.
- Usa `@/lib/supabase/client` solo en componentes `"use client"`, por ejemplo para subir fotos desde el navegador.

### 3. Mutaciones con Server Actions
- Van en archivos `acciones.ts` con `"use server"`, por ejemplo `app/solicitudes/acciones.ts`.
- Los formularios usan `<form action={accion}>` con `FormData`; no hace falta JavaScript de cliente.
- Después de mutar, llama a `revalidatePath(...)` y, si corresponde, a `redirect(...)`.
- Si hay error de Supabase, haz `throw new Error(error.message)`.

### 4. Seguridad: toda la app protegida, en capas (obligatorio)
Todo, salvo `/auth/*`, exige sesión. Cada capa se aplica aunque la anterior ya proteja:
1. **proxy.ts** redirige a `/auth/login` a quien no tiene sesión.
2. **Cada `page.tsx`** llama a `requireSesion()` o `requireRol(...)` de `@/lib/auth`, dentro del componente envuelto en `<Suspense>`. No confíes solo en el layout: los layouts no se vuelven a ejecutar al navegar entre páginas.
3. **Cada server action** llama a `requireRol(...)` al inicio y valida en el servidor los IDs y la pertenencia (por ejemplo, que un cliente solo cree solicitudes para sedes de su `cliente_id`).
4. **Rutas `/admin/*`**: solo rol `admin`, verificado en la página, no solo en el menú.
5. **RLS** en la base de datos como última barrera. Toda tabla nueva lleva `enable row level security` y sus políticas.

Reglas adicionales:
- Usa `supabase.auth.getUser()` para validar contra el servidor, nunca solo `getSession()`.
- **Nunca** uses la `service_role` key en el código ni en variables `NEXT_PUBLIC_*`.
- No muestres al usuario errores internos de Supabase. Muestra un mensaje genérico y registra el detalle con `console.error`.

### 5. Idioma, formato y estilo
- Toda la interfaz, los nombres de tablas y columnas, las variables de dominio y los mensajes van en **español**.
- Fechas visibles en formato `dd-mm-aaaa` (usa `fechaCorta()` de `@/lib/fumi`).
- Moneda: pesos dominicanos (RD$). Impuesto: **ITBIS 18 %**.
- Mobile first: técnicos y supervisores usan la app desde el celular en campo.
- Solo modo claro.

## Diseño: estilo AdminLTE 3

Layout: sidebar oscuro a la izquierda (250px, colapsable a 72px y drawer en móvil), navbar blanco arriba, content header con título y breadcrumb, contenido gris claro con tarjetas blancas y footer.

| Token | Color | Uso |
|---|---|---|
| primary | `#007bff` | Botones principales, ítem activo del menú, links |
| secondary | `#6c757d` | Botones secundarios, texto secundario |
| success | `#28a745` | Completada, Ok |
| info | `#17a2b8` | En evaluación |
| warning | `#ffc107` | Pendiente |
| danger | `#dc3545` | No, errores, eliminar |
| brand | `#60B0E0` (texto `#203870`) | Celeste y azul marino del logo: encabezados de tablas (`bg-brand text-brand-foreground`) |
| sidebar-bg | `#343a40` | Fondo del sidebar y del brand |
| sidebar-text | `#c2c7d0` | Texto del menú |
| sidebar-hover | `#494e53` | Hover del menú |
| navbar-bg | `#ffffff` | Navbar, con borde inferior `#dee2e6` |
| content-bg | `#f4f6f9` | Fondo del área de contenido |
| card | `#ffffff` | Tarjetas, con sombra suave |
| texto | `#212529` | Texto principal |

- Usa las clases de Tailwind mapeadas a estos tokens (`bg-primary`, `text-muted-foreground`, etc.), nunca colores hex sueltos en los componentes.
- Componentes reutilizables en `components/layout/`: `Sidebar`, `Navbar`, `ContentHeader`, `Card`, `SmallBox` (tarjeta de color con número grande e ícono).
- Íconos de `lucide-react`.

**Logo:** `public/logo-cleanerfumi.png` (descargado de https://www.cleanerfumi.com/logo_cleanerfumi.png). Va en:
- El brand del sidebar
- Las pantallas de login y registro
- `app/icon.png` (favicon)
- El encabezado del reporte para el cliente

Úsalo siempre con `next/image` desde la copia local, con `alt="Cleanerfumi"`, y no alteres sus colores. Sobre el fondo oscuro del sidebar, ponlo dentro de un recuadro blanco si no se lee bien.

## Listas (tablas con filtros y paginación)

Toda lista nueva usa las mismas piezas (ver `app/(app)/solicitudes/page.tsx` como modelo):
- `lib/listas.ts`: lee los parámetros de la URL (`leerBase`), arma los enlaces (`hrefLista`), el rango de filas (`rangoFilas`) y los mensajes de lista vacía. Los filtros viajan por GET (funcionan sin JavaScript) y se limpian con `limpiarBusqueda` antes de usarse en `.or(...)`.
- `components/layout/`: `FiltrosLista`, `TablaDatos` (encabezado `bg-brand`, filas alternadas, columnas que se ocultan por ancho), `Paginacion` y `AccionIcono`/`Acciones` (acciones con ícono, `cursor-pointer`, `title` y `aria-label`).
- Paginación en el servidor con `count: "exact"` y `.range()`; si la página queda fuera de rango (`PGRST103`) se redirige a la primera.
- Las listas con fechas (solicitudes, inspecciones, facturas, servicios, reportes, comprobantes NCF) arrancan con el **mes actual** en Desde/Hasta; con las fechas vacías se ve todo. Las demás (clientes, usuarios, plagas, productos) no filtran por fecha.
- Edición en línea (usuarios, plagas, productos): los campos de cada fila apuntan a su formulario con el atributo `form="..."`; no se anidan `<form>`.
- Sin tabla: `admin/checklist` (jerarquía tipo → ítems) y las 5 últimas solicitudes del dashboard.

## Menú por rol (`lib/menu.ts`)

El menú lateral está agrupado en secciones (acordeón: solo está expandida la sección de la página activa y al abrir otra con un clic se cierra la anterior; en el sidebar contraído se ven solo los íconos con una línea separadora):

| Sección | admin | supervisor, tecnico | cliente |
|---|---|---|---|
| (sin título) | Dashboard | Dashboard | Dashboard |
| Operación | Solicitudes · Agenda · Check list · Servicios · Pendientes · Operaciones · Reportes · Cumplimiento por cliente | Solicitudes · Agenda · Check list · Servicios · Operaciones · Reportes · Cumplimiento por cliente (Pendientes solo supervisor) | Mis solicitudes · Mi calendario · Mis check list · Mis reportes |
| Facturación | Cotizaciones · Facturas · Facturación frecuencia · Control de NCF | — | Mis cotizaciones · Mis facturas |
| Administración | Contratos · Nuevo contrato · Clientes y sedes · Usuarios y roles | Contratos (solo lectura, sin tarifa) | — |
| Catálogos | Catálogo de checklist · Catálogo de plagas · Catálogo de productos | — | — |

El menú se define en un solo archivo de configuración con `{ titulo, href, icono, seccion, roles[] }`; las secciones sin opciones para el rol no se muestran. Ocultar una opción del menú **no** sustituye la verificación de rol en la página.

## Estructura

Hoy (antes del layout empresarial):
```
app/
  solicitudes/            # layout.tsx, acciones.ts, page.tsx, nueva/, [id]/
  auth/...                # login, registro (de la plantilla)
lib/
  fumi.tsx                # getSesion(), ESTADOS, EstadoBadge, fechaCorta()
  supabase/               # clientes server/client/proxy (de la plantilla)
proxy.ts                  # refresca la sesión y redirige al login si no hay usuario
```

Objetivo (después del layout empresarial):
```
app/
  page.tsx                # redirige a /dashboard
  auth/...                # login y registro con estilo AdminLTE y logo
  (app)/                  # TODO lo protegido
    layout.tsx            # sidebar + navbar + footer
    dashboard/            # small boxes por estado + últimas solicitudes
    solicitudes/          # acciones.ts, page.tsx, nueva/, [id]/
    facturas/  servicios/  reportes/
    admin/                # clientes, usuarios, checklist (solo admin)
    not-found.tsx  forbidden.tsx
components/layout/        # Sidebar, Navbar, ContentHeader, Card, SmallBox
lib/
  auth.ts                 # requireSesion(), requireRol()
  menu.ts                 # menú por rol
  fumi.tsx                # ESTADOS, EstadoBadge, fechaCorta()
public/logo-cleanerfumi.png
```

## Base de datos (Supabase)

- **Documentación completa** de tablas, columnas, relaciones, RLS y Storage: `BASE_DE_DATOS.md`. Consúltala antes de escribir consultas o migraciones.
- **Script de creación:** `esquema_fumigacion.sql`.
- **Datos de demo** (cliente Barrick, sedes y áreas): `datos_demo.sql`.

| Tabla | Para qué |
|---|---|
| `perfiles` | Uno por usuario de `auth.users` (se crea por trigger). `rol`: admin, supervisor, tecnico, cliente. `cliente_id` si es cliente |
| `clientes`, `sedes`, `areas` | Empresa → sede (Campamento Taino) → áreas concretas (Cocina principal) |
| `tipos_area`, `checklist_items` | Catálogo: 7 tipos de área con 5 ítems cada uno (del Word) |
| `solicitudes` | Pedido del cliente. `estado` avanza por todo el flujo |
| `inspecciones`, `inspeccion_areas`, `inspeccion_items` | Check list de inspección (reemplaza a la antigua evaluación): resultado `ok` / `no` / null + observaciones y fotos; la sección puede apuntar a un área real de la sede |
| `facturas`, `factura_lineas` | `impuesto`, `total` e `importe` son columnas **generadas**: no se insertan |
| `servicios` | Reporte de visita: frecuencia, receptor, firma |
| `servicio_personal` | Supervisores y aplicadores del servicio |
| `servicio_visitas` | Fechas y turno (`dia` / `noche`) de cada visita |
| `aplicaciones` | Producto, ingrediente activo, dosis, plaga objetivo, método |
| `hallazgos`, `hallazgo_fotos` | Filas del informe: área, hallazgo, recomendación, fotos en Storage |

**Estados de `solicitudes.estado`:**
`pendiente` → `en_evaluacion` → `evaluada` → `facturada` → `en_servicio` → `completada` (o `cancelada`)

**RLS (versión demo):**
- La función `es_empleado()` es verdadera para cualquier rol distinto de cliente. Los empleados pueden hacerlo todo.
- La función `mi_cliente()` devuelve el `cliente_id` del usuario. Un cliente solo ve los datos de su empresa y solo puede **insertar** solicitudes.
- Los clientes no ven las facturas en estado `borrador`.

Si cambias el esquema, escribe el SQL como migración nueva y actualiza `BASE_DE_DATOS.md`. No modifiques tablas existentes sin avisar.

**RLS de clientes:** `migracion_servicio_rls.sql` agrega el select sobre `servicio_personal`. Un cliente solo ve su propio `perfiles`; los nombres del personal de un servicio los obtiene con la función `nombres_servicio()` (`migracion_resumen.sql`).

## Estado del proyecto

- [x] **Solicitud de servicio en la agenda** (`migracion_agenda_solicitud.sql`, ejecutarla después de `migracion_agenda_checklist.sql`): botón «Agregar a la agenda» en la lista y el detalle de la solicitud (admin y supervisor), que abre la nueva entrada con la solicitud y su fecha preferida (hoy si falta); actividad `tipo = 'solicitud'` con `actividades.solicitud_id`. Además «Nueva solicitud» ya no tiene Frecuencia y el cliente se elige por autocomplete (`components/solicitudes/selector-cliente-sede.tsx`). Pendiente probar en el navegador

- [x] **Check list en la agenda** (`migracion_agenda_checklist.sql`, ejecutarla después de `migracion_agenda.sql` y antes de desplegar): nuevo tipo de entrada «Check list» (actividad con `cliente_id` y varias sedes en `actividad_sedes`, selector autocomplete multiselect en `components/agenda/selector-sedes-cliente.tsx`), con repetición, personal y estado como las demás; el panel del día ofrece «Iniciar check list» (`/checklist/nuevo?sedes=...`). Solo personal (el cliente no la ve en «Mi calendario»). Pendiente probar en el navegador

- [x] **Resumen de check list** (`/reportes/checklist`, `migracion_reporte_checklist.sql`, `lib/reporte-checklist.ts`, `lib/pdf/reporte-checklist.tsx`, `components/checklist/reporte-form.tsx` y `multi-select.tsx`): reporte guardado con header (cliente, departamento manual, personal receptor con historial y texto libre, supervisores, aplicadores, rango y sedes) y detalle ítem por ítem de los check list finalizados (observaciones, recomendaciones, firmas y fotos), con PDF horizontal. Ejecutar la migración antes de desplegar. Pendiente probar en el navegador

- [x] **Inspección unificada** (`migracion_inspeccion_unificada.sql`, ejecutarlo después de `migracion_independiente.sql` y antes de desplegar; borra `evaluaciones` y `evaluacion_respuestas`). La inspección (`/checklist`) reemplaza a la evaluación: sección con «Área de la sede» opcional, «Asociar a» solicitud, botón **Crear servicio** en una inspección finalizada con ítems «No» (`servicios.inspeccion_id`; en el servicio aparece «Puntos «No»» con «Registrar como hallazgo»). Cotización «desde inspección» (`?inspeccion=ID`), Operaciones, Cumplimiento y Dashboard leen inspecciones. **Reporte de visita según el Word 2**: encabezado, Sucursal, tabla «Informe visita N» con Status/Plan de acción, Responsable y Observaciones (`hallazgos.plan_*`) y galería «Fotos día de la fumigación». Pendiente probar en el navegador

- [x] **Procesos independientes** (`migracion_independiente.sql`, un solo archivo; ejecutarlo en el SQL Editor antes de desplegar). Evaluaciones, cotizaciones, facturas y servicios tienen `cliente_id`/`sede_id` propios y vínculos opcionales. Altas directas: `/evaluaciones/nueva`, `/cotizaciones/nueva`, `/facturas/nueva` (solo admin), `/servicios/nuevo`; atajos opcionales con `?solicitud=`, `?evaluacion=` y `?cotizacion=`. Se eliminaron los pasos de la solicitud, la cotización aprobada obligatoria, la factura obligatoria para el servicio, la autorización «sin documento» y la actualización automática del estado de la solicitud (`facturada` y `en_servicio` ya no se usan). Condición nueva de servicio: `independiente`. **Lo que sigue más abajo describe el flujo encadenado anterior: donde contradiga esto, vale este punto.** Pendiente probar en el navegador

- [x] Esquema de BD + RLS + checklist cargado
- [x] **1. Solicitud**: crear, listar, ver detalle
- [x] ~~2. Evaluación~~ (eliminada y unificada con la inspección)
- [x] **Layout empresarial AdminLTE + protección por capas** (`lib/auth.ts`, `lib/menu.ts`, route group `(app)`). Logo en `public/logo-cleanerfumi.png` y favicon en `app/icon.png`
- [x] **Agenda** (por fases; `migracion_agenda.sql`, `lib/agenda/`, `components/agenda/`, `app/(app)/agenda/`). Fases 1 a 4 hechas (SQL; recurrencia y conflictos puros con pruebas Vitest; vista mensual y panel del día; formulario con previsualización por GET, edición con alcance solo/futuras/todas, eliminación, cambio de estado y programaciones con pausar/reactivar/extender en `app/(app)/agenda/acciones.ts`). Vista anual (`/agenda/anio`), turnos de noche por persona con corte de nómina el día 29 (`/agenda/turnos-noche`, función `turnos_noche_periodo`) y "Mi calendario" del cliente (solo visitas de su empresa, sin equipo ni personal). Pendiente opcional (Fase 5): proyección de visitas desde `servicios.frecuencia`. Solo admin y supervisor escriben; el técnico ve en solo lectura. Las visitas ahora tienen `estado`: reportes, certificado, operaciones y dashboard cuentan solo las `realizada`; las agregadas a mano en el servicio nacen `realizada` y las programadas se marcan con «Marcar realizada». Pruebas: `npm test`
- [x] **Contratos y servicios sin documento** (por fases; `migracion_contratos.sql` y `migracion_contratos_rls.sql`, ejecutarlas en ese orden y antes de desplegar). Fase 1 hecha: estructura, relleno, triggers de compatibilidad, vistas, RLS por `cliente_id` y consultas existentes migradas a `cliente_id`. Fase 2 hecha (también ejecutar `migracion_contratos_fase2.sql`): `/admin/contratos` (lista, nuevo y detalle; solo admin edita, el supervisor lee sin tarifa), «Nueva evaluación» (solicitud con `origen='contrato'`, sin paso de cotización ni factura; al finalizar su evaluación pasa a `completada`), «Abrir servicio del mes» (`servicio_de_contrato()`, un servicio por contrato, sede y mes) y programaciones de la Agenda por contrato (las visitas se generan dentro del servicio de cada mes). Fase 3 hecha: servicios sin cotización ni factura. «Iniciar con autorización» (admin y supervisor, motivo obligatorio, `iniciar_servicio_autorizado()`), badge «Pendiente de documentar» (warning; danger pasados `DIAS_ALERTA_SIN_DOCUMENTO` = 15, en `lib/documentacion.ts`), `/servicios/pendientes` (servicios por documentar y visitas por facturar), cotización retroactiva con aviso, factura sin cotización (solo admin, motivo en `factura_excepciones`), enlace automático de la factura emitida al servicio sin documento y estado de la solicitud sin retroceso. Fase 4 hecha: `/facturas/mensual` (solo admin; `lib/facturacion.ts`, acción `generarFacturaContrato`): propone el período según el ciclo y el día de corte, lista las visitas por facturar del contrato y genera una factura borrador con contrato, período y las visitas marcadas (`servicio_visitas.factura_id`); cuota fija = una línea con la tarifa (se puede facturar sin visitas, con aviso), por visita = una línea por visita, manual = líneas en cero; avisa si el rango se cruza con otra factura y exige confirmación; el PDF y el detalle muestran contrato y período. Fase 5 hecha: `/operaciones` con filtros «Tipo de cliente» (de contrato = tiene un contrato que se solapa con el rango; si no, eventual) y «Contrato» y columnas Condición y Cobro en las visitas (también en CSV y PDF); nuevo reporte `/reportes/contratos` («Cumplimiento por tipo de cliente», `lib/cumplimiento.ts`): resumen por cliente, detalle de evaluaciones y detalle de servicios y visitas, con CSV (máx. 5000 filas por sección) y PDF (máx. 300), el monto pendiente estimado solo lo ve el admin; dos tarjetas en el dashboard de empleados (servicios sin documentar, con alerta, y visitas por facturar). El menú resalta solo la opción más específica (Fase 4), reportes y dashboard (Fase 5)
- [x] **Check list de inspección** (`/checklist`, `migracion_checklist.sql`, `lib/checklist.ts`, `components/checklist/`, PDF en `lib/pdf/inspeccion.tsx`): formulario independiente sin pasos ni etapas, para cualquier cliente y sede (Lugar = Cliente · Sede). Número `CF-CHECK-100001`; las 7 secciones salen del catálogo (`tipos_area`/`checklist_items`) con interruptor «No aplica»; **un solo par de firmas** (Realizó / Recibió conforme) por check list; borrador y finalizar con `guardar_inspeccion()`; hasta 5 fotos por ítem (cámara o galería, comprimidas en el navegador, `migracion_checklist_fotos.sql`); PDF bajo demanda con las fotos (`/checklist/[id]/pdf`). El PDF se guarda en el bucket privado `inspecciones-pdf`. Envío por correo con Resend (`app/(app)/checklist/envios.ts`, `components/checklist/enviar-inspeccion.tsx`, variables en `.env.example`) y por WhatsApp en modo simple (`wa.me` con enlace firmado de 7 días, o compartir el archivo desde el celular), con historial en `inspeccion_envios` (`migracion_checklist_envios.sql`). Sin API de WhatsApp Business. Probar en el navegador
- [x] **Usuarios en entorno controlado** (`migracion_superusuario.sql`, `app/(app)/admin/usuarios/invitaciones.ts`, `requireSuperusuario()` en `lib/auth.ts`): solo se registran correos invitados por un superusuario (admin con `perfiles.es_superusuario`); la invitación define rol y empresa y un trigger de `auth.users` rechaza el resto. Superusuario inicial: edernina@gmail.com. Sin `service_role` en el código
- [x] **Cotización** (`/cotizaciones`, `app/(app)/cotizaciones/`, `lib/pdf/cotizacion.tsx`, `migracion_cotizaciones.sql`): se crea desde la solicitud evaluada con una línea por área y precios en 0; solo admin edita (borrador → enviada → aprobada/rechazada/anulada). El cliente aprueba o rechaza las enviadas (`responder_cotizacion()`); el admin también puede registrar la respuesta. **La factura solo se genera desde una cotización aprobada** y copia sus líneas (`facturas.cotizacion_id`). PDF con vista previa (`/cotizaciones/[id]/pdf`). Paso «Cotización» en el detalle de la solicitud (`?paso=evaluacion|cotizacion|factura|servicio`). Pendiente probar en el navegador
- [x] **3. Factura**: líneas desde las áreas evaluadas, ITBIS 18 %, número interno `FC-0000001` (`migracion_factura_numero.sql` + `migracion_ncf.sql`; las facturas viejas conservan `FAC-000X`), estados borrador → emitida → pagada. Solo admin edita; pendiente probar en el navegador
- [x] **4. Servicio**: se inicia desde la solicitud con una factura emitida o pagada. Personal, visitas (fecha + turno), productos aplicados, hallazgos con fotos (bucket `evidencias`) y receptor con firma (`servicios.receptor_firma_url` guarda la ruta del bucket, no una URL). Al finalizar la solicitud pasa a `completada`. Pendiente probar en el navegador (`/servicios`)
- [x] **5. Resumen al cliente**: `/reportes` y `/reportes/[id]` con el formato del reporte en papel, PDF descargable (`/reportes/[id]/pdf`, `@react-pdf/renderer`, `lib/pdf/`) e imprimible desde el navegador. El cliente solo ve servicios terminados de su empresa. El envío es manual: botón «Enviar por correo» (mailto con el enlace) y «Marcar como enviado» (`resumen_enviado_at`). Falta, si se quiere, envío automático con un proveedor de correo. Los nombres del personal salen de `nombres_servicio()` (`migracion_resumen.sql`)
- [x] Panel de administración: clientes y sedes (con áreas), usuarios y roles (`migracion_perfiles_rol.sql`), catálogo de checklist
- [x] Dashboard: solicitudes por estado, servicios y visitas del mes (empleados), últimas solicitudes
- [x] **Vista previa de PDF:** todas las rutas PDF (`/facturas/[id]/pdf`, `/reportes/[id]/pdf`, `/servicios/[id]/certificado`, `/operaciones/pdf`) aceptan `?ver=1` para abrirse en el visor del navegador en lugar de descargarse (`lib/pdf/respuesta.ts`, `BotonVistaPrevia`, ícono en las listas)
- [x] **Certificado y ficha técnica** (`/servicios/[id]/certificado`, `lib/certificado.ts`, `lib/pdf/certificado.tsx`, `migracion_certificado.sql`): PDF de una hoja con el formato del certificado de la empresa (cliente, áreas interior/exterior, mes, frecuencia y fechas, plagas, productos, antídoto y firmas). Se arma con las aplicaciones de las visitas, agrupadas por mes y ubicación. Requiere `areas.ubicacion` y `productos.antidoto`. Opcional: `public/sello-cleanerfumi.png` y `public/firma-prestador.png` (sello y firma del prestador). Los clientes solo lo descargan de servicios terminados
- [x] **Operaciones realizadas** (`/operaciones`, `lib/operaciones.ts`): solicitudes recibidas, evaluaciones, visitas de servicio y facturación (solo admin) de un período, una sección a la vez con tabla ordenada por fecha, filtros por cliente y fechas (mes actual por defecto), totales por sección exportación CSV de todo (`/operaciones/exportar`, máx. 5000 filas por sección) y PDF (`/operaciones/pdf`, `lib/pdf/operaciones.tsx`, máx. 300 filas por sección). El total facturado suma facturas emitidas o pagadas
- [x] **Menú de usuario** (barra superior) con «Mi perfil» (`/perfil`, cualquier rol edita su nombre y teléfono; `migracion_perfil_propio.sql`), «Usuarios» (solo admin) y «Cerrar sesión»
- [x] **Catálogo de plagas** (`/admin/plagas`, `migracion_plagas.sql`): lista administrable que alimenta las casillas de la solicitud y la lista de sugerencias de `plaga_objetivo` en productos aplicados. `solicitudes.plagas` y `aplicaciones.plaga_objetivo` siguen siendo texto (se guarda el nombre)
- [x] **Catálogo de productos** (`/admin/productos`, `migracion_productos.sql`): nombre, ingrediente activo, dosis sugerida, método y registro sanitario. Al registrar una aplicación con un producto del catálogo se completan los campos vacíos; `aplicaciones` sigue guardando texto. No se sembraron productos (las dosis las define la empresa)
- [x] **Control de NCF** (`/admin/ncf`, `lib/ncf.ts`, `migracion_ncf.sql`): secuencias autorizadas por la DGII (tipo, rango, vencimiento) con alertas; el cliente tiene `requiere_ncf` y `tipo_ncf`; el NCF se asigna al emitir con `asignar_ncf()` (atómico, no se reutiliza ni al anular). Solo tipos B (no e-CF)
- [x] Factura en PDF (`/facturas/[id]/pdf`): completar los datos fiscales de Cleanerfumi en `lib/pdf/empresa.ts` (RNC, dirección, teléfono, correo)
- [x] Reportes: filtros por cliente y fechas, indicadores, rankings y exportación CSV (`lib/reportes.ts`)

## Formato del reporte para el resumen (etapa 5)

**Información general:**
- Cliente
- Departamento
- Personal receptor del servicio
- Supervisores técnicos
- Técnico aplicador
- Fecha(s) del servicio
- Frecuencia
- Ubicación

**Informe de servicios de control de plagas (tabla):**
No. · Área observada · Fecha servicio · Turno (Día/Noche) · Hallazgos detectados durante el servicio técnico · Evidencia (imágenes) · Recomendaciones técnicas inmediatas · Supervisor técnico · Personal receptor del servicio

## Al terminar cada tarea

1. `npm run build` sin errores.
2. Probar el flujo en `npm run dev` con un usuario admin y con un usuario cliente.
3. Probar la seguridad:
   - Sin sesión, cualquier ruta debe redirigir al login.
   - Un cliente que escribe a mano una URL de admin o el ID de otra empresa no debe ver nada.
4. Si hubo cambios de BD, dejar el `.sql` listo para ejecutarlo en el SQL Editor de Supabase y actualizar `BASE_DE_DATOS.md`.
5. Marcar lo hecho en **Estado del proyecto**.