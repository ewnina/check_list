import type { createClient } from "@/lib/supabase/server";
import { ESTADOS, ESTADOS_FACTURA, ESTADOS_SERVICIO, fechaCorta } from "@/lib/fumi";
import { finDia, inicioDia } from "@/lib/listas";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export const SECCIONES_OP = [
  { id: "solicitudes", titulo: "Solicitudes recibidas" },
  { id: "evaluaciones", titulo: "Evaluaciones realizadas" },
  { id: "servicios", titulo: "Visitas de servicio" },
  { id: "facturacion", titulo: "Facturación" },
] as const;

export type SeccionOp = (typeof SECCIONES_OP)[number]["id"];

export type FiltrosOp = { cliente: number | null; desde: string; hasta: string };

/**
 * Consulta base de cada tipo de operación dentro del rango de fechas (y cliente), ya ordenada por fecha.
 * Con `soloConteo` solo devuelve el total (sin filas).
 */
export function consultaOp(supabase: Supabase, seccion: SeccionOp, f: FiltrosOp, soloConteo = false): any {
  const opciones = soloConteo ? ({ count: "exact", head: true } as const) : ({ count: "exact" } as const);
  const orden = (q: any, columna: string) =>
    soloConteo ? q : q.order(columna, { ascending: false }).order("id", { ascending: false });

  if (seccion === "solicitudes") {
    let q: any = supabase
      .from("solicitudes")
      .select("id, descripcion, estado, created_at, clientes(nombre), sedes(nombre)", opciones);
    if (f.cliente) q = q.eq("cliente_id", f.cliente);
    if (f.desde) q = q.gte("created_at", inicioDia(f.desde));
    if (f.hasta) q = q.lte("created_at", finDia(f.hasta));
    return orden(q, "created_at");
  }

  if (seccion === "evaluaciones") {
    let q: any = supabase
      .from("evaluaciones")
      .select("id, fecha, completada, perfiles(nombre), solicitudes!inner(id, cliente_id, clientes(nombre), sedes(nombre))", opciones);
    if (f.cliente) q = q.eq("solicitudes.cliente_id", f.cliente);
    if (f.desde) q = q.gte("fecha", f.desde);
    if (f.hasta) q = q.lte("fecha", f.hasta);
    return orden(q, "fecha");
  }

  if (seccion === "servicios") {
    let q: any = supabase
      .from("servicio_visitas")
      .select(
        "id, fecha, turno, aplicaciones(id), hallazgos(id), servicios!inner(id, estado, sedes(nombre), facturas!inner(solicitudes!inner(id, cliente_id, clientes(nombre))))",
        opciones,
      );
    if (f.cliente) q = q.eq("servicios.facturas.solicitudes.cliente_id", f.cliente);
    if (f.desde) q = q.gte("fecha", f.desde);
    if (f.hasta) q = q.lte("fecha", f.hasta);
    return orden(q, "fecha");
  }

  let q: any = supabase
    .from("facturas")
    .select("id, numero, ncf, fecha, total, estado, solicitudes!inner(id, cliente_id, clientes(nombre), sedes(nombre))", opciones);
  if (f.cliente) q = q.eq("solicitudes.cliente_id", f.cliente);
  if (f.desde) q = q.gte("fecha", f.desde);
  if (f.hasta) q = q.lte("fecha", f.hasta);
  return orden(q, "fecha");
}

/** Suma de las facturas emitidas o pagadas (con ITBIS) dentro del filtro. */
export async function totalFacturado(supabase: Supabase, f: FiltrosOp) {
  let q: any = supabase
    .from("facturas")
    .select("total, solicitudes!inner(cliente_id)")
    .in("estado", ["emitida", "pagada"]);
  if (f.cliente) q = q.eq("solicitudes.cliente_id", f.cliente);
  if (f.desde) q = q.gte("fecha", f.desde);
  if (f.hasta) q = q.lte("fecha", f.hasta);
  const { data, error } = await q;
  if (error) {
    console.error("[operaciones/total]", error.message);
    return 0;
  }
  return ((data ?? []) as any[]).reduce((suma, fila) => suma + Number(fila.total), 0);
}

