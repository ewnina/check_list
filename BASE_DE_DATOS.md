# Estructura de la base de datos – Cleanerfumi

Base de datos en **Supabase (Postgres 17)**, esquema `public`.
El script que la crea es `esquema_fumigacion.sql`.

## Flujo y tablas por etapa

| Etapa | Tablas |
|---|---|
| Catálogos | `tipos_area`, `checklist_items` |
| Clientes y usuarios | `clientes`, `sedes`, `areas`, `perfiles` |
| 1. Solicitud | `solicitudes` |
| 2. Evaluación | `evaluaciones`, `evaluacion_respuestas` |
| 2b. Cotización | `cotizaciones`, `cotizacion_lineas` (`migracion_cotizaciones.sql`) |
| 3. Factura | `facturas`, `factura_lineas` |
| 4. Servicio | `servicios`, `servicio_personal`, `servicio_visitas`, `aplicaciones`, `hallazgos`, `hallazgo_fotos` |
| 5. Resumen | Se arma con los datos de `servicios` + `hallazgos` (sin tabla propia) |

## Diagrama entidad–relación

```mermaid
erDiagram
    auth_users ||--|| perfiles : "1 a 1"
    clientes ||--o{ perfiles : "usuarios cliente"
    clientes ||--o{ sedes : tiene
    sedes ||--o{ areas : tiene
    tipos_area ||--o{ areas : clasifica
    tipos_area ||--o{ checklist_items : contiene

    clientes ||--o{ solicitudes : pide
    sedes ||--o{ solicitudes : "en sede"
    perfiles ||--o{ solicitudes : "solicitado_por"

    solicitudes ||--o{ evaluaciones : tiene
    perfiles ||--o{ evaluaciones : "team_lider"
    evaluaciones ||--o{ evaluacion_respuestas : registra
    areas ||--o{ evaluacion_respuestas : evalua
    checklist_items ||--o{ evaluacion_respuestas : responde

    solicitudes ||--o{ facturas : genera
    facturas ||--o{ factura_lineas : detalla
    areas ||--o{ factura_lineas : "area facturada"

    facturas ||--o{ servicios : ejecuta
    sedes ||--o{ servicios : "en sede"
    servicios ||--o{ servicio_personal : asigna
    perfiles ||--o{ servicio_personal : participa
    servicios ||--o{ servicio_visitas : "fechas y turnos"
    servicio_visitas ||--o{ aplicaciones : "productos"
    servicio_visitas ||--o{ hallazgos : detecta
    areas ||--o{ hallazgos : "en area"
    areas ||--o{ aplicaciones : "en area"
    perfiles ||--o{ hallazgos : supervisor
    hallazgos ||--o{ hallazgo_fotos : evidencia
```

## Tipos (enums)

| Tipo | Valores |
|---|---|
| `rol_usuario` | `admin`, `supervisor`, `tecnico`, `cliente` |
| `estado_solicitud` | `pendiente`, `en_evaluacion`, `evaluada`, `facturada`, `en_servicio`, `completada`, `cancelada` |
| `turno` | `dia`, `noche` |
| `estado_factura` | `borrador`, `emitida`, `pagada`, `anulada` |

**Ciclo de una solicitud:**
```
pendiente → en_evaluacion → evaluada → facturada → en_servicio → completada
     └──────────────────────────── cancelada ───────────────────────────┘
```

---

## Clientes y usuarios

### `clientes`
Empresa que contrata el servicio (ej.: Barrick Pueblo Viejo).

| Columna | Tipo | Nulo | Default | Notas |
|---|---|---|---|---|
| `id` | bigint | no | identity | PK |
| `nombre` | text | no | | |
| `rnc` | text | sí | | Identificación fiscal |
| `contacto` | text | sí | | |
| `telefono` | text | sí | | |
| `email` | text | sí | | |
| `direccion` | text | sí | | |
| `requiere_ncf` | boolean | no | `false` | El cliente exige comprobante fiscal |
| `tipo_ncf` | text | no | `'B01'` | Tipo de comprobante por defecto |
| `created_at` | timestamptz | sí | `now()` | |

### `sedes`
Departamento o ubicación del cliente (ej.: Campamento Taino, 3000).

