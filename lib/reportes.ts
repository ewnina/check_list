import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type Filtros = { cliente: number | null; desde: string | null; hasta: string | null };

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

function uno(valor: string | string[] | undefined) {
  return Array.isArray(valor) ? valor[0] : valor;
}

export function leerFiltros(sp: Record<string, string | string[] | undefined>): Filtros {
  const cliente = Number(uno(sp.cliente));
  const desde = uno(sp.desde) ?? "";
  const hasta = uno(sp.hasta) ?? "";
  return {
    cliente: Number.isInteger(cliente) && cliente > 0 ? cliente : null,
    desde: FECHA.test(desde) ? desde : null,
    hasta: FECHA.test(hasta) ? hasta : null,
  };
}

export function filtrosAQuery(f: Filtros) {
  const q = new URLSearchParams();
  if (f.cliente) q.set("cliente", String(f.cliente));
  if (f.desde) q.set("desde", f.desde);
  if (f.hasta) q.set("hasta", f.hasta);
  return q.toString();
}

/** Servicios terminados con visitas, hallazgos y aplicaciones, filtrados por cliente y fechas de visita. */
export async function cargarServicios(supabase: Supabase, filtros: Filtros) {
  const { data, error } = await supabase
    .from("servicios")
    .select(
      "id, frecuencia, resumen_enviado_at, sedes(nombre), facturas(numero, estado, total, solicitudes(id, cliente_id, clientes(nombre))), servicio_visitas(id, fecha, turno, aplicaciones(id, producto, areas(nombre)), hallazgos(id, hallazgo, recomendacion, receptor_nombre, areas(nombre)))",
    )
    .eq("estado", "terminado")
    .order("id", { ascending: false });
  if (error) {
    console.error("[cargarServicios]", error.message);
    throw new Error("No se pudieron cargar los reportes.");
  }

  return ((data ?? []) as any[]).filter((s) => {
    if (filtros.cliente && s.facturas?.solicitudes?.cliente_id !== filtros.cliente) return false;
    if (!filtros.desde && !filtros.hasta) return true;
    return (s.servicio_visitas ?? []).some(
      (v: any) => (!filtros.desde || v.fecha >= filtros.desde) && (!filtros.hasta || v.fecha <= filtros.hasta),
    );
  });
}
