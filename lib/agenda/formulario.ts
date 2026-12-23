import { esFechaValida, sumarDias } from "./fechas";
import { leerRegla } from "./recurrencia";
import type { Equipo, EstadoAgenda, ReglaRecurrencia, TipoEvento, Turno } from "./tipos";

/** Turnos predefinidos: como el formulario no usa JavaScript, el servidor completa las horas vacías con estos valores. */
export const PREDEFINIDOS = {
  general: { texto: "General (9:00 a. m. – 6:00 p. m.)", inicio: "09:00", fin: "18:00", turno: "dia" as Turno },
  sabado: { texto: "Sábado (9:00 a. m. – 2:00 p. m.)", inicio: "09:00", fin: "14:00", turno: "dia" as Turno },
  noche: { texto: "Noche (7:00 p. m. – 10:00 p. m.)", inicio: "19:00", fin: "22:00", turno: "noche" as Turno },
  mina: { texto: "Mina (6:30 a. m. – 4:00 p. m.)", inicio: "06:30", fin: "16:00", turno: "dia" as Turno },
  personalizado: { texto: "Personalizado (elige las horas)", inicio: "", fin: "", turno: "dia" as Turno },
};
export type Predefinido = keyof typeof PREDEFINIDOS;

export type TipoRepeticion = "" | "semanal" | "mensual_posicion" | "mensual_dia" | "ultimo_dia_mes";

export type ValoresForm = {
  tipo: TipoEvento;
  servicioId: number | null;
  /** Alternativa al servicio: la visita se agenda en el servicio del mes de este contrato. */
  contratoId: number | null;
  /** Sede (solo para contratos de todas las sedes). */
  sedeId: number | null;
  /** Solo para «Check list»: cliente y sedes que se van a inspeccionar. */
  clienteId: number | null;
  sedeIds: number[];
  /** Solo para «Solicitud de servicio»: la solicitud que se agenda. */
  solicitudId: number | null;
  titulo: string;
  fecha: string;
  turnoPred: Predefinido;
  horaInicio: string;
  horaFin: string;
  equipo: Equipo;
  estado: EstadoAgenda;
  notas: string;
  personal: string[];
  repetir: TipoRepeticion;
  cada: number;
  dias: number[];
  posiciones: number[];
  diaMes: number;
  hasta: string;
};

/** Lo común entre FormData y URLSearchParams. */
export type Fuente = { get(nombre: string): unknown; getAll(nombre: string): unknown[] };

const TIPOS: TipoEvento[] = ["visita", "reunion", "capacitacion", "mantenimiento", "checklist", "solicitud", "otro"];
export const MAX_SEDES_CHECKLIST = 300;
const EQUIPOS: Equipo[] = ["completo", "a", "b"];
const ESTADOS: EstadoAgenda[] = ["programada", "realizada", "reprogramada", "cancelada"];
const REPETICIONES: TipoRepeticion[] = ["", "semanal", "mensual_posicion", "mensual_dia", "ultimo_dia_mes"];
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const texto = (f: Fuente, n: string) => String(f.get(n) ?? "").trim();
const enumDe = <T extends string>(valor: string, validos: readonly T[], por: T): T =>
  (validos as readonly string[]).includes(valor) ? (valor as T) : por;
const hora = (v: string) => (v.length >= 5 ? v.slice(0, 5) : v);

/** Lectura tolerante: sirve tanto para los valores por defecto de la pantalla como para la acción. */
export function leerValores(f: Fuente): ValoresForm {
  const servicio = Number(texto(f, "servicio_id"));
  const contrato = Number(texto(f, "contrato_id"));
  const sede = Number(texto(f, "sede_id"));
  const cliente = Number(texto(f, "cliente_id"));
  const solicitud = Number(texto(f, "solicitud_id"));
  const cada = Number(texto(f, "cada"));
  const diaMes = Number(texto(f, "dia_mes"));
  return {
    tipo: enumDe(texto(f, "tipo"), TIPOS, "visita"),
    servicioId: Number.isInteger(servicio) && servicio > 0 ? servicio : null,
    contratoId: Number.isInteger(contrato) && contrato > 0 ? contrato : null,
    sedeId: Number.isInteger(sede) && sede > 0 ? sede : null,
    clienteId: Number.isInteger(cliente) && cliente > 0 ? cliente : null,
    solicitudId: Number.isInteger(solicitud) && solicitud > 0 ? solicitud : null,
    sedeIds: [...new Set(f.getAll("sedes").map(Number).filter((x) => Number.isInteger(x) && x > 0))].slice(0, MAX_SEDES_CHECKLIST),
    titulo: texto(f, "titulo").slice(0, 120),
    fecha: texto(f, "fecha"),
    turnoPred: enumDe(texto(f, "turno_pred"), Object.keys(PREDEFINIDOS) as Predefinido[], "general"),
    horaInicio: hora(texto(f, "hora_inicio")),
    horaFin: hora(texto(f, "hora_fin")),
    equipo: enumDe(texto(f, "equipo"), EQUIPOS, "completo"),
    estado: enumDe(texto(f, "estado"), ESTADOS, "programada"),
    notas: texto(f, "notas").slice(0, 2000),
    personal: [...new Set(f.getAll("personal").map(String).filter((p) => UUID.test(p)))],
    repetir: enumDe(texto(f, "repetir"), REPETICIONES, ""),
    cada: Number.isInteger(cada) && cada >= 1 && cada <= 4 ? cada : 1,
    dias: [...new Set(f.getAll("dias").map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))],
    posiciones: [...new Set(f.getAll("posiciones").map(Number).filter((p) => [1, 2, 3, 4, -1].includes(p)))],
    diaMes: Number.isInteger(diaMes) && diaMes >= 1 && diaMes <= 31 ? diaMes : 1,
    hasta: texto(f, "hasta"),
  };
}

