import type { createClient } from "@/lib/supabase/server";
import { ESTADOS_AGENDA } from "@/lib/agenda/constantes";
import { fechaCorta } from "@/lib/fumi";
import { finDia, inicioDia } from "@/lib/listas";
import { CONDICIONES, estadoCobroVisita, filtroTipo, type FiltrosOp } from "@/lib/operaciones";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export const SECCIONES_CUMPLIMIENTO = [
  { id: "resumen", titulo: "Resumen por cliente" },
  { id: "inspecciones", titulo: "Detalle de inspecciones" },
  { id: "visitas", titulo: "Detalle de servicios y visitas" },
] as const;
export type SeccionCumplimiento = (typeof SECCIONES_CUMPLIMIENTO)[number]["id"];

// ---------- Resumen por cliente ----------

export type FilaResumen = {
  clienteId: number;
  cliente: string;
  tipo: "Contrato" | "Eventual";
  contratos: string;
  programadas: number;
  realizadas: number;
  canceladas: number;
  /** Realizadas / programadas (sin canceladas), en %; null si no hay visitas programadas. */
  cumplimiento: number | null;
  inspecciones: number;
  hallazgos: number;
  sinDocumentar: number;
  porFacturar: number;
  /** Estimado sin ITBIS según la modalidad del contrato; null si no aplica o no se permite verlo. */
  pendiente: number | null;
};

/** Meses distintos ('YYYY-MM') de una lista de fechas. */
const mesesDe = (fechas: string[]) => new Set(fechas.map((f) => f.slice(0, 7))).size;

function aplicarRango(q: any, columna: string, f: FiltrosOp) {
  if (f.desde) q = q.gte(columna, f.desde);
  if (f.hasta) q = q.lte(columna, f.hasta);
  return q;
}

/** Igual que `aplicarRango`, para columnas con fecha y hora. */
function aplicarRangoHora(q: any, columna: string, f: FiltrosOp) {
  if (f.desde) q = q.gte(columna, inicioDia(f.desde));
  if (f.hasta) q = q.lte(columna, finDia(f.hasta));
  return q;
}

