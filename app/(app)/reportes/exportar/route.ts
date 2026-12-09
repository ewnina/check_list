import { requireSesion } from "@/lib/auth";
import { respuestaCsv } from "@/lib/csv";
import { fechaCorta } from "@/lib/fumi";
import { cargarServicios, leerFiltros } from "@/lib/reportes";

const TURNOS: Record<string, string> = { dia: "Día", noche: "Noche" };

export async function GET(request: Request) {
  const { supabase } = await requireSesion();
  const url = new URL(request.url);
  const filtros = leerFiltros(Object.fromEntries(url.searchParams));
  const servicios = await cargarServicios(supabase, filtros);

  const filas: string[][] = [
    ["Servicio", "Cliente", "Sede", "Fecha", "Turno", "Área", "Hallazgo", "Recomendación", "Receptor"],
  ];
  for (const s of servicios) {
    for (const v of s.servicio_visitas ?? []) {
      if (filtros.desde && v.fecha < filtros.desde) continue;
      if (filtros.hasta && v.fecha > filtros.hasta) continue;
      for (const h of v.hallazgos ?? []) {
        filas.push([
          String(s.id),
          s.facturas?.solicitudes?.clientes?.nombre ?? "",
          s.sedes?.nombre ?? "",
          fechaCorta(v.fecha),
          TURNOS[v.turno] ?? v.turno,
          h.areas?.nombre ?? "",
          h.hallazgo,
          h.recomendacion ?? "",
          h.receptor_nombre ?? "",
        ]);
      }
    }
  }

  return respuestaCsv(filas, "hallazgos-cleanerfumi.csv");
}
