import { EMPLEADOS, requireRol } from "@/lib/auth";
import { respuestaCsv } from "@/lib/csv";
import { enteroPositivo, leerBase, uno } from "@/lib/listas";
import { cargarOperaciones, type FilaOp } from "@/lib/operaciones";

const MAXIMO = 5000;

export async function GET(request: Request) {
  const { supabase, perfil } = await requireRol(...EMPLEADOS);
  const sp = Object.fromEntries(new URL(request.url).searchParams);
  const b = leerBase(sp, true);
  const f = { cliente: enteroPositivo(uno(sp.cliente)), desde: b.desde, hasta: b.hasta };

  const datos = await cargarOperaciones(supabase, f, perfil.rol === "admin", MAXIMO);

  const filas: string[][] = [["Tipo", "Fecha", "Referencia", "Cliente", "Sede", "Detalle", "Estado", "Monto (RD$)"]];
  const agregar = (tipo: string, lista: FilaOp[]) => {
    for (const x of lista) {
      filas.push([
        tipo,
        x.fecha,
        x.referencia,
        x.cliente,
        x.sede,
        x.detalle,
        x.estado,
        x.monto === null ? "" : x.monto.toFixed(2),
      ]);
    }
  };
  agregar("Solicitud", datos.solicitudes.filas);
  agregar("Evaluación", datos.evaluaciones.filas);
  agregar("Servicio", datos.servicios.filas);
  agregar("Factura", datos.facturacion.filas);

  return respuestaCsv(filas, "operaciones-cleanerfumi.csv");
}
