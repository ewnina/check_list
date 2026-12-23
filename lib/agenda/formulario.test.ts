import { describe, expect, it } from "vitest";
import { advertenciasDe } from "./advertencias";
import { horasDe, leerValores, reglaDe, validarValores } from "./formulario";

function valores(datos: Record<string, string | string[]>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(datos)) for (const x of Array.isArray(v) ? v : [v]) q.append(k, x);
  return leerValores(q);
}

describe("horasDe", () => {
  it("completa las horas vacías con el turno predefinido", () => {
    expect(horasDe(valores({ turno_pred: "noche" }))).toEqual({ inicio: "19:00", fin: "22:00", turno: "noche" });
    expect(horasDe(valores({ turno_pred: "sabado" }))).toEqual({ inicio: "09:00", fin: "14:00", turno: "dia" });
    expect(horasDe(valores({ turno_pred: "mina" }))).toEqual({ inicio: "06:30", fin: "16:00", turno: "dia" });
  });

  it("usa la hora elegida y deduce el turno", () => {
    expect(horasDe(valores({ turno_pred: "personalizado", hora_inicio: "20:00:00" }))).toEqual({ inicio: "20:00", fin: null, turno: "noche" });
    expect(horasDe(valores({ turno_pred: "general", hora_inicio: "10:00", hora_fin: "11:30" }))).toEqual({ inicio: "10:00", fin: "11:30", turno: "dia" });
  });

  it("personalizado sin horas no tiene horario", () => {
    expect(horasDe(valores({ turno_pred: "personalizado" }))).toEqual({ inicio: null, fin: null, turno: "dia" });
  });
});

describe("validarValores", () => {
  const base = { tipo: "reunion", titulo: "Reunión semanal", fecha: "2027-01-12" };

  it("acepta una actividad válida", () => {
    expect(validarValores(valores(base))).toBeNull();
  });

  it("exige servicio en visitas y título en actividades", () => {
    expect(validarValores(valores({ tipo: "visita", fecha: "2027-01-12" }))).toMatch(/servicio/);
    expect(validarValores(valores({ tipo: "otro", fecha: "2027-01-12" }))).toMatch(/título/);
  });

  it("rechaza fin anterior al inicio y fechas inválidas", () => {
    expect(validarValores(valores({ ...base, hora_inicio: "10:00", hora_fin: "09:00" }))).toMatch(/posterior/);
    expect(validarValores(valores({ ...base, fecha: "2027-02-30" }))).toMatch(/fecha/);
    expect(validarValores(valores({ ...base, repetir: "semanal", hasta: "2026-01-01" }))).toMatch(/hasta/);
  });

  it("un check list exige cliente y sedes, no título", () => {
    const cl = { tipo: "checklist", fecha: "2027-01-12" };
    expect(validarValores(valores(cl))).toMatch(/cliente/);
    expect(validarValores(valores({ ...cl, cliente_id: "3" }))).toMatch(/sede/);
    expect(validarValores(valores({ ...cl, cliente_id: "3", sedes: ["5", "6", "5", "x"] }))).toBeNull();
    expect(valores({ ...cl, cliente_id: "3", sedes: ["5", "6", "5", "x"] }).sedeIds).toEqual([5, 6]);
  });

  it("una solicitud de servicio exige la solicitud, no título", () => {
    const sol = { tipo: "solicitud", fecha: "2027-01-12" };
    expect(validarValores(valores(sol))).toMatch(/solicitud/);
    expect(validarValores(valores({ ...sol, solicitud_id: "8" }))).toBeNull();
  });

  it("exige días en la repetición semanal", () => {
    expect(validarValores(valores({ ...base, repetir: "semanal" }))).toMatch(/día/);
    expect(validarValores(valores({ ...base, repetir: "semanal", dias: ["4", "5", "6"] }))).toBeNull();
  });
});

describe("reglaDe", () => {
  it("arma la regla desde los campos", () => {
    const r = reglaDe(valores({ repetir: "mensual_posicion", posiciones: ["1", "3"], dias: ["2"] }));
    expect(r).toEqual({ regla: { tipo: "mensual_posicion", posiciones: [1, 3], dias: [2] } });
    expect(reglaDe(valores({ repetir: "" }))).toBeNull();
  });
});

describe("advertenciasDe", () => {
  it("avisa de domingos y de sábados que terminan después de las 2:00 p. m.", () => {
    expect(advertenciasDe(["2027-01-10"], "18:00")[0]).toMatch(/domingo/);
    expect(advertenciasDe(["2027-01-09"], "18:00")[0]).toMatch(/sábado/);
    expect(advertenciasDe(["2027-01-09"], "14:00")).toEqual([]);
    expect(advertenciasDe(["2027-01-12"], "18:00")).toEqual([]);
  });
});
