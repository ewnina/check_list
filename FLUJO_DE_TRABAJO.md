# Flujo de trabajo de Cleanerfumi

Desde `migracion_independiente.sql`, **cada proceso es independiente**. No hay un orden obligatorio ni un proceso que cambie el estado de otro.

## Procesos

| Proceso | Se crea en | Estados propios | Quién |
|---|---|---|---|
| Solicitud | `/solicitudes/nueva` | pendiente · en_evaluacion · evaluada · completada · cancelada (manual) | cliente y empleados; el estado lo cambian admin y supervisor |
| Evaluación | `/evaluaciones/nueva` | en curso → completada | empleados |
| Cotización | `/cotizaciones/nueva` | borrador → enviada → aprobada / rechazada / anulada | edita admin; el cliente responde |
| Factura | `/facturas/nueva` | borrador → emitida → pagada / anulada | admin |
| Servicio | `/servicios/nuevo` | programado → en_curso → terminado | admin y supervisor crean; técnicos ejecutan |
| Reporte | `/reportes` | sale de un servicio terminado | empleados y cliente |

Cada documento se crea eligiendo **cliente y sede**. Existen atajos opcionales que precargan datos: `?solicitud=ID`, `?evaluacion=ID` y `?cotizacion=ID`.

## Vínculos opcionales

Cada documento tiene un bloque **«Asociar a»** para vincularlo a mano con otro del **mismo cliente** (los triggers y `lib/vinculos.ts` lo validan):

- Evaluación → solicitud
- Cotización → solicitud, evaluación
- Factura → solicitud, cotización, servicio
- Servicio → solicitud, factura

Asociar o quitar un vínculo no cambia estados. La solicitud muestra sus «Documentos asociados».

## Se conserva

Contratos y servicios de contrato (`abrirServicioMes`), facturación por frecuencia (`/facturas/mensual`), agenda, check list de inspección, control de NCF y catálogos. Los servicios `factura` y `sin_documento` ya existentes mantienen su condición; `/servicios/pendientes` los sigue mostrando.

## Roles

- **admin:** todo; único que cotiza y factura.
- **supervisor:** operación, servicios, agenda y estado de las solicitudes.
- **tecnico:** evaluaciones, servicios y check lists; agenda en solo lectura.
- **cliente:** solo su empresa; crea solicitudes, responde cotizaciones enviadas y ve facturas emitidas, reportes de servicios terminados, calendario y check list.
