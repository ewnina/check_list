import type { Equipo, EstadoAgenda, TipoEvento } from "./tipos";

/** Clases estáticas (Tailwind no detecta nombres armados dinámicamente). */
export const TIPOS: Record<TipoEvento, { texto: string; punto: string; chip: string }> = {
  visita: { texto: "Visita de servicio", punto: "bg-primary", chip: "bg-primary text-primary-foreground" },
  reunion: { texto: "Reunión", punto: "bg-info", chip: "bg-info text-info-foreground" },
  capacitacion: { texto: "Capacitación", punto: "bg-success", chip: "bg-success text-success-foreground" },
  mantenimiento: { texto: "Mantenimiento", punto: "bg-secondary", chip: "bg-secondary text-secondary-foreground" },
  checklist: { texto: "Check list", punto: "bg-warning", chip: "bg-warning text-warning-foreground" },
  solicitud: { texto: "Solicitud de servicio", punto: "bg-danger", chip: "bg-danger text-danger-foreground" },
  otro: { texto: "Otro", punto: "bg-brand", chip: "bg-brand text-brand-foreground" },
};

export const EQUIPOS: Record<Equipo, string> = {
  completo: "Equipo completo",
  a: "Equipo A",
  b: "Equipo B",
};

export const ESTADOS_AGENDA: Record<EstadoAgenda, { texto: string; color: string }> = {
  programada: { texto: "Programada", color: "bg-warning text-warning-foreground" },
  realizada: { texto: "Realizada", color: "bg-success text-success-foreground" },
  reprogramada: { texto: "Reprogramada", color: "bg-info text-info-foreground" },
  cancelada: { texto: "Cancelada", color: "bg-danger text-danger-foreground" },
};

export const DIAS_CORTOS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
export const DIAS_NOMBRE = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
export const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

/** "09:30" o "09:30:00" → "9:30 a. m." */
export function horaTexto(hora: string | null | undefined) {
  if (!hora) return "";
  const [h, m] = hora.split(":").map(Number);
  const sufijo = h < 12 ? "a. m." : "p. m.";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${sufijo}`;
}

/** "09:30" → "9:30a" (para chips pequeños). */
export function horaCorta(hora: string | null | undefined) {
  return horaTexto(hora).replace(" a. m.", "a").replace(" p. m.", "p");
}

/** "jueves, 10 de diciembre de 2026" a partir de 'YYYY-MM-DD'. */
export function fechaLarga(iso: string, diaSemana: number) {
  const [a, m, d] = iso.split("-").map(Number);
  return `${DIAS_NOMBRE[diaSemana]}, ${d} de ${MESES[m - 1]} de ${a}`;
}

export function rangoHorario(inicio: string | null, fin: string | null) {
  if (!inicio) return "Sin hora";
  return fin ? `${horaTexto(inicio)} – ${horaTexto(fin)}` : horaTexto(inicio);
}
