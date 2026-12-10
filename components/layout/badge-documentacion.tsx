import type { EstadoDocumentacion } from "@/lib/documentacion";

/** «Pendiente de documentar» (warning) y, pasado el plazo, en rojo (danger). No muestra nada si no aplica. */
export function BadgeDocumentacion({ estado }: { estado: EstadoDocumentacion | null }) {
  if (!estado) return null;
  const rojo = estado.estado === "vencido";
  return (
    <span
      className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium ${
        rojo ? "bg-danger text-danger-foreground" : "bg-warning text-warning-foreground"
      }`}
      title={`Servicio ejecutado sin cotización ni factura: ${estado.dias} día${estado.dias === 1 ? "" : "s"} desde la autorización`}
    >
      Pendiente de documentar · {estado.dias} d
    </span>
  );
}
