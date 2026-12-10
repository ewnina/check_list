import { horaTexto } from "./constantes";
import type { Equipo, EstadoAgenda } from "./tipos";

export type EventoConflicto = {
  id: string;
  fecha: string;
  horaInicio: string | null;
  horaFin: string | null;
  equipo: Equipo;
  esReunion: boolean;
  estado: EstadoAgenda;
  etiqueta: string;
};

export type ResultadoConflicto = { ok: true } | { ok: false; mensaje: string; fecha: string };

function minutos(hora: string) {
  const [h, m] = hora.split(":").map(Number);
  return h * 60 + m;
}

/** Sin fin válido se asume 1 hora (tope a las 23:59). */
function intervalo(e: EventoConflicto): [number, number] | null {
  if (!e.horaInicio) return null;
  const ini = minutos(e.horaInicio);
  const fin = e.horaFin && minutos(e.horaFin) > ini ? minutos(e.horaFin) : Math.min(ini + 60, 24 * 60 - 1);
  return [ini, fin];
}

/** Misma regla que `hay_conflicto_agenda` en la base de datos. */
export function chocan(a: EventoConflicto, b: EventoConflicto): boolean {
  if (a.fecha !== b.fecha) return false;
  if (a.estado === "cancelada" || b.estado === "cancelada") return false;
  const ia = intervalo(a);
  const ib = intervalo(b);
  if (!ia || !ib) return false;
  if (!(ia[0] < ib[1] && ib[0] < ia[1])) return false;

  if (a.esReunion && b.esReunion) return true;
  if (a.esReunion || b.esReunion) return false;
  return a.equipo === "completo" || b.equipo === "completo" || a.equipo === b.equipo;
}

const dma = (iso: string) => iso.split("-").reverse().join("-");

function mensajeDe(nuevo: EventoConflicto, otro: EventoConflicto) {
  const [ini, fin] = intervalo(otro) as [number, number];
  const hh = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
  const quien = otro.esReunion
    ? "hay una reunión"
    : otro.equipo === "a"
      ? "el Equipo A"
      : otro.equipo === "b"
        ? "el Equipo B"
        : "el equipo completo";
  return `El ${dma(nuevo.fecha)} ${quien} ya está ocupado de ${horaTexto(hh(ini))} a ${horaTexto(hh(fin))} con ${otro.etiqueta}`;
}

/**
 * Revisa los eventos nuevos contra los existentes y entre sí (por ejemplo, las ocurrencias de una serie).
 * Devuelve el primer conflicto por fecha.
 */
export function detectarConflicto(nuevos: EventoConflicto[], existentes: EventoConflicto[]): ResultadoConflicto {
  const ordenados = [...nuevos].sort((a, b) => a.fecha.localeCompare(b.fecha));
  for (let i = 0; i < ordenados.length; i++) {
    const nuevo = ordenados[i];
    for (const otro of existentes) {
      if (otro.id !== nuevo.id && chocan(nuevo, otro)) {
        return { ok: false, mensaje: mensajeDe(nuevo, otro), fecha: nuevo.fecha };
      }
    }
    for (let j = i + 1; j < ordenados.length; j++) {
      if (chocan(nuevo, ordenados[j])) {
        return { ok: false, mensaje: mensajeDe(nuevo, ordenados[j]), fecha: nuevo.fecha };
      }
    }
  }
  return { ok: true };
}
