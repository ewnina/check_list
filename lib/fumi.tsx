export const ESTADOS: Record<string, { texto: string; color: string }> = {
  pendiente: { texto: "Pendiente", color: "bg-warning text-warning-foreground" },
  en_evaluacion: { texto: "En evaluación", color: "bg-info text-info-foreground" },
  evaluada: { texto: "Evaluada", color: "bg-primary text-primary-foreground" },
  facturada: { texto: "Facturada", color: "bg-secondary text-secondary-foreground" },
  en_servicio: { texto: "En servicio", color: "bg-warning text-warning-foreground" },
  completada: { texto: "Completada", color: "bg-success text-success-foreground" },
  cancelada: { texto: "Cancelada", color: "bg-danger text-danger-foreground" },
};

export function EstadoBadge({ estado }: { estado: string }) {
  const e = ESTADOS[estado] ?? { texto: estado, color: "bg-muted text-foreground" };
  return (
    <span className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium ${e.color}`}>
      {e.texto}
    </span>
  );
}

export const ESTADOS_FACTURA: Record<string, { texto: string; color: string }> = {
  borrador: { texto: "Borrador", color: "bg-muted text-foreground" },
  emitida: { texto: "Emitida", color: "bg-info text-info-foreground" },
  pagada: { texto: "Pagada", color: "bg-success text-success-foreground" },
  anulada: { texto: "Anulada", color: "bg-danger text-danger-foreground" },
};

export function EstadoFacturaBadge({ estado }: { estado: string }) {
  const e = ESTADOS_FACTURA[estado] ?? { texto: estado, color: "bg-muted text-foreground" };
  return (
    <span className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium ${e.color}`}>
      {e.texto}
    </span>
  );
}

export const ESTADOS_COTIZACION: Record<string, { texto: string; color: string }> = {
  borrador: { texto: "Borrador", color: "bg-muted text-foreground" },
  enviada: { texto: "Enviada", color: "bg-info text-info-foreground" },
  aprobada: { texto: "Aprobada", color: "bg-success text-success-foreground" },
  rechazada: { texto: "Rechazada", color: "bg-danger text-danger-foreground" },
  anulada: { texto: "Anulada", color: "bg-secondary text-secondary-foreground" },
};

export function EstadoCotizacionBadge({ estado }: { estado: string }) {
  const e = ESTADOS_COTIZACION[estado] ?? { texto: estado, color: "bg-muted text-foreground" };
  return (
    <span className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium ${e.color}`}>
      {e.texto}
    </span>
  );
}

export const ESTADOS_SERVICIO: Record<string, { texto: string; color: string }> = {
  programado: { texto: "Programado", color: "bg-warning text-warning-foreground" },
  en_curso: { texto: "En curso", color: "bg-info text-info-foreground" },
  terminado: { texto: "Terminado", color: "bg-success text-success-foreground" },
};

export function EstadoServicioBadge({ estado }: { estado: string }) {
  const e = ESTADOS_SERVICIO[estado] ?? { texto: estado, color: "bg-muted text-foreground" };
  return (
    <span className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium ${e.color}`}>
      {e.texto}
    </span>
  );
}

export function moneda(valor: number | string | null | undefined) {
  const n = Number(valor ?? 0);
  return `RD$ ${n.toLocaleString("es-DO", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function fechaCorta(valor: string | null | undefined) {
  if (!valor) return "—";
  const [a, m, d] = valor.slice(0, 10).split("-");
  return `${d}-${m}-${a}`;
}