/** Todos los campos del formulario como parámetros de URL (para volver al formulario tras un error o previsualizar). */
export function paramsDe(f: Fuente & { keys?: () => Iterable<string> }, nombres: string[]) {
  const q = new URLSearchParams();
  for (const n of nombres) for (const valor of f.getAll(n)) q.append(n, String(valor));
  return q;
}

export const CAMPOS_FORM = [
  "tipo", "servicio_id", "contrato_id", "sede_id", "cliente_id", "sedes", "solicitud_id", "titulo", "fecha", "turno_pred", "hora_inicio", "hora_fin", "equipo", "estado",
  "notas", "personal", "repetir", "cada", "dias", "posiciones", "dia_mes", "hasta", "alcance",
];

/** Validación de negocio (sin base de datos). Devuelve un mensaje o null. */
export function validarValores(v: ValoresForm, opciones: { exigirFecha?: boolean } = {}): string | null {
  if (v.tipo === "visita" && !v.servicioId && !v.contratoId) return "Elige el servicio o el contrato de la visita.";
  if (v.tipo === "visita" && v.servicioId && v.contratoId) return "Elige solo un servicio o un contrato, no ambos.";
  if (v.tipo === "checklist") {
    if (!v.clienteId) return "Elige el cliente del check list.";
    if (!v.sedeIds.length) return "Elige al menos una sede del check list.";
  } else if (v.tipo === "solicitud") {
    if (!v.solicitudId) return "Elige la solicitud de servicio que se agenda.";
  } else if (v.tipo !== "visita" && !v.titulo) return "Escribe un título para la actividad.";
  if (opciones.exigirFecha !== false && !esFechaValida(v.fecha)) return "Elige una fecha válida.";
  if (v.horaInicio && !HORA.test(v.horaInicio)) return "La hora de inicio no es válida.";
  if (v.horaFin && !HORA.test(v.horaFin)) return "La hora de fin no es válida.";
  const h = horasDe(v);
  if (h.inicio && h.fin && h.fin <= h.inicio) return "La hora de fin debe ser posterior a la de inicio.";
  if (v.hasta && (!esFechaValida(v.hasta) || (v.fecha && v.hasta < v.fecha))) {
    return "La fecha «hasta» debe ser válida y no anterior a la fecha de inicio.";
  }
  if (v.repetir) {
    const r = reglaDe(v);
    if (r && "error" in r) return r.error;
  }
  return null;
}

/** Horas efectivas: si no se eligió hora de inicio se usa el turno predefinido. */
export function horasDe(v: ValoresForm): { inicio: string | null; fin: string | null; turno: Turno } {
  if (!v.horaInicio) {
    const p = PREDEFINIDOS[v.turnoPred];
    return { inicio: p.inicio || null, fin: p.inicio ? p.fin || null : null, turno: p.turno };
  }
  const turno: Turno = v.turnoPred === "noche" || v.horaInicio >= "18:00" ? "noche" : "dia";
  return { inicio: v.horaInicio, fin: v.horaFin || null, turno };
}

export function reglaDe(v: ValoresForm): { regla: ReglaRecurrencia } | { error: string } | null {
  switch (v.repetir) {
    case "":
      return null;
    case "semanal":
      return leerRegla({ tipo: "semanal", cada: v.cada, dias: v.dias });
    case "mensual_posicion":
      return leerRegla({ tipo: "mensual_posicion", posiciones: v.posiciones, dias: v.dias });
    case "mensual_dia":
      return leerRegla({ tipo: "mensual_dia", dia_mes: v.diaMes });
    case "ultimo_dia_mes":
      return leerRegla({ tipo: "ultimo_dia_mes" });
  }
}

/** Convierte una regla guardada en los valores del formulario. */
export function valoresDeRegla(regla: ReglaRecurrencia | null): Pick<ValoresForm, "repetir" | "cada" | "dias" | "posiciones" | "diaMes"> {
  const base = { repetir: "" as TipoRepeticion, cada: 1, dias: [] as number[], posiciones: [] as number[], diaMes: 1 };
  if (!regla) return base;
  if (regla.tipo === "semanal") return { ...base, repetir: "semanal", cada: regla.cada, dias: regla.dias };
  if (regla.tipo === "mensual_posicion") return { ...base, repetir: "mensual_posicion", posiciones: regla.posiciones, dias: regla.dias };
  if (regla.tipo === "mensual_dia") return { ...base, repetir: "mensual_dia", diaMes: regla.dia_mes };
  return { ...base, repetir: "ultimo_dia_mes" };
}

/** Horizonte por defecto de una repetición sin fecha final: 12 meses (365 días). */
export function horizonte(desde: string, hasta: string) {
  return hasta || sumarDias(desde, 365);
}
