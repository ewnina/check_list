import { renderToBuffer } from "@react-pdf/renderer";
import { notFound } from "next/navigation";
import { EMPLEADOS, requireRol } from "@/lib/auth";
import { cargarLogo } from "@/lib/pdf/empresa";
import { ReporteChecklistPDF } from "@/lib/pdf/reporte-checklist";
import { respuestaPdf } from "@/lib/pdf/respuesta";
import { cargarReporteChecklist, MAX_FILAS_PDF, MAX_FOTOS_FILA_PDF, MAX_FOTOS_TOTAL_PDF } from "@/lib/reporte-checklist";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const reporteId = Number(id);
  if (!Number.isInteger(reporteId) || reporteId <= 0) notFound();

  const { supabase } = await requireRol(...EMPLEADOS);
  const reporte = await cargarReporteChecklist(supabase, reporteId);
  if (!reporte) notFound();

  const filas = reporte.filas.slice(0, MAX_FILAS_PDF).map((f) => ({ ...f, fotos: f.fotos.slice(0, MAX_FOTOS_FILA_PDF) }));
  const rutas: string[] = [];
  for (const f of filas) for (const ruta of f.fotos) if (rutas.length < MAX_FOTOS_TOTAL_PDF) rutas.push(ruta);

  const imagenes = new Map<string, Buffer>();
  for (let i = 0; i < rutas.length; i += 10) {
    await Promise.all(
      rutas.slice(i, i + 10).map(async (ruta) => {
        const { data, error } = await supabase.storage.from("evidencias").download(ruta);
        if (error || !data) {
          console.error("[reporte-checklist/pdf/foto]", ruta, error?.message);
          return;
        }
        imagenes.set(ruta, Buffer.from(await data.arrayBuffer()));
      }),
    );
  }

  const logo = await cargarLogo();
  const pdf = await renderToBuffer(
    <ReporteChecklistPDF datos={{ reporte, filas, imagenes, omitidas: reporte.filas.length - filas.length }} logo={logo} />,
  );

  return respuestaPdf(pdf, `resumen-checklist-${reporteId}.pdf`, request);
}