/** Una fila por cliente con actividad o contrato en el rango. El monto pendiente solo se calcula con `conMonto` (admin). */
export async function cargarResumen(supabase: Supabase, f: FiltrosOp, conMonto: boolean): Promise<FilaResumen[]> {
  let qContratos: any = supabase
    .from("contratos")
    .select("id, cliente_id, nombre, modalidad_cobro, tarifa, clientes(nombre)");
  if (f.hasta) qContratos = qContratos.lte("vigente_desde", f.hasta);
  if (f.desde) qContratos = qContratos.or(`vigente_hasta.is.null,vigente_hasta.gte.${f.desde}`);
  if (f.cliente) qContratos = qContratos.eq("cliente_id", f.cliente);
  if (f.contrato) qContratos = qContratos.eq("id", f.contrato);

  let qVisitas: any = supabase
    .from("servicio_visitas")
    .select("id, fecha, estado, servicios!inner(cliente_id, contrato_id, clientes(nombre)), hallazgos(id)")
    .limit(10000);
  qVisitas = aplicarRango(qVisitas, "fecha", f);
  if (f.cliente) qVisitas = qVisitas.eq("servicios.cliente_id", f.cliente);
  if (f.contrato) qVisitas = qVisitas.eq("servicios.contrato_id", f.contrato);
  qVisitas = filtroTipo(qVisitas, f, "servicios.cliente_id");

  let qInspecciones: any = supabase
    .from("inspecciones")
    .select(`id, cliente_id, clientes(nombre)${f.contrato ? ", solicitudes!inner(contrato_id)" : ""}`)
    .eq("estado", "finalizada")
    .limit(10000);
  qInspecciones = aplicarRangoHora(qInspecciones, "fecha_hora", f);
  if (f.cliente) qInspecciones = qInspecciones.eq("cliente_id", f.cliente);
  if (f.contrato) qInspecciones = qInspecciones.eq("solicitudes.contrato_id", f.contrato);
  qInspecciones = filtroTipo(qInspecciones, f, "cliente_id");

  let qSinDocumentar: any = supabase.from("servicios_por_documentar").select("cliente_id, cliente").limit(10000);
  if (f.cliente) qSinDocumentar = qSinDocumentar.eq("cliente_id", f.cliente);
  qSinDocumentar = filtroTipo(qSinDocumentar, f, "cliente_id");

  let qPorFacturar: any = supabase.from("visitas_por_facturar").select("visita_id, fecha, cliente_id, cliente, contrato_id").limit(10000);
  qPorFacturar = aplicarRango(qPorFacturar, "fecha", f);
  if (f.cliente) qPorFacturar = qPorFacturar.eq("cliente_id", f.cliente);
  if (f.contrato) qPorFacturar = qPorFacturar.eq("contrato_id", f.contrato);
  qPorFacturar = filtroTipo(qPorFacturar, f, "cliente_id");

  const [contratos, visitas, inspecciones, sinDocumentar, porFacturar] = await Promise.all([
    qContratos,
    qVisitas,
    qInspecciones,
    qSinDocumentar,
    qPorFacturar,
  ]);
  for (const r of [contratos, visitas, inspecciones, sinDocumentar, porFacturar]) {
    if (r.error) {
      console.error("[cumplimiento/resumen]", r.error.message);
      throw new Error("No se pudo cargar el resumen.");
    }
  }

  const porContrato = new Map<number, any>();
  const clientesContrato = new Set<number>();
  for (const c of (contratos.data ?? []) as any[]) {
    porContrato.set(c.id, c);
    clientesContrato.add(c.cliente_id);
  }

  const filas = new Map<number, FilaResumen>();
  const fila = (id: number, nombre: string | undefined) => {
    let r = filas.get(id);
    if (!r) {
      r = {
        clienteId: id,
        cliente: nombre ?? `Cliente ${id}`,
        tipo: clientesContrato.has(id) ? "Contrato" : "Eventual",
        contratos: "",
        programadas: 0,
        realizadas: 0,
        canceladas: 0,
        cumplimiento: null,
        inspecciones: 0,
        hallazgos: 0,
        sinDocumentar: 0,
        porFacturar: 0,
        pendiente: null,
      };
      filas.set(id, r);
    }
    return r;
  };

  const nombresContrato = new Map<number, string[]>();
  for (const c of porContrato.values()) {
    fila(c.cliente_id, c.clientes?.nombre);
    nombresContrato.set(c.cliente_id, [...(nombresContrato.get(c.cliente_id) ?? []), c.nombre]);
  }
  for (const v of (visitas.data ?? []) as any[]) {
    const r = fila(v.servicios.cliente_id, v.servicios.clientes?.nombre);
    if (v.estado === "cancelada") r.canceladas++;
    else {
      r.programadas++;
      if (v.estado === "realizada") r.realizadas++;
    }
    r.hallazgos += (v.hallazgos ?? []).length;
  }
  for (const e of (inspecciones.data ?? []) as any[]) fila(e.cliente_id, e.clientes?.nombre).inspecciones++;
  for (const s of (sinDocumentar.data ?? []) as any[]) fila(s.cliente_id, s.cliente).sinDocumentar++;

  const fechasPorContrato = new Map<number, string[]>();
  for (const v of (porFacturar.data ?? []) as any[]) {
    fila(v.cliente_id, v.cliente).porFacturar++;
    if (v.contrato_id) fechasPorContrato.set(v.contrato_id, [...(fechasPorContrato.get(v.contrato_id) ?? []), v.fecha]);
  }

  for (const r of filas.values()) {
    r.contratos = (nombresContrato.get(r.clienteId) ?? []).join(", ");
    r.cumplimiento = r.programadas ? Math.round((r.realizadas / r.programadas) * 100) : null;
  }

  if (conMonto) {
    for (const [contratoId, fechas] of fechasPorContrato) {
      const c = porContrato.get(contratoId);
      if (!c) continue;
      const tarifa = Number(c.tarifa);
      const monto = c.modalidad_cobro === "por_visita" ? tarifa * fechas.length : c.modalidad_cobro === "cuota_fija" ? tarifa * mesesDe(fechas) : 0;
      const r = filas.get(c.cliente_id);
      if (r) r.pendiente = (r.pendiente ?? 0) + monto;
    }
    for (const r of filas.values()) if (r.tipo === "Contrato" && r.pendiente === null) r.pendiente = 0;
  }

  return [...filas.values()]
    .filter((r) => (f.tipo === "contrato" ? r.tipo === "Contrato" : f.tipo === "eventual" ? r.tipo === "Eventual" : true))
    .sort((a, b) => a.cliente.localeCompare(b.cliente));
}

// ---------- Detalle de inspecciones ----------

/** Inspecciones finalizadas con sus ítems «No». */
export function consultaInspecciones(supabase: Supabase, f: FiltrosOp, soloConteo = false): any {
  let q: any = supabase
    .from("inspecciones")
    .select(
      soloConteo
        ? `id, cliente_id${f.contrato ? ", solicitudes!inner(contrato_id)" : ""}`
        : `id, numero, fecha_hora, solicitud_id, cliente_id, team_leader_nombre, clientes(nombre), sedes!sede_id(nombre)${f.contrato ? ", solicitudes!inner(contrato_id)" : ""}, inspeccion_areas(area_nombre, no_aplica, inspeccion_items(item, resultado, observaciones))`,
      soloConteo ? { count: "exact", head: true } : { count: "exact" },
    )
    .eq("estado", "finalizada");
  if (!soloConteo) q = q.eq("inspeccion_areas.inspeccion_items.resultado", "no");
  q = aplicarRangoHora(q, "fecha_hora", f);
  if (f.cliente) q = q.eq("cliente_id", f.cliente);
  if (f.contrato) q = q.eq("solicitudes.contrato_id", f.contrato);
  q = filtroTipo(q, f, "cliente_id");
  return soloConteo ? q : q.order("fecha_hora", { ascending: false }).order("id", { ascending: false });
}