| Columna | Tipo | Nulo | Default | Notas |
|---|---|---|---|---|
| `id` | bigint | no | identity | PK |
| `cliente_id` | bigint | no | | FK → `clientes.id` (on delete cascade) |
| `nombre` | text | no | | |
| `direccion` | text | sí | | |

### `areas`
Área concreta dentro de una sede (ej.: Cocina principal, Baños bloque B).

| Columna | Tipo | Nulo | Default | Notas |
|---|---|---|---|---|
| `id` | bigint | no | identity | PK |
| `sede_id` | bigint | no | | FK → `sedes.id` (on delete cascade) |
| `tipo_area_id` | bigint | no | | FK → `tipos_area.id`; define qué checklist aplica |
| `nombre` | text | no | | |
| `ubicacion` | text | no | `'interior'` | `interior` o `exterior`; agrupa las filas del certificado (`migracion_certificado.sql`) |

### `perfiles`
Datos de cada usuario de Supabase Auth. Se crea automáticamente al registrarse (trigger `al_crear_usuario`) con el rol `cliente`.

| Columna | Tipo | Nulo | Default | Notas |
|---|---|---|---|---|
| `id` | uuid | no | | PK y FK → `auth.users.id` (on delete cascade) |
| `nombre` | text | no | | Al crearse toma el email |
| `rol` | rol_usuario | no | `'cliente'` | |
| `cliente_id` | bigint | sí | | FK → `clientes.id`; solo para rol `cliente` |
| `telefono` | text | sí | | |

---

## Catálogos

### `tipos_area`
| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `id` | bigint | no | PK identity |
| `nombre` | text | no | Único |

### `checklist_items`
| Columna | Tipo | Nulo | Default | Notas |
|---|---|---|---|---|
| `id` | bigint | no | identity | PK |
| `tipo_area_id` | bigint | no | | FK → `tipos_area.id` (on delete cascade) |
| `descripcion` | text | no | | |
| `orden` | int | sí | `0` | Orden de aparición |

**Datos cargados** (del *CheckList de Inspección de áreas*):

| Tipo de área | Ítems |
|---|---|
| Cocina | Superficies limpias · Manejo de residuos · Alimentos protegidos · Drenajes limpios · Ausencia de plagas |
| Comedor | Mesas limpias · Control de residuos · Sin plagas visibles · Higiene general · Control de bandejas |
| Oficinas | Orden y limpieza · Sin plagas · Basureros controlados · Ventilación adecuada · Sin alimentos expuestos |
| Almacén de Alimentos | Productos elevados · FIFO aplicado · Empaques intactos · Sin contaminación · Control de humedad |
| Baños | Limpieza adecuada · Drenajes limpios · Sin insectos · Insumos disponibles · Sin olores |
| Parqueo | Sin basura acumulada · Sin agua estancada · Control de maleza · Drenajes libres · Iluminación |
| Salón Multiusos | Limpieza general · Sin plagas · Basureros adecuados · Ventilación · Orden |

---

### `plagas`
Catálogo de plagas (`migracion_plagas.sql`). RLS: select para autenticados, escritura solo `es_admin()`.

| Columna | Tipo | Nulo | Default | Notas |
|---|---|---|---|---|
| `id` | bigint | no | identity | PK |
| `nombre` | text | no | | Único |
| `descripcion` | text | sí | | |
| `activa` | boolean | no | `true` | Las inactivas no se ofrecen en los formularios |
| `created_at` | timestamptz | sí | `now()` | |

`solicitudes.plagas` y `aplicaciones.plaga_objetivo` guardan el nombre como texto, no una FK.

### `productos`
Catálogo de productos aplicados (`migracion_productos.sql`). RLS: select para autenticados, escritura solo `es_admin()`.

| Columna | Tipo | Nulo | Default | Notas |
|---|---|---|---|---|
| `id` | bigint | no | identity | PK |
| `nombre` | text | no | | Único |
| `ingrediente_activo` | text | sí | | |
| `dosis_sugerida` | text | sí | | |
| `antidoto` | text | sí | | Se imprime en el certificado (`migracion_certificado.sql`) |
| `metodo` | text | sí | | Aspersión, Nebulización, Cebo o Gel |
| `registro_sanitario` | text | sí | | |
| `activo` | boolean | no | `true` | |
| `created_at` | timestamptz | sí | `now()` | |

