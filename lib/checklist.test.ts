import { describe, expect, it } from "vitest";
import { cumplimiento, payloadInspeccion, progreso, validarInspeccion, type DatosInspeccion } from "./checklist";

const RUTA = "checklist_123e4567-e89b-12d3-a456-426614174000/firma_realizo_1.png";
const RUTA2 = "checklist_123e4567-e89b-12d3-a456-426614174000/firma_recibio_2.png";
const LIDER = "123e4567-e89b-12d3-a456-426614174000";

function base(): DatosInspeccion {
  return {
    sede_id: 1,
    team_leader_id: LIDER,
    areas: [
      { tipo_area_id: 1, area_nombre: "Cocina", no_aplica: false, items: [
        { item_id: 1, item: "Superficies limpias", resultado: "ok", observaciones: "", fotos: [] },
        { item_id: 2, item: "Drenajes limpios", resultado: "ok", observaciones: "", fotos: [] },
      ] },
      { tipo_area_id: 2, area_nombre: "Comedor", no_aplica: true, items: [
        { item_id: 3, item: "Mesas limpias", resultado: null, observaciones: "", fotos: [] },
      ] },
    ],
    realizo: { nombre: "Ana", ruta: RUTA, at: null },
    recibio: { nombre: "Luis", ruta: RUTA2, at: null },
  };
}

describe("validarInspeccion", () => {
  it("acepta una inspección completa; las secciones No aplica se omiten", () => {
    expect(validarInspeccion(base(), true).ok).toBe(true);
  });

  it("un borrador solo exige lugar y líder", () => {
    const d = base();
    d.areas[0].items[0].resultado = null;
    d.realizo = { nombre: "", ruta: null, at: null };
    expect(validarInspeccion(d, false).ok).toBe(true);
    d.sede_id = null;
    expect(validarInspeccion(d, false).ok).toBe(false);
  });

  it("exige observación cuando el ítem es No", () => {
    const d = base();
    d.areas[0].items[1] = { ...d.areas[0].items[1], resultado: "no" };
    const r = validarInspeccion(d, true);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errores[0]).toMatchObject({ area: 0, campo: "item-1" });
  });

  it("exige las dos firmas con su nombre", () => {
    const d = base();
    d.recibio = { nombre: "Luis", ruta: null, at: null };
    const r = validarInspeccion(d, true);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errores[0].campo).toBe("recibio");
  });

  it("rechaza rutas de firma fuera del formato esperado", () => {
    const d = base();
    d.realizo.ruta = "../otra/ruta.png";
    expect(validarInspeccion(d, true).ok).toBe(false);
  });

  it("acepta fotos con ruta válida y rechaza otras", () => {
    const d = base();
    d.areas[0].items[0].fotos = ["checklist_123e4567-e89b-12d3-a456-426614174000/foto_1_2.jpg"];
    expect(validarInspeccion(d, true).ok).toBe(true);
    d.areas[0].items[0].fotos = ["../x.jpg"];
    expect(validarInspeccion(d, true).ok).toBe(false);
  });

  it("exige que al menos una sección aplique", () => {
    const d = base();
    d.areas[0].no_aplica = true;
    expect(validarInspeccion(d, true).ok).toBe(false);
  });
});

describe("progreso y cumplimiento", () => {
  it("excluyen las secciones No aplica", () => {
    const d = base();
    expect(progreso(d.areas)).toEqual({ completas: 1, total: 1 });
    expect(cumplimiento(d.areas)).toBe(100);
    d.areas[0].items[0].resultado = "no";
    expect(cumplimiento(d.areas)).toBe(50);
  });
});

describe("payloadInspeccion", () => {
  const FOTO = "checklist_123e4567-e89b-12d3-a456-426614174000/foto_1_0.jpg";

  it("conserva las fotos tras validar y las envía al guardar", () => {
    const d = base();
    d.areas[0].items[0].fotos = [FOTO];
    const v = validarInspeccion(d, true);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(payloadInspeccion(v.datos).areas[0].items[0].fotos).toEqual([FOTO]);
  });

  it("vacía las fotos de las secciones No aplica", () => {
    const d = base();
    d.areas[1].items[0].fotos = [FOTO];
    expect(payloadInspeccion(d).areas[1].items[0].fotos).toEqual([]);
  });
});
