import { describe, expect, it } from "vitest";
import { chocan, detectarConflicto, type EventoConflicto } from "./conflictos";

let n = 0;
function ev(parcial: Partial<EventoConflicto>): EventoConflicto {
  return {
    id: String(++n),
    fecha: "2027-01-12",
    horaInicio: "09:00",
    horaFin: "10:00",
    equipo: "completo",
    esReunion: false,
    estado: "programada",
    etiqueta: "Hospital Villa La Mata",
    ...parcial,
  };
}

describe("chocan", () => {
  it("equipo A y B pueden coincidir", () => {
    expect(chocan(ev({ equipo: "a" }), ev({ equipo: "b" }))).toBe(false);
  });

  it("un mismo equipo no puede solaparse", () => {
    expect(chocan(ev({ equipo: "a" }), ev({ equipo: "a", horaInicio: "09:30", horaFin: "10:30" }))).toBe(true);
  });

  it("el equipo completo bloquea todo lo operativo", () => {
    expect(chocan(ev({ equipo: "completo" }), ev({ equipo: "a" }))).toBe(true);
    expect(chocan(ev({ equipo: "b" }), ev({ equipo: "completo" }))).toBe(true);
  });

  it("una reunión se solapa con eventos operativos pero no con otra reunión", () => {
    const reunion = ev({ esReunion: true });
    expect(chocan(reunion, ev({ equipo: "completo" }))).toBe(false);
    expect(chocan(reunion, ev({ esReunion: true }))).toBe(true);
  });

  it("intervalos contiguos no chocan", () => {
    expect(chocan(ev({}), ev({ horaInicio: "10:00", horaFin: "11:00" }))).toBe(false);
  });

  it("sin hora de inicio no hay conflicto; sin fin se asume 1 hora", () => {
    expect(chocan(ev({ horaInicio: null }), ev({}))).toBe(false);
    expect(chocan(ev({ horaFin: null }), ev({ horaInicio: "09:59", horaFin: "11:00" }))).toBe(true);
    expect(chocan(ev({ horaFin: null }), ev({ horaInicio: "10:00", horaFin: "11:00" }))).toBe(false);
  });

  it("ignora las canceladas y otros días", () => {
    expect(chocan(ev({}), ev({ estado: "cancelada" }))).toBe(false);
    expect(chocan(ev({}), ev({ fecha: "2027-01-13" }))).toBe(false);
  });
});

describe("detectarConflicto", () => {
  it("devuelve un mensaje de negocio con fecha, equipo, horario y cliente", () => {
    const r = detectarConflicto([ev({ equipo: "a" })], [ev({ equipo: "a", etiqueta: "Hospital Villa La Mata" })]);
    expect(r).toEqual({
      ok: false,
      fecha: "2027-01-12",
      mensaje: "El 12-01-2027 el Equipo A ya está ocupado de 9:00 a. m. a 10:00 a. m. con Hospital Villa La Mata",
    });
  });

  it("serie con conflicto en una sola fecha", () => {
    const serie = ["2027-01-05", "2027-01-12", "2027-01-19"].map((fecha) => ev({ fecha, equipo: "a" }));
    const existentes = [ev({ fecha: "2027-01-12", equipo: "completo", etiqueta: "Mantenimiento de almacén" })];
    const r = detectarConflicto(serie, existentes);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fecha).toBe("2027-01-12");
  });

  it("detecta conflictos entre las propias ocurrencias de la serie", () => {
    const r = detectarConflicto([ev({ equipo: "a" }), ev({ equipo: "a", horaInicio: "09:30", horaFin: "10:30" })], []);
    expect(r.ok).toBe(false);
  });

  it("no reporta conflicto con el mismo evento al editarlo", () => {
    const actual = ev({ equipo: "a" });
    expect(detectarConflicto([actual], [actual])).toEqual({ ok: true });
  });
});
