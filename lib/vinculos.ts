import type { requireSesion } from "@/lib/auth";
import { fechaCorta, moneda } from "@/lib/fumi";

type Supabase = Awaited<ReturnType<typeof requireSesion>>["supabase"];

export type TipoVinculo = "solicitudes" | "inspecciones" | "cotizaciones" | "facturas" | "servicios" | "contratos";
export type OpcionVinculo = { id: number; etiqueta: string };

const corto = (t: string | null | undefined, n: number) => ((t ?? "").length > n ? `${(t ?? "").slice(0, n)}…` : (t ?? ""));

const CONFIG: Record<TipoVinculo, { columnas: string; etiqueta: (f: any) => string }> = {
  solicitudes: { columnas: "id, descripcion", etiqueta: (f) => `Solicitud #${f.id} · ${corto(f.descripcion, 40)}` },
  inspecciones: {
    columnas: "id, numero, fecha_hora, sedes!sede_id(nombre)",
    etiqueta: (f) => `${f.numero ?? `Inspección #${f.id}`} · ${f.sedes?.nombre ?? "Sin sede"} · ${fechaCorta(f.fecha_hora)}`,
  },
  cotizaciones: {
    columnas: "id, numero, fecha, total",
    etiqueta: (f) => `${f.numero ?? `Cotización #${f.id}`} · ${fechaCorta(f.fecha)} · ${moneda(f.total)}`,
  },
  facturas: {
    columnas: "id, numero, fecha, total",
    etiqueta: (f) => `${f.numero ?? `Factura #${f.id}`} · ${fechaCorta(f.fecha)} · ${moneda(f.total)}`,
  },
  servicios: { columnas: "id, created_at, estado", etiqueta: (f) => `Servicio #${f.id} · ${fechaCorta(f.created_at)} · ${f.estado}` },
  contratos: { columnas: "id, nombre", etiqueta: (f) => `Contrato · ${f.nombre}` },
};

/** candidatosVinculo(supabase, tipo, clienteId) → hasta 100 documentos del mismo cliente, los más recientes primero, como {id, etiqueta}. */
export async function candidatosVinculo(supabase: Supabase, tipo: TipoVinculo, clienteId: number): Promise<OpcionVinculo[]> {
  const cfg = CONFIG[tipo];
  const { data, error } = await supabase
    .from(tipo)
    .select(cfg.columnas)
    .eq("cliente_id", clienteId)
    .order("id", { ascending: false })
    .limit(100);
  if (error) {
    console.error(`[vinculos/${tipo}]`, error.message);
    return [];
  }
  return ((data ?? []) as any[]).map((f) => ({ id: f.id, etiqueta: cfg.etiqueta(f) }));
}

/** validarVinculo(supabase, tipo, id, clienteId) → el id si ese documento existe y es del cliente; si no, null. */
export async function validarVinculo(
  supabase: Supabase,
  tipo: TipoVinculo,
  id: number | null,
  clienteId: number,
): Promise<number | null> {
  if (!id) return null;
  const { data } = await supabase.from(tipo).select("id").eq("id", id).eq("cliente_id", clienteId).maybeSingle();
  return data?.id ?? null;
}

/** idOpcional(formData, campo) → entero positivo, o null si el campo viene vacío («Sin asociar»); lanza si es inválido. */
export function idOpcional(formData: FormData, campo: string): number | null {
  const crudo = String(formData.get(campo) ?? "").trim();
  if (!crudo) return null;
  const n = Number(crudo);
  if (!Number.isInteger(n) || n <= 0) throw new Error("Datos inválidos");
  return n;
}
