# Estructura de la base de datos – Cleanerfumi

Base de datos en **Supabase (Postgres 17)**, esquema `public`.
El script que la crea es `esquema_fumigacion.sql`.

## Procesos independientes (`migracion_independiente.sql`)

Inspección, cotización, factura y servicio **no dependen unos de otros**. Cada documento lleva su propio `cliente_id` (obligatorio) y `sede_id` (opcional); `solicitud_id`, `inspeccion_id`, `cotizacion_id`, `factura_id` y `contrato_id` son vínculos **opcionales** que se asocian a mano y deben ser del mismo cliente (lo validan triggers). Ningún proceso cambia el estado de otro: `solicitudes.estado` ya no avanza solo, y `facturada` y `en_servicio` quedan sin uso. La condición de un servicio nueva es `independiente`; `factura`, `contrato` y `sin_documento` se conservan para los datos existentes y los contratos. La tabla de abajo lista las tablas por proceso, no un orden obligatorio.

## Tablas por proceso

| Proceso | Tablas |
|---|---|
| Catálogos | `tipos_area`, `checklist_items` |
| Clientes y usuarios | `clientes`, `sedes`, `areas`, `perfiles` |
| 1. Solicitud | `solicitudes` |
| 2. Inspección | `inspecciones`, `inspeccion_areas`, `inspeccion_items`, `inspeccion_item_fotos` |
| 2b. Cotización | `cotizaciones`, `cotizacion_lineas` (`migracion_cotizaciones.sql`) |
| Contratos | `contratos`, `servicio_autorizaciones`, `factura_excepciones` (`migracion_contratos.sql`) |
| 3. Factura | `facturas`, `factura_lineas` |
| 4. Servicio | `servicios`, `servicio_personal`, `servicio_visitas`, `aplicaciones`, `hallazgos`, `hallazgo_fotos` |
| Agenda | `programaciones`, `actividades`, `actividad_personal` y columnas nuevas de `servicio_visitas` y `perfiles` (`migracion_agenda.sql`) |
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


    solicitudes ||--o{ inspecciones : "asocia (opcional)"
    inspecciones ||--o{ inspeccion_areas : secciones
    inspeccion_areas ||--o{ inspeccion_items : items
    inspecciones ||--o{ servicios : "origen (opcional)"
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

    clientes ||--o{ contratos : "tiene"
    contratos ||--o{ solicitudes : "origina"
    contratos ||--o{ servicios : "servicio del mes"
    contratos ||--o{ facturas : "facturación mensual"
    clientes ||--o{ servicios : "cliente_id"
    clientes ||--o{ facturas : "cliente_id"
    facturas ||--o{ servicio_visitas : "cobra"
    servicios ||--o| servicio_autorizaciones : "sin documento"
    facturas ||--o| factura_excepciones : "sin cotización"
    servicios ||--o{ programaciones : "se repite en"
    programaciones ||--o{ servicio_visitas : "genera"
    actividades ||--o{ actividad_personal : asigna
    perfiles ||--o{ actividad_personal : participa
    perfiles ||--o{ actividades : "creada_por"
```

## Tipos (enums)

| Tipo | Valores |
|---|---|
| `rol_usuario` | `admin`, `supervisor`, `tecnico`, `cliente` |
| `estado_solicitud` | `pendiente`, `en_evaluacion`, `evaluada`, `facturada`, `en_servicio`, `completada`, `cancelada` |
| `turno` | `dia`, `noche` |
| `estado_factura` | `borrador`, `emitida`, `pagada`, `anulada` |

**Estado de una solicitud:** se cambia a mano (admin y supervisor). Valores en uso: `pendiente`, `en_evaluacion`, `evaluada`, `completada`, `cancelada`. `facturada` y `en_servicio` siguen en el enum pero ya no se asignan.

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
| `equipo_habitual` | text | sí | | `completo`, `a` o `b`; solo informativo (`migracion_agenda.sql`) |
| `es_superusuario` | boolean | no | `false` | Ver «Usuarios en entorno controlado» |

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

## 2. Inspección (unifica check list y evaluación)

La evaluación se eliminó (`migracion_inspeccion_unificada.sql`, que borra `evaluaciones` y `evaluacion_respuestas`): la **inspección** (`/checklist`, tablas `inspecciones`, `inspeccion_areas`, `inspeccion_items`, `inspeccion_item_fotos`, ver «Check list de inspección» abajo) es el único proceso de diagnóstico. Novedades de esta migración:

- `inspecciones.solicitud_id`: vínculo opcional a una solicitud del mismo cliente (se desvincula si cambia el cliente).
- `inspeccion_areas.area_id`: área real de la sede (`areas.id`, misma sede y mismo `tipo_area_id` que la sección); opcional. Permite convertir un ítem «No» en hallazgo del servicio.
- `servicios.inspeccion_id`: inspección de la que nació el servicio (botón «Crear servicio» en una inspección finalizada con ítems «No»).
- `cotizaciones.inspeccion_id` reemplaza a `cotizaciones.evaluacion_id`.
- `hallazgos.inspeccion_item_id` (ítem «No» de origen) y el plan de acción: `plan_estado` (`pendiente`, `en_proceso`, `cumplido`), `plan_fecha`, `plan_responsable`, `plan_observaciones`.

## 3. Factura

### `facturas`
| Columna | Tipo | Nulo | Default | Notas |
|---|---|---|---|---|
| `id` | bigint | no | identity | PK |
| `solicitud_id` | bigint | sí | | FK → `solicitudes.id`; vínculo opcional |
| `cliente_id` | bigint | no | | FK → `clientes.id`; completado y validado por trigger |
| `sede_id` | bigint | sí | | FK → `sedes.id`; debe ser del cliente (`migracion_independiente.sql`) |
| `contrato_id` | bigint | sí | | FK → `contratos.id` |
| `periodo_desde` / `periodo_hasta` | date | sí | | Período facturado de un contrato; único por contrato mientras la factura no esté anulada |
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

## 2b. Cotización

Estados propios: `borrador` → `enviada` → `aprobada` / `rechazada` (o `anulada`). Es independiente de la inspección y de la factura; se puede asociar a una solicitud o inspección de forma opcional.

### `cotizaciones`
| Columna | Tipo | Nulo | Default | Notas |
|---|---|---|---|---|
| `id` | bigint | no | identity | PK |
| `solicitud_id` | bigint | sí | | FK → `solicitudes.id`; vínculo opcional |
| `inspeccion_id` | bigint | sí | | FK → `inspecciones.id` (on delete set null); vínculo opcional |
| `cliente_id` | bigint | no | | FK → `clientes.id`; completado desde la solicitud o inspección si falta |
| `sede_id` | bigint | sí | | FK → `sedes.id`; debe ser del cliente |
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
| `factura_id` | bigint | sí | | FK → `facturas.id`; null en servicios de contrato y sin documento |
| `sede_id` | bigint | sí | | FK → `sedes.id` (Ubicación / Departamento) |
| `frecuencia` | text | sí | | |
| `receptor_nombre` | text | sí | | Personal receptor del servicio |
| `receptor_firma_url` | text | sí | | Ruta de la firma en el bucket `evidencias` (`servicio_<id>/firma_<ts>.png`), no una URL |
| `estado` | text | no | `'programado'` | programado · en_curso · terminado |
| `cliente_id` | bigint | no | | FK → `clientes.id`. Completado por trigger si el insert no lo trae (`migracion_contratos.sql`) |
| `solicitud_id` | bigint | sí | | FK → `solicitudes.id`; null en servicios de contrato |
| `contrato_id` | bigint | sí | | FK → `contratos.id` |
| `periodo` | date | sí | | Primer día del mes del servicio de contrato |
| `condicion` | text | no | `'independiente'` | `independiente` (nuevo), `factura`, `contrato` o `sin_documento`. Ya no se exige `factura_id`; `contrato` exige contrato y período. Un `sin_documento` conserva su condición aunque luego se documente; «por documentar» = `sin_documento` con `factura_id` nulo |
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
| `hora_inicio` | time | sí | | Agenda (`migracion_agenda.sql`) |
| `hora_fin` | time | sí | | Mayor que `hora_inicio`; sin fin se asume 1 hora para los conflictos |
| `equipo` | text | no | `'completo'` | `completo`, `a` o `b` |
| `estado` | text | no | `'programada'` | `programada`, `realizada`, `reprogramada`, `cancelada`. Las visitas anteriores a la migración quedaron `realizada` |
| `programacion_id` | bigint | sí | | FK → `programaciones.id` (on delete set null); null si se registró a mano |

| `factura_id` | bigint | sí | | FK → `facturas.id` (on delete set null): factura en la que se cobró la visita. Se libera al anular la factura |

> Las visitas generadas por una programación nacen `programada`. Los reportes, el certificado y los conteos deben considerar solo `realizada`.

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

## Contratos y servicios sin documento (`migracion_contratos.sql` y `migracion_contratos_rls.sql`)

Cada servicio tiene una **condición comercial**: `factura` (flujo habitual), `contrato` (cliente con contrato vigente, sin cotización; se cobra por factura mensual o bajo demanda) o `sin_documento` (ejecutado antes de tener cotización o factura, autorizado por admin o supervisor con motivo). El estado de la solicitud refleja el avance operativo; el estado de cobro se deriva de las facturas y nunca debe retroceder una solicitud.

### `contratos`
| Columna | Tipo | Nulo | Default | Notas |
|---|---|---|---|---|
| `id` | bigint | no | identity | PK |
| `cliente_id` | bigint | no | | FK → `clientes.id` |
| `sede_id` | bigint | sí | | FK → `sedes.id`; null = todas las sedes |
| `nombre` | text | no | | |
| `vigente_desde` / `vigente_hasta` | date | no / sí | | null = sin fin |
| `modalidad_cobro` | text | no | `'cuota_fija'` | `cuota_fija`, `por_visita`, `manual` |
| `tarifa` | numeric(12,2) | no | `0` | Monto mensual o por visita según la modalidad |
| `impuesto_pct` | numeric(5,2) | no | `18` | ITBIS |
| `ciclo_facturacion` | text | no | `'mensual'` | `mensual` o `bajo_demanda` |
| `dia_corte` | int | sí | | 1 a 31; null = fin de mes |
| `activo` | boolean | no | `true` | |
| `notas` | text | sí | | |
| `created_at` | timestamptz | sí | `now()` | |

`solicitudes` agrega `contrato_id` (FK → `contratos.id`) y `origen` (`cliente`, `contrato`, `interno`). Un trigger valida que el contrato sea del mismo cliente de la solicitud.

### `servicio_autorizaciones`
Una fila por servicio `sin_documento`: `servicio_id` (PK), `motivo` (mínimo 5 caracteres), `autorizado_por` (FK → `perfiles.id`), `autorizado_at`. Solo empleados: el cliente no ve el motivo. Un trigger diferido exige que todo servicio `sin_documento` tenga su autorización al cerrar la transacción; por eso se crea con la función `iniciar_servicio_autorizado()`.

### `factura_excepciones`
Una fila por factura emitida sin cotización: `factura_id` (PK), `sin_cotizacion_motivo`, `registrado_por`, `registrado_at`. Solo empleados (escribe solo admin).

### Vistas (`security_invoker`, solo empleados)
- `servicios_por_documentar`: servicios `sin_documento` sin factura, con cliente, sede, motivo y `dias` desde la autorización.
- `visitas_por_facturar`: visitas `realizada` sin `factura_id` de servicios de contrato, o sin documento aún sin factura.

---

## Agenda (`migracion_agenda.sql`)

La agenda une dos fuentes: `servicio_visitas` (visitas de servicio, con su cliente vía servicio → factura → solicitud) y `actividades` (reuniones, capacitaciones, mantenimiento). No guarda montos.

### `programaciones`
Patrón de repetición de un servicio. Cada ocurrencia se materializa como una fila de `servicio_visitas`.

| Columna | Tipo | Nulo | Default | Notas |
|---|---|---|---|---|
| `id` | bigint | no | identity | PK |
| `servicio_id` | bigint | sí | | FK → `servicios.id` (on delete cascade); null en programaciones de contrato (`migracion_contratos_rls.sql`) |
| `contrato_id` | bigint | sí | | FK → `contratos.id`; las visitas se generan dentro del servicio mensual del contrato (`migracion_contratos_rls.sql`) |
| `sede_id` | bigint | sí | | FK → `sedes.id`; sede de las visitas cuando el contrato cubre todas las sedes (`migracion_contratos_fase2.sql`) |
| `regla` | jsonb | no | | `semanal`, `mensual_posicion`, `mensual_dia` o `ultimo_dia_mes` |
| `hora_inicio` / `hora_fin` | time | sí | | |
| `turno` | turno | no | `'dia'` | |
| `equipo` | text | no | `'completo'` | `completo`, `a`, `b` |
| `vigente_desde` | date | no | | |
| `vigente_hasta` | date | sí | | null = sin fin |
| `activa` | boolean | no | `true` | |
| `generada_hasta` | date | sí | | Hasta dónde se generaron visitas |
| `created_at` | timestamptz | sí | `now()` | |

### `actividades`
| Columna | Tipo | Nulo | Default | Notas |
|---|---|---|---|---|
| `id` | bigint | no | identity | PK |
| `titulo` | text | no | | |
| `tipo` | text | no | | `reunion`, `capacitacion`, `mantenimiento`, `otro` |
| `fecha` | date | no | | |
| `hora_inicio` / `hora_fin` | time | sí | | |
| `equipo` | text | no | `'completo'` | |
| `estado` | text | no | `'programada'` | `programada`, `realizada`, `reprogramada`, `cancelada` |
| `notas` | text | sí | | |
| `serie_id` | uuid | sí | | Agrupa las ocurrencias de una serie |
| `regla_recurrencia` | jsonb | sí | | Misma estructura que `programaciones.regla` |
| `creada_por` | uuid | sí | `auth.uid()` | FK → `perfiles.id` |
| `created_at` | timestamptz | sí | `now()` | |

### `actividad_personal`
PK (`actividad_id`, `perfil_id`); FK → `actividades.id` (on delete cascade) y `perfiles.id`.

**Reglas de conflicto** (también aplicadas por triggers): se ignoran las canceladas y los eventos sin hora de inicio. El equipo `completo` bloquea cualquier evento que no sea reunión; los equipos A y B pueden coincidir; un mismo equipo no se solapa; las reuniones no se solapan entre sí pero sí con eventos operativos. Un conflicto lanza una excepción con `errcode = 'AG001'` y un mensaje en español.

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
| `servicio_de_contrato(p_contrato, p_sede, p_periodo)` | `bigint` | Solo admin y supervisor. Devuelve o crea el servicio `contrato` de un mes y sede; valida contrato activo, vigencia y sede del cliente; falla si el servicio del mes ya está terminado (`migracion_contratos_fase2.sql`) |
| `iniciar_servicio_autorizado(p_solicitud, p_motivo)` | `bigint` | Solo admin y supervisor. En una transacción crea el servicio `sin_documento` de una solicitud evaluada, registra la autorización y pasa la solicitud a `en_servicio` (`migracion_contratos_rls.sql`) |
| `completar_origen_cotizacion()` | trigger function | Completa `cliente_id` y `sede_id` desde la solicitud o inspección asociada y rechazan vínculos de otro cliente o una sede ajena (`migracion_independiente.sql`) |
| `completar_cliente_factura()` / `completar_cliente_servicio()` | trigger function | Completan `cliente_id` (y `sede_id` en la factura) si faltan y rechazan que no coincida con la solicitud, la cotización, el contrato o la factura. El servicio ya no hereda la solicitud de su factura |
| `validar_solicitud_contrato()` | trigger function | El contrato de una solicitud debe ser del mismo cliente |
| `liberar_visitas_factura()` | trigger function | Al anular una factura, pone `factura_id = null` en sus visitas |
| `es_gestor()` | `boolean` | `true` si el usuario actual es admin o supervisor (escribe en la agenda) |
| `fin_efectivo(inicio, fin)` | `time` | Hora de fin para conflictos: sin fin válido, inicio + 1 hora |
| `hay_conflicto_agenda(fecha, inicio, fin, equipo, es_reunion, ignorar_visita, ignorar_actividad)` | `text` | Mensaje del primer conflicto o `null`. Solo empleados |
| `validar_conflicto_visita()` / `validar_conflicto_actividad()` | trigger function | Rechazan solapamientos (con bloqueo por fecha contra condiciones de carrera); triggers `trg_conflicto_visita` y `trg_conflicto_actividad` |
| `turnos_noche_periodo(desde, hasta)` | `table(perfil_id, nombre, turnos, fechas)` | Turnos de noche realizados por persona, según `servicio_personal`. Admin y supervisor ven a todos; el técnico solo a sí mismo |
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
| `facturas` | select | `cliente_id = mi_cliente()` y `estado <> 'borrador'` |
| `cotizaciones` | select | `cliente_id = mi_cliente()` y `estado <> 'borrador'`; responde con `responder_cotizacion()` (no tiene update directo) |
| `cotizacion_lineas` | select | En cadena: solo si puede ver la cotización |
| `factura_lineas`, `servicios`, `servicio_visitas`, `hallazgos`, `hallazgo_fotos`, `aplicaciones` | select | En cadena: solo si puede ver el registro padre |

**Servicios y facturas por `cliente_id`** (`migracion_contratos_rls.sql`): el cliente ve sus facturas no borrador (`cliente_id = mi_cliente()`) y sus servicios terminados, o cuya factura ya puede ver. Las tablas hijas (`servicio_visitas`, `aplicaciones`, `hallazgos`, `hallazgo_fotos`, `factura_lineas`) siguen en cadena. `contratos`: empleados leen, solo admin escribe, el cliente ve los suyos. `servicio_autorizaciones` y `factura_excepciones`: solo empleados. Las vistas devuelven filas solo a empleados.

`programaciones`, `actividades` y `actividad_personal`: los empleados leen; solo `es_gestor()` (admin y supervisor) escribe; los clientes no tienen acceso. `servicio_visitas` conserva sus políticas: las columnas nuevas (`equipo`, `programacion_id`, horas) son legibles por un cliente solo para visitas de su empresa; la pantalla del cliente no las muestra.

`servicio_personal`: select en cadena, solo si puede ver el servicio (`migracion_servicio_rls.sql`).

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

## Check list de inspección (`migracion_checklist.sql`)

Inspección independiente de solicitudes, cotizaciones y facturas, para cualquier cliente y sede.

- `inspecciones`: `numero` único (`CF-CHECK-100001`, de la secuencia `inspeccion_numero_seq` vía `siguiente_numero_inspeccion()`), `cliente_id`, `sede_id`, `team_leader_id` y `team_leader_nombre` (copia del nombre, porque el cliente no lee `perfiles`), `creado_por`, `estado` (`borrador` / `finalizada`), `fecha_hora` (`now()` del servidor), `finalizada_at` y **un solo par de firmas**: `nombre_realizo`, `firma_realizo_url`, `firma_realizo_at`, `nombre_recibio`, `firma_recibio_url`, `firma_recibio_at` (rutas del bucket `evidencias`, `checklist_<uuid>/firma_<rol>_<ts>.png`). Un `check` exige nombres y firmas cuando está finalizada.
- `inspeccion_areas`: sección copiada del catálogo (`tipo_area_id`, `area_nombre`, `no_aplica`, `orden`).
- `inspeccion_items`: `item_id`, `item` (texto copiado), `resultado` (`ok` / `no` / null), `observaciones`, `recomendaciones` (`migracion_checklist_recomendaciones.sql`; obligatoria con «No», igual que las observaciones), `orden`.
- `inspeccion_sedes` (`migracion_checklist_sedes.sql`): `inspeccion_id`, `sede_id`, `orden` (PK compuesta). Un check list puede cubrir varias sedes del mismo cliente; `inspecciones.sede_id` es la sede principal (la primera, orden 0) y `guardar_inspeccion()` recibe `sede_ids`. RLS: empleados todo; el cliente ve las de sus check list finalizados.
- `guardar_inspeccion(p_id, p_datos jsonb, p_finalizar)`: crea o actualiza todo en una transacción (borra y reinserta secciones e ítems); solo empleados; no modifica una inspección finalizada.
- RLS: empleados todo; el cliente solo lee las **finalizadas** de su empresa (`cliente_id = mi_cliente()`), también en las tablas hijas.

- `inspeccion_item_fotos` (`migracion_checklist_fotos.sql`, ejecutar después de `migracion_checklist.sql`): hasta 5 fotos por ítem (`inspeccion_item_id`, `storage_path` en el bucket `evidencias`, `checklist_<uuid>/foto_<ts>_<n>.jpg`). La misma migración redefine `guardar_inspeccion()` para guardar `item.fotos` (arreglo de rutas). Mismas políticas RLS que los ítems.

**Envíos** (`migracion_checklist_envios.sql`, ejecutar después de `migracion_checklist_fotos.sql`): `inspecciones.pdf_path` y `pdf_generado_at` (PDF guardado en el bucket privado `inspecciones-pdf`, `<id>.pdf`, solo empleados); `inspeccion_envios` (`inspeccion_id`, `canal` email/whatsapp, `destinatario`, `estado` enviado/error, `error_msg`, `enviado_por`, `enviado_at`; solo empleados). El correo usa Resend (`RESEND_API_KEY`, `RESEND_FROM`, opcional `APP_URL`, solo en el servidor); WhatsApp abre `wa.me` con un enlace firmado de 7 días.

## Reporte resumen de check list (`migracion_reporte_checklist.sql`)

Reporte de los check list finalizados de un cliente, varias sedes y un rango de fechas (`/reportes/checklist`). Solo se guarda el header; el detalle (una fila por ítem con observación o recomendación) se calcula al abrirlo.

| Tabla | Columnas |
|---|---|
| `reportes_checklist` | `id`, `cliente_id`, `departamento` (texto manual), `desde`, `hasta` (`hasta >= desde`), `receptores`, `supervisores`, `aplicadores` (`text[]`, nombres), `created_by`, `created_at` |
| `reporte_checklist_sedes` | `reporte_id`, `sede_id`, `orden` (PK compuesta) |

- `crear_reporte_checklist(p_datos jsonb)`: inserta el header y las sedes en una transacción; valida que las sedes sean del cliente. Solo empleados.
- `receptores_historicos()`: nombres distintos de `inspecciones.nombre_recibio`, `servicios.receptor_nombre` y `hallazgos.receptor_nombre` (hasta 500) para sugerir «Personal receptor».
- RLS: empleados todo; los clientes no tienen acceso.
- Detalle: `Supervisor técnico` = `inspecciones.nombre_realizo`; `Personal receptor` = `inspecciones.nombre_recibio`; `Evidencia` = fotos del ítem. Tope de 500 check list por reporte; el PDF incluye hasta 300 filas y 120 fotos (3 por fila).

## Check list en la agenda (`migracion_agenda_checklist.sql`)

Un check list programado es una **actividad** de la agenda con `tipo = 'checklist'` (hereda fecha, horario, equipo, estado, personal y repetición). Cita con acceso directo: no crea documentos; el botón «Iniciar check list» del panel del día abre `/checklist/nuevo?sedes=...` con las sedes cargadas.

| Cambio | Detalle |
|---|---|
| `actividades.tipo` | Se agrega `'checklist'` al check |
| `actividades.cliente_id` | Cliente del evento (solo check list); `titulo` se guarda como «Check list · Cliente» |
| `actividad_sedes` | `actividad_id`, `sede_id` (PK compuesta); el trigger `validar_sede_actividad` exige que la sede sea del cliente del evento |

RLS de `actividad_sedes`: empleados leen; solo `es_gestor()` (admin y supervisor) escribe. El cliente no ve actividades. Las reglas de conflicto de la agenda se aplican igual que a las demás entradas operativas.


## Solicitud de servicio en la agenda (`migracion_agenda_solicitud.sql`)

Una solicitud se agenda como **actividad** con `tipo = 'solicitud'` y `actividades.solicitud_id` (el botón «Agregar a la agenda» de la lista y del detalle abre `/agenda/nueva?tipo=solicitud&solicitud_id=ID&fecha=FECHA_PREFERIDA`; sin fecha preferida se propone hoy). El título es «Solicitud #N · Cliente», el cliente va en `actividades.cliente_id`, la sede en `actividad_sedes` y las notas toman la descripción de la solicitud. No cambia el estado de la solicitud, que sigue siendo manual. Solo admin y supervisor la agendan.
