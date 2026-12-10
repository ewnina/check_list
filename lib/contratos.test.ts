import { describe, expect, it } from "vitest";
import { estadoContrato, leerContrato, primerDiaDeMes } from "./contratos";

function f(datos: Record<string, string>) {
  return new URLSearchParams(datos);
}

const base = { cliente_id: "1", nombre: "Contrato Barrick", vigente_desde: "2027-01-01", indefinido: "on", modalidad_cobro: "cuota_fija", ciclo_facturacion: "mensual" };

describe("leerContrato", () => {
  it("acepta un contrato válido con valores por defecto", () => {
    const r = leerContrato(f(base));
    expect(r).toMatchObject({ datos: { cliente_id: 1, sede_id: null, tarifa: 0, impuesto_pct: 18, dia_corte: null, activo: false } });
  });

  it("activo depende de la casilla", () => {
    expect(leerContrato(f({ ...base, activo: "on" }))).toMatchObject({ datos: { activo: true } });
  });

  it("rechaza datos inválidos", () => {
    expect(leerContrato(f({ ...base, cliente_id: "" }))).toHaveProperty("error");
    expect(leerContrato(f({ ...base, nombre: " " }))).toHaveProperty("error");
    expect(leerContrato(f({ ...base, indefinido: "", vigente_hasta: "2026-12-31" }))).toHaveProperty("error");
    expect(leerContrato(f({ ...base, tarifa: "-5" }))).toHaveProperty("error");
    expect(leerContrato(f({ ...base, dia_corte: "32" }))).toHaveProperty("error");
    expect(leerContrato(f({ ...base, modalidad_cobro: "otra" }))).toHaveProperty("error");
  });
});

describe("duración del contrato", () => {
  const sinIndefinido = { cliente_id: "1", nombre: "C", vigente_desde: "2027-01-01", modalidad_cobro: "cuota_fija", ciclo_facturacion: "mensual" };

  it("indefinido ignora la fecha final", () => {
    expect(leerContrato(f({ ...base, vigente_hasta: "2027-12-31" }))).toMatchObject({ datos: { vigente_hasta: null } });
  });

  it("sin indefinido exige la fecha final", () => {
    expect(leerContrato(f(sinIndefinido))).toHaveProperty("error");
    expect(leerContrato(f({ ...sinIndefinido, vigente_hasta: "2027-12-31" }))).toMatchObject({ datos: { vigente_hasta: "2027-12-31" } });
  });
});

describe("estadoContrato", () => {
  const c = { vigente_desde: "2027-01-01", vigente_hasta: "2027-06-30", activo: true };
  it("calcula el estado a una fecha", () => {
    expect(estadoContrato(c, "2027-03-01")).toBe("vigente");
    expect(estadoContrato(c, "2026-12-31")).toBe("futuro");
    expect(estadoContrato(c, "2027-07-01")).toBe("vencido");
    expect(estadoContrato({ ...c, vigente_hasta: null }, "2030-01-01")).toBe("vigente");
    expect(estadoContrato({ ...c, activo: false }, "2027-03-01")).toBe("inactivo");
  });
});

describe("primerDiaDeMes", () => {
  it("convierte el valor de un campo de mes", () => {
    expect(primerDiaDeMes("2027-02")).toBe("2027-02-01");
    expect(primerDiaDeMes("2027-13")).toBeNull();
    expect(primerDiaDeMes("")).toBeNull();
  });
});
