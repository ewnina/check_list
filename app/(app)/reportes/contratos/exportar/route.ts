import { EMPLEADOS, requireRol } from "@/lib/auth";
import { cargarCumplimiento } from "@/lib/cumplimiento";
import { respuestaCsv } from "@/lib/csv";
import { enteroPositivo, leerBase, uno } from "@/lib/listas";
import { leerTipoCliente, prepararFiltros } from "@/lib/operaciones";

const MAXIMO = 5000;

export async function GET(request: Request) {
  const { supabase, perfil } = await requireRol(...EMPLEADOS);
  const esAdmin = perfil.rol === "admin";
  const sp = Object.fromEntries(new URL(request.url).searchParams);
  const b = leerBase(sp, true);
  const f = await prepararFiltros(
    supabase,
    { cliente: enteroPositivo(uno(sp.cliente)), desde: b.desde, hasta: b.hasta },
    leerTipoCliente(uno(sp.tipo)),
    null,
  );

  const datos = await cargarCumplimiento(supabase, f, esAdmin, MAXIMO);

  const filas: string[][] = [];

  filas.push(["Resumen por cliente"]);
  filas.push([
    "Cliente", "Tipo", "Contratos", "Programadas", "Realizadas", "Canceladas", "Cumplimiento (%)", "Evaluaciones",
    "Hallazgos", "Servicios sin documentar", "Visitas por facturar", ...(esAdmin ? ["Pendiente estimado (RD$, sin ITBIS)"] : []),
  ]);
  for (const r of datos.resumen) {
    filas.push([
      r.cliente, r.tipo, r.contratos, String(r.programadas), String(r.realizadas), String(r.canceladas),
      r.cumplimiento === null ? "" : String(r.cumplimiento), String(r.evaluaciones), String(r.hallazgos),
      String(r.sinDocumentar), String(r.porFacturar), ...(esAdmin ? [r.pendiente === null ? "" : r.pendiente.toFixed(2)] : []),
    ]);
  }

  filas.push([], ["Detalle de evaluaciones"]);
  filas.push(["Fecha", "Cliente", "Sede", "Team líder", "Estado", "Ítems No", "Observaciones"]);
  for (const e of datos.evaluaciones.filas) {
    filas.push([e.fecha, e.cliente, e.sede, e.teamLider, e.completada ? "Completada" : "En curso", String(e.itemsNo), e.observaciones]);
  }

  filas.push([], ["Detalle de servicios y visitas"]);
  filas.push(["Fecha", "Turno", "Cliente", "Sede", "Condición", "Estado", "Personal", "Hallazgos", "Estado de cobro"]);
  for (const v of datos.visitas.filas) {
    filas.push([v.fecha, v.turno, v.cliente, v.sede, v.condicion, v.estado, v.personal, String(v.hallazgos), v.cobro]);
  }

  return respuestaCsv(filas, "cumplimiento-cleanerfumi.csv");
}