// ---------- Datos normalizados (los comparten el CSV y el PDF) ----------

export type FilaOp = {
  fecha: string;
  referencia: string;
  cliente: string;
  sede: string;
  detalle: string;
  estado: string;
  monto: number | null;
};

export type DatosOp = Record<SeccionOp, { filas: FilaOp[]; total: number }> & { facturado: number };

const TURNOS: Record<string, string> = { dia: "Día", noche: "Noche" };

/** Carga y normaliza las cuatro secciones (hasta `maximo` filas cada una). Facturación solo para admin. */
export async function cargarOperaciones(
  supabase: Supabase,
  f: FiltrosOp,
  esAdmin: boolean,
  maximo: number,
): Promise<DatosOp> {
  const pedir = async (seccion: SeccionOp) => {
    const { data, error, count } = await consultaOp(supabase, seccion, f).range(0, maximo - 1);
    if (error) {
      console.error(`[operaciones/${seccion}]`, error.message);
      throw new Error("No se pudieron cargar las operaciones.");
    }
    return { crudas: (data ?? []) as any[], total: (count ?? 0) as number };
  };

  const [sol, eva, ser, fac, facturado] = await Promise.all([
    pedir("solicitudes"),
    pedir("evaluaciones"),
    pedir("servicios"),
    esAdmin ? pedir("facturacion") : Promise.resolve({ crudas: [] as any[], total: 0 }),
    esAdmin ? totalFacturado(supabase, f) : Promise.resolve(0),
  ]);

  return {
    facturado,
    solicitudes: {
      total: sol.total,
      filas: sol.crudas.map((s) => ({
        fecha: fechaCorta(s.created_at),
        referencia: `#${s.id}`,
        cliente: s.clientes?.nombre ?? "",
        sede: s.sedes?.nombre ?? "",
        detalle: s.descripcion ?? "",
        estado: ESTADOS[s.estado]?.texto ?? s.estado,
        monto: null,
      })),
    },
    evaluaciones: {
      total: eva.total,
      filas: eva.crudas.map((e) => ({
        fecha: fechaCorta(e.fecha),
        referencia: `Solicitud #${e.solicitudes?.id}`,
        cliente: e.solicitudes?.clientes?.nombre ?? "",
        sede: e.solicitudes?.sedes?.nombre ?? "",
        detalle: `Team líder: ${e.perfiles?.nombre ?? "—"}`,
        estado: e.completada ? "Completada" : "En curso",
        monto: null,
      })),
    },
    servicios: {
      total: ser.total,
      filas: ser.crudas.map((v) => ({
        fecha: fechaCorta(v.fecha),
        referencia: `Servicio #${v.servicios?.id}`,
        cliente: v.servicios?.facturas?.solicitudes?.clientes?.nombre ?? "",
        sede: v.servicios?.sedes?.nombre ?? "",
        detalle: `${TURNOS[v.turno] ?? v.turno} · ${(v.aplicaciones ?? []).length} aplicaciones · ${(v.hallazgos ?? []).length} hallazgos`,
        estado: ESTADOS_SERVICIO[v.servicios?.estado]?.texto ?? v.servicios?.estado ?? "",
        monto: null,
      })),
    },
    facturacion: {
      total: fac.total,
      filas: fac.crudas.map((x) => ({
        fecha: fechaCorta(x.fecha),
        referencia: x.numero ?? `#${x.id}`,
        cliente: x.solicitudes?.clientes?.nombre ?? "",
        sede: x.solicitudes?.sedes?.nombre ?? "",
        detalle: x.ncf ? `NCF ${x.ncf}` : "",
        estado: ESTADOS_FACTURA[x.estado]?.texto ?? x.estado,
        monto: Number(x.total),
      })),
    },
  };
}
