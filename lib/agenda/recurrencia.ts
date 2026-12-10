import { DIAS_NOMBRE } from "./constantes";
import {
  aISO,
  diaSemana,
  diasEnMes,
  diferenciaDias,
  esFechaValida,
  inicioSemana,
  partes,
  sumarDias,
} from "./fechas";
import type { ReglaRecurrencia } from "./tipos";

export const LIMITE_OCURRENCIAS = 400;

const POSICIONES = [1, 2, 3, 4, -1];

function entero(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v);
}

/** Valida una regla (por ejemplo, leída de jsonb). Devuelve la regla normalizada o un mensaje de error. */
export function leerRegla(valor: unknown): { regla: ReglaRecurrencia } | { error: string } {
  const r = valor as Record<string, unknown> | null;
  if (!r || typeof r !== "object") return { error: "La regla de repetición no es válida." };

  const dias = (x: unknown) =>
    Array.isArray(x) && x.length > 0 && x.every((d) => entero(d) && d >= 0 && d <= 6)
      ? ([...new Set(x as number[])].sort((a, b) => a - b) as number[])
      : null;

  switch (r.tipo) {
    case "semanal": {
      const d = dias(r.dias);
      if (!d) return { error: "Elige al menos un día de la semana." };
      if (!entero(r.cada) || r.cada < 1 || r.cada > 4) return { error: "«Cada» debe estar entre 1 y 4 semanas." };
      return { regla: { tipo: "semanal", cada: r.cada, dias: d } };
    }
    case "mensual_posicion": {
      const d = dias(r.dias);
      if (!d) return { error: "Elige al menos un día de la semana." };
      const p = Array.isArray(r.posiciones) ? r.posiciones : [];
      if (!p.length || !p.every((x) => entero(x) && POSICIONES.includes(x))) {
        return { error: "Elige al menos una posición (1.º, 2.º, 3.º, 4.º o último)." };
      }
      const orden = (a: number, b: number) => (a === -1 ? 1 : b === -1 ? -1 : a - b);
      return { regla: { tipo: "mensual_posicion", posiciones: [...new Set(p as number[])].sort(orden), dias: d } };
    }
    case "mensual_dia":
      if (!entero(r.dia_mes) || r.dia_mes < 1 || r.dia_mes > 31) return { error: "El día del mes debe estar entre 1 y 31." };
      return { regla: { tipo: "mensual_dia", dia_mes: r.dia_mes } };
    case "ultimo_dia_mes":
      return { regla: { tipo: "ultimo_dia_mes" } };
    default:
      return { error: "Tipo de repetición desconocido." };
  }
}

/** Fecha de la n-ésima aparición de un día de la semana en el mes (n = -1: la última), o null si no existe. */
function posicionEnMes(anio: number, mes: number, dia: number, n: number): string | null {
  const total = diasEnMes(anio, mes);
  const primero = diaSemana(aISO(anio, mes, 1));
  const primeraFecha = 1 + ((dia - primero + 7) % 7);
  if (n === -1) {
    const ultima = primeraFecha + Math.floor((total - primeraFecha) / 7) * 7;
    return aISO(anio, mes, ultima);
  }
  const d = primeraFecha + (n - 1) * 7;
  return d <= total ? aISO(anio, mes, d) : null;
}

/** Fechas ISO ordenadas y sin duplicados dentro de [desde, hasta]. La primera es la primera fecha válida desde la fecha de inicio. */
export function generarOcurrencias(
  regla: ReglaRecurrencia,
  desdeISO: string,
  hastaISO: string,
  limite = LIMITE_OCURRENCIAS,
): string[] {
  if (!esFechaValida(desdeISO) || !esFechaValida(hastaISO) || hastaISO < desdeISO) return [];
  const salida = new Set<string>();

  if (regla.tipo === "semanal") {
    const base = inicioSemana(desdeISO);
    for (let f = desdeISO; f <= hastaISO && salida.size < limite; f = sumarDias(f, 1)) {
      if (!regla.dias.includes(diaSemana(f))) continue;
      const semanas = Math.floor(diferenciaDias(base, inicioSemana(f)) / 7);
      if (semanas % regla.cada === 0) salida.add(f);
    }
  } else {
    const [a0, m0] = partes(desdeISO);
    const [a1, m1] = partes(hastaISO);
    for (let a = a0, m = m0; (a < a1 || (a === a1 && m <= m1)) && salida.size < limite; m === 12 ? ((m = 1), a++) : m++) {
      const candidatas: (string | null)[] = [];
      if (regla.tipo === "mensual_posicion") {
        for (const d of regla.dias) for (const p of regla.posiciones) candidatas.push(posicionEnMes(a, m, d, p));
      } else if (regla.tipo === "mensual_dia") {
        candidatas.push(aISO(a, m, Math.min(regla.dia_mes, diasEnMes(a, m))));
      } else {
        candidatas.push(aISO(a, m, diasEnMes(a, m)));
      }
      for (const c of candidatas.sort()) {
        if (c && c >= desdeISO && c <= hastaISO && salida.size < limite) salida.add(c);
      }
    }
  }

  return [...salida].sort();
}

const ORDINAL: Record<number, string> = { 1: "Primer", 2: "Segundo", 3: "Tercer", 4: "Cuarto", [-1]: "Último" };

function lista(partes: string[]) {
  if (partes.length <= 1) return partes.join("");
  return `${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}`;
}

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function describirRegla(regla: ReglaRecurrencia): string {
  switch (regla.tipo) {
    case "semanal": {
      const dias = lista(regla.dias.map((d) => DIAS_NOMBRE[d]));
      const frecuencia = regla.cada === 1 ? "de cada semana" : `de cada ${regla.cada} semanas`;
      return `${capital(dias)} ${frecuencia}`;
    }
    case "mensual_posicion": {
      const posiciones = lista(regla.posiciones.map((p, i) => (i === 0 ? ORDINAL[p] : ORDINAL[p].toLowerCase())));
      return `${posiciones} ${lista(regla.dias.map((d) => DIAS_NOMBRE[d]))} de cada mes`;
    }
    case "mensual_dia":
      return `El día ${regla.dia_mes} de cada mes`;
    case "ultimo_dia_mes":
      return "El último día de cada mes";
  }
}