export type FilaInspeccion = {
  id: number;
  numero: string;
  solicitudId: number | null;
  fecha: string;
  cliente: string;
  sede: string;
  teamLider: string;
  itemsNo: number;
  observaciones: string;
};

export function normalizarInspeccion(e: any): FilaInspeccion {
  const noItems = ((e.inspeccion_areas ?? []) as any[])
    .filter((a) => !a.no_aplica)
    .flatMap((a) =>
      ((a.inspeccion_items ?? []) as any[])
        .filter((i) => i.resultado === "no")
        .map((i) => `${a.area_nombre ?? "Área"}: ${i.item ?? "ítem"}${i.observaciones ? ` (${i.observaciones})` : ""}`),
    );
  return {
    id: e.id,
    numero: e.numero ?? `#${e.id}`,
    solicitudId: e.solicitud_id ?? null,
    fecha: fechaCorta(e.fecha_hora),
    cliente: e.clientes?.nombre ?? "",
    sede: e.sedes?.nombre ?? "",
    teamLider: e.team_leader_nombre ?? "—",
    itemsNo: noItems.length,
    observaciones: noItems.join(" | "),
  };
}

// ---------- Detalle de servicios y visitas ----------

export function consultaVisitas(supabase: Supabase, f: FiltrosOp, soloConteo = false): any {
  let q: any = supabase
    .from("servicio_visitas")
    .select(
      soloConteo
        ? "id, servicios!inner(cliente_id, contrato_id)"
        : "id, fecha, turno, estado, factura_id, hallazgos(id), servicios!inner(id, cliente_id, contrato_id, condicion, factura_id, sedes(nombre), clientes(nombre), servicio_personal(perfiles(nombre)))",
      soloConteo ? { count: "exact", head: true } : { count: "exact" },
    );
  q = aplicarRango(q, "fecha", f);
  if (f.cliente) q = q.eq("servicios.cliente_id", f.cliente);
  if (f.contrato) q = q.eq("servicios.contrato_id", f.contrato);
  q = filtroTipo(q, f, "servicios.cliente_id");
  return soloConteo ? q : q.order("fecha", { ascending: false }).order("id", { ascending: false });
}

export type FilaVisitaDetalle = {
  servicioId: number;
  fecha: string;
  turno: string;
  cliente: string;
  sede: string;
  condicion: string;
  estado: string;
  personal: string;
  hallazgos: number;
  cobro: string;
};

export function normalizarVisita(v: any): FilaVisitaDetalle {
  const s = v.servicios ?? {};
  const personal = [...new Set(((s.servicio_personal ?? []) as any[]).map((p) => p.perfiles?.nombre).filter(Boolean))] as string[];
  return {
    servicioId: s.id,
    fecha: fechaCorta(v.fecha),
    turno: v.turno === "noche" ? "Noche" : "Día",
    cliente: s.clientes?.nombre ?? "",
    sede: s.sedes?.nombre ?? "",
    condicion: CONDICIONES[s.condicion] ?? "",
    estado: ESTADOS_AGENDA[v.estado as keyof typeof ESTADOS_AGENDA]?.texto ?? v.estado,
    personal: personal.join(", ") || "—",
    hallazgos: (v.hallazgos ?? []).length,
    cobro: v.estado === "realizada" ? estadoCobroVisita(s.condicion, v.factura_id, s.factura_id) : "—",
  };
}

// ---------- Carga completa (CSV y PDF) ----------

export type DatosCumplimiento = {
  resumen: FilaResumen[];
  inspecciones: { filas: FilaInspeccion[]; total: number };
  visitas: { filas: FilaVisitaDetalle[]; total: number };
};

/** Las tres secciones, con hasta `maximo` filas de detalle cada una. */
export async function cargarCumplimiento(supabase: Supabase, f: FiltrosOp, conMonto: boolean, maximo: number): Promise<DatosCumplimiento> {
  const [resumen, eva, vis] = await Promise.all([
    cargarResumen(supabase, f, conMonto),
    consultaInspecciones(supabase, f).range(0, maximo - 1),
    consultaVisitas(supabase, f).range(0, maximo - 1),
  ]);
  for (const r of [eva, vis]) {
    if (r.error) {
      console.error("[cumplimiento/detalle]", r.error.message);
      throw new Error("No se pudo cargar el reporte.");
    }
  }
  return {
    resumen,
    inspecciones: { filas: ((eva.data ?? []) as any[]).map(normalizarInspeccion), total: (eva.count ?? 0) as number },
    visitas: { filas: ((vis.data ?? []) as any[]).map(normalizarVisita), total: (vis.count ?? 0) as number },
  };
}
