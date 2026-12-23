import { z } from "zod";
import type { createClient } from "@/lib/supabase/server";
import { fallo } from "@/lib/auth";
import { fechaDe } from "@/lib/checklist";
import { finDia, inicioDia } from "@/lib/listas";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export const MAX_SEDES_REPORTE = 300;
/** Tope de check list por reporte; si se excede, se avisa que el reporte quedó incompleto. */
export const MAX_INSPECCIONES_REPORTE = 500;
export const MAX_FILAS_PDF = 300;
export const MAX_FOTOS_FILA_PDF = 3;
export const MAX_FOTOS_TOTAL_PDF = 120;

const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const nombres = z.array(z.string().trim().min(1).max(120)).max(40);

export const esquemaReporte = z
  .object({
    cliente_id: z.number().int().positive(),
    departamento: z.string().trim().max(120),
    desde: fecha,
    hasta: fecha,
    receptores: nombres,
    supervisores: nombres,
    aplicadores: nombres,
    sede_ids: z.array(z.number().int().positive()).min(1).max(MAX_SEDES_REPORTE),
  })
  .refine((d) => d.hasta >= d.desde, { message: "La fecha final no puede ser anterior a la inicial", path: ["hasta"] });

export type DatosReporte = z.infer<typeof esquemaReporte>;

export type FilaReporte = {
  inspeccionId: number;
  numero: string;
  /** Sedes del check list que están dentro del reporte, resumidas. */
  sede: string;
  area: string;
  fecha: string;
  observaciones: string;
  recomendaciones: string;
  supervisor: string;
  receptor: string;
  fotos: string[];
};

const resumirSedes = (n: string[], max = 2) => (n.length > max ? `${n.slice(0, max).join(", ")} +${n.length - max} más` : n.join(", "));

/** Una fila por ítem con observación o recomendación, en el orden de fecha del check list y de sus secciones. */
export function filasDeInspecciones(inspecciones: any[]): FilaReporte[] {
  const filas: FilaReporte[] = [];
  for (const i of inspecciones) {
    const sedes = resumirSedes(
      [...(i.inspeccion_sedes ?? [])].sort((a: any, b: any) => a.orden - b.orden).map((s: any) => (s.sedes?.nombre ?? "—") as string),
    );
    const secciones = [...(i.inspeccion_areas ?? [])].sort((a: any, b: any) => a.orden - b.orden);
    for (const sec of secciones) {
      if (sec.no_aplica) continue;
      const items = [...(sec.inspeccion_items ?? [])].sort((a: any, b: any) => a.orden - b.orden);
      for (const it of items) {
        const observaciones = (it.observaciones ?? "").trim();
        const recomendaciones = (it.recomendaciones ?? "").trim();
        if (!observaciones && !recomendaciones) continue;
        filas.push({
          inspeccionId: i.id,
          numero: i.numero,
          sede: sedes,
          area: `${sec.area_nombre} · ${it.item}`,
          fecha: fechaDe(i.fecha_hora),
          observaciones,
          recomendaciones,
          supervisor: i.nombre_realizo ?? "—",
          receptor: i.nombre_recibio ?? "—",
          fotos: [...(it.inspeccion_item_fotos ?? [])].sort((a: any, b: any) => a.id - b.id).map((f: any) => f.storage_path as string),
        });
      }
    }
  }
  return filas;
}

type Criterios = { cliente_id: number; sede_ids: number[]; desde: string; hasta: string };

/** Check list finalizados del cliente con alguna de las sedes y fecha dentro del rango. */
export async function cargarFilasReporte(supabase: Supabase, c: Criterios) {
  const { data, error } = await supabase
    .from("inspecciones")
    .select(
      "id, numero, fecha_hora, nombre_realizo, nombre_recibio, inspeccion_sedes!inner(sede_id, orden, sedes(nombre)), inspeccion_areas(area_nombre, no_aplica, orden, inspeccion_items(item, observaciones, recomendaciones, orden, inspeccion_item_fotos(id, storage_path)))",
    )
    .eq("estado", "finalizada")
    .eq("cliente_id", c.cliente_id)
    .in("inspeccion_sedes.sede_id", c.sede_ids)
    .gte("fecha_hora", inicioDia(c.desde))
    .lte("fecha_hora", finDia(c.hasta))
    .order("fecha_hora")
    .order("id")
    .limit(MAX_INSPECCIONES_REPORTE + 1);
  if (error) fallo("reporte-checklist/filas", error);

  const lista = data ?? [];
  const truncado = lista.length > MAX_INSPECCIONES_REPORTE;
  const inspecciones = lista.slice(0, MAX_INSPECCIONES_REPORTE);
  return { filas: filasDeInspecciones(inspecciones), inspecciones: inspecciones.length, truncado };
}

/** Reporte guardado con su header y el detalle calculado. Null si no existe o no es visible. */
export async function cargarReporteChecklist(supabase: Supabase, id: number) {
  const { data: r, error } = await supabase
    .from("reportes_checklist")
    .select(
      "id, cliente_id, departamento, desde, hasta, receptores, supervisores, aplicadores, created_at, clientes(nombre), reporte_checklist_sedes(sede_id, orden, sedes(nombre))",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) fallo("reporte-checklist/cabecera", error);
  if (!r) return null;

  const sedes = [...((r.reporte_checklist_sedes ?? []) as any[])]
    .sort((a, b) => a.orden - b.orden)
    .map((s) => ({ id: s.sede_id as number, nombre: (s.sedes?.nombre ?? "—") as string }));

  const detalle = await cargarFilasReporte(supabase, {
    cliente_id: r.cliente_id,
    sede_ids: sedes.map((s) => s.id),
    desde: r.desde,
    hasta: r.hasta,
  });

  return {
    id: r.id as number,
    cliente: ((r.clientes as any)?.nombre ?? "—") as string,
    departamento: (r.departamento ?? "") as string,
    desde: r.desde as string,
    hasta: r.hasta as string,
    receptores: (r.receptores ?? []) as string[],
    supervisores: (r.supervisores ?? []) as string[],
    aplicadores: (r.aplicadores ?? []) as string[],
    creado: r.created_at as string,
    ubicacion: sedes.map((s) => s.nombre).join(", "),
    cantidadSedes: sedes.length,
    ...detalle,
  };
}

export type ReporteChecklist = NonNullable<Awaited<ReturnType<typeof cargarReporteChecklist>>>;

/** URLs firmadas (1 h) de las fotos de las filas, con tope por fila y en total. */
export async function urlsFotosReporte(supabase: Supabase, filas: FilaReporte[], porFila: number, total: number) {
  const rutas: string[] = [];
  for (const f of filas) {
    for (const ruta of f.fotos.slice(0, porFila)) {
      if (rutas.length < total) rutas.push(ruta);
    }
  }
  const urls = new Map<string, string>();
  if (!rutas.length) return urls;
  const { data } = await supabase.storage.from("evidencias").createSignedUrls(rutas, 3600);
  for (const f of data ?? []) if (f.path && f.signedUrl) urls.set(f.path, f.signedUrl);
  return urls;
}
