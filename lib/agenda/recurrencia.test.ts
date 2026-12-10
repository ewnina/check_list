import { describe, expect, it } from "vitest";
import type { ReglaRecurrencia } from "./tipos";
import { describirRegla, generarOcurrencias, leerRegla } from "./recurrencia";

describe("generarOcurrencias", () => {
  it("jueves, viernes y sábado en un mes de 5 semanas (octubre 2026)", () => {
    const f = generarOcurrencias({ tipo: "semanal", cada: 1, dias: [4, 5, 6] }, "2026-10-01", "2026-10-31");
    expect(f).toEqual([
      "2026-10-01", "2026-10-02", "2026-10-03",
      "2026-10-08", "2026-10-09", "2026-10-10",
      "2026-10-15", "2026-10-16", "2026-10-17",
      "2026-10-22", "2026-10-23", "2026-10-24",
      "2026-10-29", "2026-10-30", "2026-10-31",
    ]);
  });

  it("primer lunes cuando el día 1 es lunes (junio 2026)", () => {
    const f = generarOcurrencias({ tipo: "mensual_posicion", posiciones: [1], dias: [1] }, "2026-06-01", "2026-06-30");
    expect(f).toEqual(["2026-06-01"]);
  });

  it("último viernes en un mes de 4 viernes (febrero 2026) y de 5 (mayo 2026)", () => {
    const regla: ReglaRecurrencia = { tipo: "mensual_posicion", posiciones: [-1], dias: [5] };
    expect(generarOcurrencias(regla, "2026-02-01", "2026-02-28")).toEqual(["2026-02-27"]);
    expect(generarOcurrencias(regla, "2026-05-01", "2026-05-31")).toEqual(["2026-05-29"]);
  });

  it("el cuarto viernes no es el último en un mes de 5 viernes", () => {
    const f = generarOcurrencias({ tipo: "mensual_posicion", posiciones: [4], dias: [5] }, "2026-05-01", "2026-05-31");
    expect(f).toEqual(["2026-05-22"]);
  });

  it("1.º y 3.er martes (enero 2027)", () => {
    const f = generarOcurrencias({ tipo: "mensual_posicion", posiciones: [1, 3], dias: [2] }, "2027-01-01", "2027-01-31");
    expect(f).toEqual(["2027-01-05", "2027-01-19"]);
  });

  it("semanal cada 2 empezando a mitad de semana: la semana base es la del inicio", () => {
    // Miércoles 2026-12-09; lunes y jueves, cada 2 semanas.
    const f = generarOcurrencias({ tipo: "semanal", cada: 2, dias: [1, 4] }, "2026-12-09", "2027-01-15");
    expect(f).toEqual(["2026-12-10", "2026-12-21", "2026-12-24", "2027-01-04", "2027-01-07"]);
  });

  it("mensual_dia 31 usa el último día en meses cortos (febrero)", () => {
    const f = generarOcurrencias({ tipo: "mensual_dia", dia_mes: 31 }, "2027-01-01", "2027-03-31");
    expect(f).toEqual(["2027-01-31", "2027-02-28", "2027-03-31"]);
    expect(generarOcurrencias({ tipo: "mensual_dia", dia_mes: 31 }, "2028-02-01", "2028-02-29")).toEqual(["2028-02-29"]);
  });

  it("inicio un viernes con regla de jueves: la primera ocurrencia es el jueves siguiente", () => {
    const f = generarOcurrencias({ tipo: "semanal", cada: 1, dias: [4] }, "2026-12-11", "2026-12-31");
    expect(f).toEqual(["2026-12-17", "2026-12-24", "2026-12-31"]);
  });

  it("último día del mes", () => {
    const f = generarOcurrencias({ tipo: "ultimo_dia_mes" }, "2026-11-15", "2027-02-28");
    expect(f).toEqual(["2026-11-30", "2026-12-31", "2027-01-31", "2027-02-28"]);
  });

  it("respeta el límite y no repite fechas", () => {
    const f = generarOcurrencias({ tipo: "semanal", cada: 1, dias: [0, 1, 2, 3, 4, 5, 6] }, "2026-01-01", "2030-12-31", 400);
    expect(f).toHaveLength(400);
    expect(new Set(f).size).toBe(400);
  });

  it("rango inválido o invertido devuelve vacío", () => {
    expect(generarOcurrencias({ tipo: "ultimo_dia_mes" }, "2026-12-31", "2026-01-01")).toEqual([]);
    expect(generarOcurrencias({ tipo: "ultimo_dia_mes" }, "2026-13-01", "2027-01-01")).toEqual([]);
  });
});

describe("describirRegla", () => {
  it("describe en español", () => {
    expect(describirRegla({ tipo: "semanal", cada: 1, dias: [4, 5, 6] })).toBe("Jueves, viernes y sábado de cada semana");
    expect(describirRegla({ tipo: "semanal", cada: 2, dias: [1] })).toBe("Lunes de cada 2 semanas");
    expect(describirRegla({ tipo: "mensual_posicion", posiciones: [1], dias: [1] })).toBe("Primer lunes de cada mes");
    expect(describirRegla({ tipo: "mensual_posicion", posiciones: [-1], dias: [5] })).toBe("Último viernes de cada mes");
    expect(describirRegla({ tipo: "mensual_posicion", posiciones: [1, 3], dias: [2] })).toBe("Primer y tercer martes de cada mes");
    expect(describirRegla({ tipo: "mensual_dia", dia_mes: 15 })).toBe("El día 15 de cada mes");
    expect(describirRegla({ tipo: "ultimo_dia_mes" })).toBe("El último día de cada mes");
  });
});

describe("leerRegla", () => {
  it("normaliza y valida", () => {
    expect(leerRegla({ tipo: "semanal", cada: 1, dias: [6, 4, 4] })).toEqual({ regla: { tipo: "semanal", cada: 1, dias: [4, 6] } });
    expect(leerRegla({ tipo: "mensual_posicion", posiciones: [-1, 1], dias: [5] })).toEqual({
      regla: { tipo: "mensual_posicion", posiciones: [1, -1], dias: [5] },
    });
    expect(leerRegla({ tipo: "semanal", cada: 9, dias: [1] })).toHaveProperty("error");
    expect(leerRegla({ tipo: "semanal", cada: 1, dias: [] })).toHaveProperty("error");
    expect(leerRegla({ tipo: "mensual_posicion", posiciones: [5], dias: [1] })).toHaveProperty("error");
    expect(leerRegla(null)).toHaveProperty("error");
  });
});