`aplicaciones` guarda `producto`, `ingrediente_activo`, `dosis` y `metodo` como texto (copiados del catálogo al registrar), no una FK.

---

## 1. Solicitud

### `solicitudes`
| Columna | Tipo | Nulo | Default | Notas |
|---|---|---|---|---|
| `id` | bigint | no | identity | PK |
| `cliente_id` | bigint | no | | FK → `clientes.id` |
| `sede_id` | bigint | sí | | FK → `sedes.id` |
| `solicitado_por` | uuid | sí | `auth.uid()` | FK → `perfiles.id` |
| `descripcion` | text | no | | Problema reportado |
| `plagas` | text | sí | | Cucarachas, roedores... |
| `frecuencia` | text | sí | | Única, Semanal, Mensual... |
| `fecha_preferida` | date | sí | | |
| `estado` | estado_solicitud | no | `'pendiente'` | |
| `created_at` | timestamptz | sí | `now()` | |

---

## 2. Evaluación

### `evaluaciones`
Encabezado del checklist (Lugar, Team Líder, Fecha, Hora).

| Columna | Tipo | Nulo | Default | Notas |
|---|---|---|---|---|
| `id` | bigint | no | identity | PK |
| `solicitud_id` | bigint | no | | FK → `solicitudes.id` (on delete cascade) |
| `team_lider_id` | uuid | sí | | FK → `perfiles.id` |
| `fecha` | date | no | `current_date` | |
| `hora` | time | sí | | |
| `observaciones_generales` | text | sí | | |
| `completada` | boolean | sí | `false` | Al finalizar, la solicitud pasa a `evaluada` |

### `evaluacion_respuestas`
Una fila por cada ítem del checklist en cada área.

| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `id` | bigint | no | PK identity |
| `evaluacion_id` | bigint | no | FK → `evaluaciones.id` (on delete cascade) |
| `area_id` | bigint | no | FK → `areas.id` |
| `item_id` | bigint | no | FK → `checklist_items.id` |
| `ok` | boolean | sí | `true` = Ok · `false` = No · `null` = N/A |
| `observaciones` | text | sí | |
| `foto_url` | text | sí | |

**Restricción única:** (`evaluacion_id`, `area_id`, `item_id`). Se guarda con `upsert`.

---

## 3. Factura

### `facturas`
| Columna | Tipo | Nulo | Default | Notas |
|---|---|---|---|---|
| `id` | bigint | no | identity | PK |
| `solicitud_id` | bigint | no | | FK → `solicitudes.id` |
| `numero` | text | sí | `siguiente_numero_factura()` | Único; número interno correlativo `FC-0000001` (`migracion_ncf.sql`; las anteriores quedaron como `FAC-000X`) |
| `ncf_tipo` | text | sí | | Tipo de comprobante elegido (B01, B02, B14, B15, B16); se hereda de `clientes.tipo_ncf` si el cliente exige NCF |
| `ncf` | text | sí | | Único. NCF asignado al emitir (ej. `B0100000001`); se conserva aunque la factura se anule |
| `ncf_vence` | date | sí | | Vencimiento de la secuencia usada |
| `fecha` | date | no | `current_date` | |
| `subtotal` | numeric(12,2) | no | `0` | |
| `impuesto_pct` | numeric(5,2) | no | `18` | ITBIS |
| `impuesto` | numeric(12,2) | | **generada** | `round(subtotal * impuesto_pct / 100, 2)` |
| `total` | numeric(12,2) | | **generada** | `subtotal + impuesto` |
| `estado` | estado_factura | no | `'borrador'` | |
| `created_at` | timestamptz | sí | `now()` | |

### `factura_lineas`
| Columna | Tipo | Nulo | Default | Notas |
|---|---|---|---|---|
| `id` | bigint | no | identity | PK |
| `factura_id` | bigint | no | | FK → `facturas.id` (on delete cascade) |
| `area_id` | bigint | sí | | FK → `areas.id` |
| `descripcion` | text | no | | |
| `cantidad` | numeric(10,2) | no | `1` | |
| `precio_unitario` | numeric(12,2) | no | | |
| `importe` | numeric(12,2) | | **generada** | `cantidad * precio_unitario` |

