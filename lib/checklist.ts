import { z } from "zod";

export type Resultado = "ok" | "no";

export const MAX_FOTOS_ITEM = 5;

export type ItemForm = {
  item_id: number | null;
  item: string;
  resultado: Resultado | null;
  observaciones: string;
  recomendaciones: string;
  /** Rutas de las fotos en el bucket `evidencias`. */
  fotos: string[];
};

export type AreaForm = {
  tipo_area_id: number | null;
  /** Área real de la sede (`areas.id`) a la que corresponde la sección; opcional. */
  area_id: number | null;
  area_nombre: string;
  no_aplica: boolean;
  items: ItemForm[];
};

/** Área real de una sede, ofrecida en cada sección del formulario. */
export type AreaSede = { id: number; sede_id: number; tipo_area_id: number | null; nombre: string };

export type FirmaForm = { nombre: string; ruta: string | null; at: string | null };

export type DatosInspeccion = {
  /** Sedes del check list, todas del mismo cliente; la primera es la principal. */
  sede_ids: number[];
  team_leader_id: string | null;
  areas: AreaForm[];
  realizo: FirmaForm;
  recibio: FirmaForm;
};

export const RUTA_FOTO = /^checklist_[0-9a-f-]{36}\/foto_\d+_\d+\.jpg$/;
export const RUTA_FIRMA = /^checklist_[0-9a-f-]{36}\/firma_(realizo|recibio)_\d+\.png$/;

const itemSchema = z.object({
  item_id: z.number().int().positive().nullable(),
  item: z.string().min(1).max(200),
  resultado: z.enum(["ok", "no"]).nullable(),
  observaciones: z.string().max(1000),
  recomendaciones: z.string().max(1000),
  fotos: z.array(z.string().regex(RUTA_FOTO)).max(MAX_FOTOS_ITEM),
});

const areaSchema = z.object({
  tipo_area_id: z.number().int().positive().nullable(),
  area_id: z.number().int().positive().nullable(),
  area_nombre: z.string().min(1).max(120),
  no_aplica: z.boolean(),
  items: z.array(itemSchema).max(50),
});

const firmaSchema = z.object({
  nombre: z.string().max(120),
  ruta: z.string().regex(RUTA_FIRMA).nullable(),
  at: z.string().nullable(),
});

const esquemaBase = z.object({
  sede_ids: z.array(z.number().int().positive()).max(300),
  team_leader_id: z.string().uuid().nullable(),
  areas: z.array(areaSchema).max(30),
  realizo: firmaSchema,
  recibio: firmaSchema,
});

export type ErrorInspeccion = {
  /** Índice del área con el error; `null` para el encabezado o las firmas. */
  area: number | null;
  /** `sede`, `lider`, `realizo`, `recibio` o `item-<n>`. */
  campo: string;
  mensaje: string;
};

/** Valida el formulario. Un borrador solo exige Lugar y Team Líder; al finalizar se exige todo lo demás. */
export function validarInspeccion(datos: unknown, finalizar: boolean) {
  const base = esquemaBase.safeParse(datos);
  if (!base.success) return { ok: false as const, errores: [{ area: null, campo: "formato", mensaje: "Datos inválidos" }] };

  const d = base.data;
  const errores: ErrorInspeccion[] = [];
  if (!d.sede_ids.length) errores.push({ area: null, campo: "sede", mensaje: "Selecciona al menos un lugar" });
  if (!d.team_leader_id) errores.push({ area: null, campo: "lider", mensaje: "Selecciona el Team Líder" });

  if (finalizar) {
    d.areas.forEach((a, i) => {
      if (a.no_aplica) return;
      a.items.forEach((it, j) => {
        if (!it.resultado) errores.push({ area: i, campo: `item-${j}`, mensaje: `${it.item}: marca Ok o No` });
        else if (it.resultado === "no" && !it.observaciones.trim())
          errores.push({ area: i, campo: `item-${j}`, mensaje: `${it.item}: la observación es obligatoria cuando se marca No` });
        else if (it.resultado === "no" && !it.recomendaciones.trim())
          errores.push({ area: i, campo: `item-${j}`, mensaje: `${it.item}: la recomendación es obligatoria cuando se marca No` });
      });
    });
    if (!d.areas.some((a) => !a.no_aplica)) {
      errores.push({ area: null, campo: "areas", mensaje: "Al menos una sección debe aplicar" });
    }
    if (!d.realizo.nombre.trim()) errores.push({ area: null, campo: "realizo", mensaje: "Falta el nombre de quien realizó" });
    else if (!d.realizo.ruta) errores.push({ area: null, campo: "realizo", mensaje: "Falta la firma de quien realizó" });
    if (!d.recibio.nombre.trim()) errores.push({ area: null, campo: "recibio", mensaje: "Falta el nombre de quien recibió conforme" });
    else if (!d.recibio.ruta) errores.push({ area: null, campo: "recibio", mensaje: "Falta la firma de quien recibió conforme" });
  }

  return errores.length ? { ok: false as const, errores } : { ok: true as const, datos: d };
}

