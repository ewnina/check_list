export type Equipo = "completo" | "a" | "b";
export type EstadoAgenda = "programada" | "realizada" | "reprogramada" | "cancelada";
export type TipoActividad = "reunion" | "capacitacion" | "mantenimiento" | "checklist" | "solicitud" | "otro";
export type TipoEvento = "visita" | TipoActividad;
export type Turno = "dia" | "noche";

/** Días: 0 = domingo … 6 = sábado. Posiciones: 1..4 o -1 (el último). */
export type ReglaSemanal = { tipo: "semanal"; cada: number; dias: number[] };
export type ReglaMensualPosicion = { tipo: "mensual_posicion"; posiciones: number[]; dias: number[] };
export type ReglaMensualDia = { tipo: "mensual_dia"; dia_mes: number };
export type ReglaUltimoDia = { tipo: "ultimo_dia_mes" };
export type ReglaRecurrencia = ReglaSemanal | ReglaMensualPosicion | ReglaMensualDia | ReglaUltimoDia;

export type EventoAgenda = {
  clave: string;
  origen: "visita" | "actividad";
  id: number;
  tipo: TipoEvento;
  titulo: string;
  subtitulo: string | null;
  fecha: string;
  horaInicio: string | null;
  horaFin: string | null;
  /** null en la vista del cliente: nunca se le muestra el equipo. */
  equipo: Equipo | null;
  estado: EstadoAgenda;
  turno: Turno | null;
  /** Vacío en la vista del cliente. */
  personal: string[];
  mio: boolean;
  servicioId: number | null;
  clienteId: number | null;
  notas: string | null;
  /** Sedes de un evento «Check list» o «Solicitud» (vacío en los demás). */
  sedeIds: number[];
  /** Solicitud de servicio agendada (solo en eventos de tipo «solicitud»). */
  solicitudId: number | null;
};
