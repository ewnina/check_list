import { describe, expect, it } from "vitest";
import { etiquetaPeriodo, lineasDeContrato, periodoPorDefecto, totalesDe } from "./facturacion";

describe("periodoPorDefecto", () => {
  it("mensual sin corte: el mes anterior completo", () => {
    expect(periodoPorDefecto({ ciclo_facturacion: "mensual", dia_corte: null }, "2027-03-10")).toEqual({ desde: "2027-02-01", hasta: "2027-02-28" });
    expect(periodoPorDefecto({ ciclo_facturacion: "mensual", dia_corte: null }, "2027-01-05")).toEqual({ desde: "2026-12-01", hasta: "2026-12-31" });
  });

  it("mensual con corte: el último período cerrado", () => {
    const c = { ciclo_facturacion: "mensual", dia_corte: 25 };
    expect(periodoPorDefecto(c, "2027-03-26")).toEqual({ desde: "2027-02-26", hasta: "2027-03-25" });
    expect(periodoPorDefecto(c, "2027-03-10")).toEqual({ desde: "2027-01-26", hasta: "2027-02-25" });
  });

  it("el corte 31 usa el último día de los meses cortos", () => {
    expect(periodoPorDefecto({ ciclo_facturacion: "mensual", dia_corte: 31 }, "2027-03-31")).toEqual({ desde: "2027-03-01", hasta: "2027-03-31" });
    expect(periodoPorDefecto({ ciclo_facturacion: "mensual", dia_corte: 31 }, "2027-03-15")).toEqual({ desde: "2027-02-01", hasta: "2027-02-28" });
  });

  it("bajo demanda: del primer día del mes a hoy", () => {
    expect(periodoPorDefecto({ ciclo_facturacion: "bajo_demanda", dia_corte: null }, "2027-03-10")).toEqual({ desde: "2027-03-01", hasta: "2027-03-10" });
  });
});

describe("etiquetaPeriodo", () => {
  it("nombra el mes completo o muestra el rango", () => {
    expect(etiquetaPeriodo("2027-02-01", "2027-02-28")).toBe("febrero 2027");
    expect(etiquetaPeriodo("2027-02-26", "2027-03-25")).toBe("26-02-2027 al 25-03-2027");
  });
});

describe("lineasDeContrato", () => {
  const visitas = [{ fecha: "2027-02-03", sede: "Taino" }, { fecha: "2027-02-17", sede: null }];

  it("cuota fija: una línea con la tarifa", () => {
    expect(lineasDeContrato("cuota_fija", 10000, visitas, "2027-02-01", "2027-02-28")).toEqual([
      { descripcion: "Servicio de control de plagas – febrero 2027", cantidad: 1, precio: 10000 },
    ]);
  });

  it("por visita: una línea por visita con la tarifa", () => {
    const l = lineasDeContrato("por_visita", 1500, visitas, "2027-02-01", "2027-02-28");
    expect(l).toHaveLength(2);
    expect(l[0]).toEqual({ descripcion: "Visita de control de plagas – 03-02-2027 (Taino)", cantidad: 1, precio: 1500 });
  });

  it("manual: líneas en cero para completar", () => {
    expect(lineasDeContrato("manual", 999, visitas, "2027-02-01", "2027-02-28").map((l) => l.precio)).toEqual([0, 0]);
  });
});

describe("totalesDe", () => {
  it("calcula ITBIS al 18 %", () => {
    expect(totalesDe([{ descripcion: "x", cantidad: 1, precio: 10000 }], 18)).toEqual({ subtotal: 10000, impuesto: 1800, total: 11800 });
    expect(totalesDe([{ descripcion: "x", cantidad: 3, precio: 1500.5 }], 18)).toEqual({ subtotal: 4501.5, impuesto: 810.27, total: 5311.77 });
  });
});
