import { requireSesion } from "@/lib/auth";
import { fechaCorta } from "@/lib/fumi";
import { cargarServicios, leerFiltros } from "@/lib/reportes";

const TURNOS: Record<string, string> = { dia: "Día", noche: "Noche" };

// Evita inyección de fórmulas al abrir el CSV en Excel.
function celda(valor: unknown) {
  let t = String(valor ?? "");
  if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
  return `"${t.replace(/"/g, '""')}"`;
}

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

  const csv = "﻿" + filas.map((f) => f.map(celda).join(",")).join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="hallazgos-cleanerfumi.csv"',
      "Cache-Control": "no-store",
    },
  });
}
