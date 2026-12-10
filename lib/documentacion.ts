import { diferenciaDias } from "./agenda/fechas";

/** Días que un servicio ejecutado sin cotización ni factura puede seguir «pendiente de documentar» antes de pasar a alerta roja. */
export const DIAS_ALERTA_SIN_DOCUMENTO = 15;

/** 'YYYY-MM-DD' en hora de República Dominicana a partir de un timestamp ISO. */
export function fechaRD(timestamp: string) {
  return new Date(timestamp).toLocaleDateString("en-CA", { timeZone: "America/Santo_Domingo" });
}

export type EstadoDocumentacion = { estado: "pendiente" | "vencido"; dias: number };

/**
 * Estado de documentación de un servicio. Solo los `sin_documento` sin factura están pendientes;
 * pasado el plazo pasan a «vencido» (alerta roja). Devuelve null si no aplica.
 */
export function estadoDocumentacion(
  s: { condicion: string; factura_id: number | null; autorizado_at?: string | null },
  hoy: string,
): EstadoDocumentacion | null {
  if (s.condicion !== "sin_documento" || s.factura_id) return null;
  const dias = s.autorizado_at ? Math.max(0, diferenciaDias(fechaRD(s.autorizado_at), hoy)) : 0;
  return { estado: dias > DIAS_ALERTA_SIN_DOCUMENTO ? "vencido" : "pendiente", dias };
}
