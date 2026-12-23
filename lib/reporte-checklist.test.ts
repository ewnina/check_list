import { describe, expect, it } from "vitest";
import { esquemaReporte, filasDeInspecciones } from "./reporte-checklist";

const valido = {
  cliente_id: 1,
  departamento: "Mantenimiento",
  desde: "2026-12-01",
  hasta: "2026-12-31",
  receptores: ["Juan Pérez"],
  supervisores: [],
  aplicadores: [],
  sede_ids: [3, 4],
};

describe("esquemaReporte", () => {
  it("acepta un reporte válido", () => {
    expect(esquemaReporte.safeParse(valido).success).toBe(true);
  });

  it("rechaza un rango invertido, sin sedes o con fecha mal formada", () => {
    expect(esquemaReporte.safeParse({ ...valido, desde: "2026-12-31", hasta: "2026-12-01" }).success).toBe(false);
    expect(esquemaReporte.safeParse({ ...valido, sede_ids: [] }).success).toBe(false);
    expect(esquemaReporte.safeParse({ ...valido, desde: "31-12-2026" }).success).toBe(false);
  });
});

describe("filasDeInspecciones", () => {
  const inspeccion = {
    id: 7,
    numero: "CF-CHECK-100007",
    fecha_hora: "2026-12-10T15:00:00Z",
    nombre_realizo: "Ana",
    nombre_recibio: "Luis",
    inspeccion_sedes: [
      { orden: 1, sedes: { nombre: "CASA 2" } },
      { orden: 0, sedes: { nombre: "CASA 1" } },
      { orden: 2, sedes: { nombre: "CASA 3" } },
      { orden: 3, sedes: { nombre: "CASA 4" } },
    ],
    inspeccion_areas: [
      {
        area_nombre: "Cocina",
        no_aplica: false,
        orden: 1,
        inspeccion_items: [
          { item: "Drenajes", orden: 2, observaciones: "Sucio", recomendaciones: "Limpiar", inspeccion_item_fotos: [{ id: 2, storage_path: "b.jpg" }, { id: 1, storage_path: "a.jpg" }] },
          { item: "Mesas", orden: 1, observaciones: "  ", recomendaciones: null, inspeccion_item_fotos: [] },
        ],
      },
      {
        area_nombre: "Comedor",
        no_aplica: true,
        orden: 2,
        inspeccion_items: [{ item: "Piso", orden: 1, observaciones: "x", recomendaciones: "y", inspeccion_item_fotos: [] }],
      },
    ],
  };

  it("solo incluye ítems con texto de secciones que aplican, con fotos ordenadas", () => {
    const filas = filasDeInspecciones([inspeccion]);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({
      numero: "CF-CHECK-100007",
      area: "Cocina · Drenajes",
      observaciones: "Sucio",
      recomendaciones: "Limpiar",
      supervisor: "Ana",
      receptor: "Luis",
      fotos: ["a.jpg", "b.jpg"],
    });
  });

  it("resume las sedes sobrantes", () => {
    expect(filasDeInspecciones([inspeccion])[0].sede).toBe("CASA 1, CASA 2 +2 más");
  });
});