> Las columnas **generadas** no se insertan ni actualizan: Postgres las calcula.
> Hay que actualizar `facturas.subtotal` con la suma de `factura_lineas.importe` cada vez que cambien las líneas.
> `facturas.cotizacion_id` (FK → `cotizaciones.id`, nullable) guarda la cotización aprobada de la que salió la factura; las líneas se copian de ella.

## 2b. Cotización (entre evaluación y factura)

Flujo: `borrador` → `enviada` → `aprobada` / `rechazada` (o `anulada`). Solo una cotización vigente (borrador, enviada o aprobada) por solicitud. La factura solo se genera desde una cotización `aprobada`.

### `cotizaciones`
| Columna | Tipo | Nulo | Default | Notas |
|---|---|---|---|---|
| `id` | bigint | no | identity | PK |
| `solicitud_id` | bigint | no | | FK → `solicitudes.id` |
| `numero` | text | sí | `siguiente_numero_cotizacion()` | Único; `CT-0000001` |
| `fecha` | date | no | `current_date` | |
| `vigencia_dias` | int | no | `15` | 1 a 365; vence `fecha + vigencia_dias` |
| `notas` | text | sí | | Notas y condiciones |
| `subtotal` | numeric(12,2) | no | `0` | Se recalcula desde las líneas |
| `impuesto_pct` | numeric(5,2) | no | `18` | ITBIS |
| `impuesto` | numeric(12,2) | | **generada** | `round(subtotal * impuesto_pct / 100, 2)` |
| `total` | numeric(12,2) | | **generada** | `subtotal + impuesto` |
| `estado` | text | no | `'borrador'` | check: borrador, enviada, aprobada, rechazada, anulada |
| `motivo_rechazo` | text | sí | | |
| `respondida_at` | timestamptz | sí | | Cuando se aprobó o rechazó |
| `created_at` | timestamptz | sí | `now()` | |

### `cotizacion_lineas`
Igual que `factura_lineas` (`cotizacion_id`, `area_id`, `descripcion`, `cantidad`, `precio_unitario`, `importe` **generada**).

---

### `ncf_secuencias`
Secuencias de NCF autorizadas por la DGII. RLS: solo `es_admin()`.

| Columna | Tipo | Nulo | Default | Notas |
|---|---|---|---|---|
| `id` | bigint | no | identity | PK |
| `tipo` | text | no | | B01, B02, B03, B04, B11–B17 |
| `desde` / `hasta` | bigint | no | | Rango autorizado (1 a 99,999,999) |
| `siguiente` | bigint | no | | Próximo número a usar (`hasta + 1` = agotada) |
| `vence` | date | no | | Fecha de vencimiento |
| `activa` | boolean | no | `true` | |
| `created_at` | timestamptz | sí | `now()` | |

El NCF completo es `tipo` + número con 8 dígitos (`B0100000001`).

## 4. Servicio (Reporte de visita)

### `servicios`
Encabezado del *Reporte de visita control de plagas*.

| Columna | Tipo | Nulo | Default | Notas |
|---|---|---|---|---|
| `id` | bigint | no | identity | PK |
| `factura_id` | bigint | no | | FK → `facturas.id` |
| `sede_id` | bigint | sí | | FK → `sedes.id` (Ubicación / Departamento) |
| `frecuencia` | text | sí | | |
| `receptor_nombre` | text | sí | | Personal receptor del servicio |
| `receptor_firma_url` | text | sí | | Ruta de la firma en el bucket `evidencias` (`servicio_<id>/firma_<ts>.png`), no una URL |
| `estado` | text | no | `'programado'` | programado · en_curso · terminado |
| `resumen_enviado_at` | timestamptz | sí | | Cuándo se envió el resumen al cliente |
| `created_at` | timestamptz | sí | `now()` | |

### `servicio_personal`
Supervisores técnicos y técnicos aplicadores.

| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `servicio_id` | bigint | no | FK → `servicios.id` (on delete cascade) |
| `perfil_id` | uuid | no | FK → `perfiles.id` |
| `funcion` | text | no | `'supervisor'` o `'aplicador'` |

**PK compuesta:** (`servicio_id`, `perfil_id`, `funcion`).

### `servicio_visitas`
Cada fecha del servicio (ej.: 30-4-2026, 2-5-2026, 4-5-2026 noche).

| Columna | Tipo | Nulo | Default | Notas |
|---|---|---|---|---|
| `id` | bigint | no | identity | PK |
| `servicio_id` | bigint | no | | FK → `servicios.id` (on delete cascade) |
| `fecha` | date | no | | |
| `turno` | turno | no | `'dia'` | |

### `aplicaciones`
Productos aplicados en cada visita. No están en el reporte original; se agregan por normativa.

| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `id` | bigint | no | PK identity |
| `visita_id` | bigint | no | FK → `servicio_visitas.id` (on delete cascade) |
| `area_id` | bigint | sí | FK → `areas.id` |
| `producto` | text | no | |
| `ingrediente_activo` | text | sí | |
| `dosis` | text | sí | |
| `plaga_objetivo` | text | sí | |
| `metodo` | text | sí | Aspersión, nebulización, cebo, gel |

### `hallazgos`
Filas de la tabla *Informe servicios control de plagas*.

| Columna | Tipo | Nulo | Default | Notas |
|---|---|---|---|---|
| `id` | bigint | no | identity | PK |
| `visita_id` | bigint | no | | FK → `servicio_visitas.id` (on delete cascade); da fecha y turno |
| `area_id` | bigint | no | | FK → `areas.id` (Área observada) |
| `hallazgo` | text | no | | Hallazgos detectados durante el servicio técnico |
| `recomendacion` | text | sí | | Recomendaciones técnicas inmediatas |
| `supervisor_id` | uuid | sí | | FK → `perfiles.id` |
| `receptor_nombre` | text | sí | | Personal receptor del servicio |
| `created_at` | timestamptz | sí | `now()` | |

### `hallazgo_fotos`
| Columna | Tipo | Nulo | Notas |
|---|---|---|---|
| `id` | bigint | no | PK identity |
| `hallazgo_id` | bigint | no | FK → `hallazgos.id` (on delete cascade) |
| `storage_path` | text | no | Ruta en el bucket `evidencias` |

---

## Correspondencia con el reporte en papel

| Campo del reporte Cleanerfumi | Origen en la BD |
|---|---|
| Cliente | `clientes.nombre` (vía `servicios → facturas → solicitudes`) |
| Departamento / Ubicación | `sedes.nombre` |
| Personal receptor del servicio | `servicios.receptor_nombre` |
| Supervisores técnicos | `servicio_personal` con `funcion = 'supervisor'` |
| Técnico aplicador | `servicio_personal` con `funcion = 'aplicador'` |
| Fecha del servicio | `servicio_visitas.fecha` + `turno` |
| Frecuencia | `servicios.frecuencia` |
| Área observada | `hallazgos.area_id → areas.nombre` |
| Fecha servicio / Turno | `hallazgos.visita_id → servicio_visitas` |
| Hallazgos detectados | `hallazgos.hallazgo` |
| Evidencia (imágenes) | `hallazgo_fotos.storage_path` |
| Recomendaciones técnicas inmediatas | `hallazgos.recomendacion` |
| Supervisor técnico | `hallazgos.supervisor_id → perfiles.nombre` |
| Personal receptor (por fila) | `hallazgos.receptor_nombre` |

---

## Funciones y triggers

