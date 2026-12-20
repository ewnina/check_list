import type { createClient } from "@/lib/supabase/server";
import { mesActual } from "@/lib/listas";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type Filtros = { cliente: number | null; desde: string | null; hasta: string | null };

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

function uno(valor: string | string[] | undefined) {
  return Array.isArray(valor) ? valor[0] : valor;
}

/** Sin parámetro de fecha = mes actual; con parámetro vacío = sin límite. */
export function leerFiltros(sp: Record<string, string | string[] | undefined>): Filtros {
  const mes = mesActual();
  const cliente = Number(uno(sp.cliente));
  const desde = sp.desde === undefined ? mes.desde : (uno(sp.desde) ?? "");
  const hasta = sp.hasta === undefined ? mes.hasta : (uno(sp.hasta) ?? "");
  return {
    cliente: Number.isInteger(cliente) && cliente > 0 ? cliente : null,
    desde: FECHA.test(desde) ? desde : null,
    hasta: FECHA.test(hasta) ? hasta : null,
  };
}

/** Las fechas siempre se incluyen (aunque vacías) para que "sin límite" se conserve al exportar o paginar. */
export function filtrosAQuery(f: Filtros) {
  const q = new URLSearchParams();
  if (f.cliente) q.set("cliente", String(f.cliente));
  q.set("desde", f.desde ?? "");
  q.set("hasta", f.hasta ?? "");
  return q.toString();
}

/** Servicios terminados con visitas, hallazgos y aplicaciones, filtrados por cliente y fechas de visita. */
export async function cargarServicios(supabase: Supabase, filtros: Filtros) {
  const { data, error } = await supabase
    .from("servicios")
    .select(
      "id, frecuencia, resumen_enviado_at, sedes(nombre), cliente_id, solicitud_id, clientes(nombre), facturas(numero, estado, total), servicio_visitas(id, fecha, turno, aplicaciones(id, producto, areas(nombre)), hallazgos(id, hallazgo, recomendacion, receptor_nombre, areas(nombre)))",
    )
    .eq("estado", "terminado")
    .eq("servicio_visitas.estado", "realizada")
    .order("id", { ascending: false });
  if (error) {
    console.error("[cargarServicios]", error.message);
    throw new Error("No se pudieron cargar los reportes.");
  }

  return ((data ?? []) as any[]).filter((s) => {
    if (filtros.cliente && s.cliente_id !== filtros.cliente) return false;
    if (!filtros.desde && !filtros.hasta) return true;
    return (s.servicio_visitas ?? []).some(
      (v: any) => (!filtros.desde || v.fecha >= filtros.desde) && (!filtros.hasta || v.fecha <= filtros.hasta),
    );
  });
}

/** Datos completos de un reporte de servicio terminado (o null si no existe o no se puede ver). */
export async function cargarReporte(supabase: Supabase, servicioId: number) {
  const { data: s } = await supabase
    .from("servicios")
    .select(
      "id, estado, frecuencia, receptor_nombre, receptor_firma_url, resumen_enviado_at, sedes(nombre, direccion), solicitud_id, clientes(nombre, email, direccion)",
    )
    .eq("id", servicioId)
    .single();
  if (!s || s.estado !== "terminado") return null;

  const [{ data: personal }, { data: visitas }, { data: nombresData }] = await Promise.all([
    supabase.from("servicio_personal").select("perfil_id, funcion").eq("servicio_id", s.id),
    supabase
      .from("servicio_visitas")
      .select(
        "id, fecha, turno, aplicaciones(id, producto, ingrediente_activo, dosis, plaga_objetivo, metodo, areas(nombre)), hallazgos(id, hallazgo, recomendacion, receptor_nombre, supervisor_id, plan_estado, plan_fecha, plan_responsable, plan_observaciones, areas(nombre), hallazgo_fotos(id, storage_path))",
      )
      .eq("servicio_id", s.id)
      .eq("estado", "realizada")
      .order("fecha")
      .order("id"),
    supabase.rpc("nombres_servicio", { p_servicio: s.id }),
  ]);

  const nombres = new Map<string, string>((nombresData ?? []).map((n: any) => [n.perfil_id, n.nombre]));

  const rutas: string[] = [];
  for (const v of (visitas ?? []) as any[])
    for (const h of v.hallazgos ?? []) for (const f of h.hallazgo_fotos ?? []) rutas.push(f.storage_path);
  if (s.receptor_firma_url) rutas.push(s.receptor_firma_url);

  const urls = new Map<string, string>();
  if (rutas.length) {
    const { data: firmadas } = await supabase.storage.from("evidencias").createSignedUrls(rutas, 3600);
    for (const f of firmadas ?? []) if (f.path && f.signedUrl) urls.set(f.path, f.signedUrl);
  }

  return { s: s as any, personal: (personal ?? []) as any[], visitas: (visitas ?? []) as any[], nombres, urls };
}
