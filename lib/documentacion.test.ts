import { describe, expect, it } from "vitest";
import { DIAS_ALERTA_SIN_DOCUMENTO, estadoDocumentacion } from "./documentacion";

const autorizado = "2027-01-05T15:00:00Z";

describe("estadoDocumentacion", () => {
  it("no aplica a servicios con factura o de otra condición", () => {
    expect(estadoDocumentacion({ condicion: "factura", factura_id: 1 }, "2027-01-10")).toBeNull();
    expect(estadoDocumentacion({ condicion: "contrato", factura_id: null }, "2027-01-10")).toBeNull();
    expect(estadoDocumentacion({ condicion: "sin_documento", factura_id: 9, autorizado_at: autorizado }, "2027-01-10")).toBeNull();
  });

  it("pendiente dentro del plazo y vencido después", () => {
    expect(estadoDocumentacion({ condicion: "sin_documento", factura_id: null, autorizado_at: autorizado }, "2027-01-10")).toEqual({ estado: "pendiente", dias: 5 });
    expect(estadoDocumentacion({ condicion: "sin_documento", factura_id: null, autorizado_at: autorizado }, "2027-01-20")).toEqual({ estado: "pendiente", dias: DIAS_ALERTA_SIN_DOCUMENTO });
    expect(estadoDocumentacion({ condicion: "sin_documento", factura_id: null, autorizado_at: autorizado }, "2027-01-21")).toEqual({ estado: "vencido", dias: DIAS_ALERTA_SIN_DOCUMENTO + 1 });
  });

  it("sin fecha de autorización cuenta 0 días", () => {
    expect(estadoDocumentacion({ condicion: "sin_documento", factura_id: null }, "2027-01-10")).toEqual({ estado: "pendiente", dias: 0 });
  });
});
