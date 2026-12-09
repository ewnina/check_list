import { renderToBuffer } from "@react-pdf/renderer";
import { respuestaPdf } from "@/lib/pdf/respuesta";
import { notFound } from "next/navigation";
import { requireSesion } from "@/lib/auth";
import { cargarLogo, descargarImagen } from "@/lib/pdf/empresa";
import { ReportePDF } from "@/lib/pdf/reporte";
import { cargarReporte } from "@/lib/reportes";

const MAX_IMAGENES = 60;

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const servicioId = Number(id);
  if (!Number.isInteger(servicioId)) notFound();

  const { supabase } = await requireSesion();
  const datos = await cargarReporte(supabase, servicioId);
  if (!datos) notFound();

  const imagenes = new Map<string, Buffer>();
  const pendientes = [...datos.urls].slice(0, MAX_IMAGENES);
  await Promise.all(
    pendientes.map(async ([ruta, url]) => {
      const img = await descargarImagen(url);
      if (img) imagenes.set(ruta, img);
    }),
  );

  const logo = await cargarLogo();
  const pdf = await renderToBuffer(<ReportePDF datos={{ ...datos, imagenes }} logo={logo} />);

  return respuestaPdf(pdf, `reporte-servicio-${servicioId}.pdf`, request);
}