/** Progreso: secciones aplicables con todos sus ítems respondidos sobre el total de secciones aplicables. */
export function progreso(areas: AreaForm[]) {
  const aplicables = areas.filter((a) => !a.no_aplica);
  const completas = aplicables.filter((a) => a.items.every((i) => i.resultado)).length;
  return { completas, total: aplicables.length };
}

/** Cantidad de ítems marcados «No» en las secciones que aplican (condición para ofrecer «Crear servicio»). */
export function itemsConNo(areas: { no_aplica: boolean; items: { resultado: Resultado | null }[] }[]) {
  return areas.filter((a) => !a.no_aplica).reduce((n, a) => n + a.items.filter((i) => i.resultado === "no").length, 0);
}

/** Cumplimiento: porcentaje de ítems Ok entre los respondidos de las secciones que aplican. */
export function cumplimiento(areas: AreaForm[]) {
  const items = areas.filter((a) => !a.no_aplica).flatMap((a) => a.items).filter((i) => i.resultado);
  if (!items.length) return null;
  return Math.round((items.filter((i) => i.resultado === "ok").length / items.length) * 100);
}

/** «Cliente · Sede 1, Sede 2»; con `max` resume el resto como «+N más». */
export function textoLugar(cliente: string | null | undefined, sedes: (string | null | undefined)[], max = Infinity) {
  const nombres = sedes.map((s) => s ?? "—");
  const visibles = nombres.slice(0, max).join(", ");
  const resto = nombres.length - Math.min(nombres.length, max);
  return `${cliente ?? "—"} · ${visibles || "—"}${resto > 0 ? ` +${resto} más` : ""}`;
}

const ZONA_RD = "America/Santo_Domingo";

/** dd-mm-aaaa en hora de República Dominicana. */
export function fechaDe(iso: string | Date) {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: ZONA_RD }).format(new Date(iso)).split("-");
  return `${p[2]}-${p[1]}-${p[0]}`;
}

/** hh:mm (12 h) en hora de República Dominicana. */
export function horaDe(iso: string | Date) {
  return new Intl.DateTimeFormat("es-DO", { timeZone: ZONA_RD, hour: "2-digit", minute: "2-digit", hour12: true }).format(new Date(iso));
}

export const fechaHoraDe = (iso: string | Date) => `${fechaDe(iso)} ${horaDe(iso)}`;

/** Cuerpo que recibe `guardar_inspeccion()`: las secciones «No aplica» van sin respuestas ni fotos. */
export function payloadInspeccion(d: DatosInspeccion) {
  return {
    sede_id: d.sede_ids[0] ?? null,
    sede_ids: d.sede_ids,
    team_leader_id: d.team_leader_id,
    nombre_realizo: d.realizo.nombre,
    firma_realizo_url: d.realizo.ruta,
    nombre_recibio: d.recibio.nombre,
    firma_recibio_url: d.recibio.ruta,
    areas: d.areas.map((a) => ({
      tipo_area_id: a.tipo_area_id,
      area_id: a.no_aplica ? null : a.area_id,
      area_nombre: a.area_nombre,
      no_aplica: a.no_aplica,
      items: a.items.map((i) => ({
        item_id: i.item_id,
        item: i.item,
        resultado: a.no_aplica ? null : i.resultado,
        observaciones: a.no_aplica ? "" : i.observaciones,
        recomendaciones: a.no_aplica ? "" : i.recomendaciones,
        fotos: a.no_aplica ? [] : i.fotos,
      })),
    })),
  };
}