| Nombre | Tipo | Qué hace |
|---|---|---|
| `crear_perfil()` | trigger function | Inserta en `perfiles` (rol `cliente`) cuando se crea un usuario en `auth.users` |
| `al_crear_usuario` | trigger | `after insert on auth.users` → `crear_perfil()` |
| `es_empleado()` | `boolean` | `true` si el rol del usuario actual no es `cliente` |
| `mi_cliente()` | `bigint` | `cliente_id` del usuario actual |
| `siguiente_numero_factura()` | `text` | Devuelve `FC-0000001`, `FC-0000002`... con la secuencia `factura_numero_seq` (`migracion_ncf.sql`) |
| `siguiente_numero_cotizacion()` | `text` | Devuelve `CT-0000001`... con la secuencia `cotizacion_numero_seq` |
| `responder_cotizacion(p_cotizacion, p_aprobar, p_motivo)` | `void` | El cliente aprueba o rechaza una cotización `enviada` de su empresa (`migracion_cotizaciones.sql`) |
| `asignar_ncf(p_factura)` | `text` | Solo admin. Toma el siguiente número de una secuencia de NCF vigente (bloquea la fila), lo guarda en la factura y lo devuelve; es idempotente |
| `es_admin()` | `boolean` | `true` si el usuario actual tiene rol `admin` |
| `nombres_servicio(p_servicio)` | `table(perfil_id, nombre)` | Nombres del personal y supervisores de un servicio; empleados siempre, clientes solo de sus servicios con factura no borrador |
| `proteger_cambio_rol()` | trigger function | Impide que un no-admin cambie `rol` o `cliente_id` en `perfiles` (`migracion_perfiles_rol.sql`) |
| `trg_proteger_cambio_rol` | trigger | `before update on perfiles` → `proteger_cambio_rol()` |

Todas son `security definer` con `search_path = public`.

## Seguridad (RLS)

RLS está activo en **todas** las tablas.

**Empleados** (admin, supervisor, tecnico): la política `"empleados todo"` les da todos los permisos en todas las tablas, con la condición `es_empleado()`.

**Clientes:**

| Tabla | Permiso | Condición |
|---|---|---|
| `tipos_area`, `checklist_items` | select | Cualquier usuario autenticado |
| `perfiles` | select | Solo su propio perfil |
| `clientes` | select | `id = mi_cliente()` |
| `sedes` | select | `cliente_id = mi_cliente()` |
| `areas` | select | Áreas de sus sedes |
| `solicitudes` | select, **insert** | `cliente_id = mi_cliente()` |
| `evaluaciones` | select | De sus solicitudes |
| `facturas` | select | De sus solicitudes y `estado <> 'borrador'` |
| `cotizaciones` | select | De sus solicitudes y `estado <> 'borrador'`; responde con `responder_cotizacion()` (no tiene update directo) |
| `cotizacion_lineas` | select | En cadena: solo si puede ver la cotización |
| `factura_lineas`, `servicios`, `servicio_visitas`, `hallazgos`, `hallazgo_fotos`, `aplicaciones` | select | En cadena: solo si puede ver el registro padre |

`evaluacion_respuestas` y `servicio_personal`: select en cadena, solo si puede ver el registro padre (`migracion_servicio_rls.sql`).

Cada usuario puede actualizar su propia fila de `perfiles` (`migracion_perfil_propio.sql`); el trigger `trg_proteger_cambio_rol` le impide cambiar su rol o empresa. Un cliente solo ve su propio `perfiles`; para los nombres del personal de un servicio usa la función `nombres_servicio(p_servicio)` (`migracion_resumen.sql`).

## Storage

| Bucket | Público | Políticas |
|---|---|---|
| `evidencias` | No | Empleados pueden subir (insert); usuarios autenticados pueden ver (select) |

Ruta sugerida para las fotos: `servicio_<id>/hallazgo_<id>/<nombre>.jpg`. Para mostrarlas, usa `createSignedUrl()`, porque el bucket es privado.
## Usuarios en entorno controlado (`migracion_superusuario.sql`)

- `perfiles.es_superusuario` (boolean, default `false`): un superusuario es un `admin` con esta marca. Solo otro superusuario (o el SQL Editor) puede cambiarla.
- `invitaciones` (`email` único en minúsculas, `nombre`, `rol`, `cliente_id`, `creada_por`, `usada_at`): correos autorizados a registrarse. RLS: solo `es_superusuario()`.
- `es_superusuario()`: `true` si el usuario actual es admin con la marca.
- Trigger `antes_de_crear_usuario` (before insert en `auth.users` → `validar_invitacion()`): rechaza el registro de correos sin invitación pendiente. Tampoco se pueden crear usuarios desde el panel de Supabase sin invitación previa.
- `crear_perfil()` toma rol, empresa y nombre de la invitación y la marca como usada.
