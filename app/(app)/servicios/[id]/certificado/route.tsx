import { renderToBuffer } from "@react-pdf/renderer";
import { respuestaPdf } from "@/lib/pdf/respuesta";
import { notFound } from "next/navigation";
import { rechazar, requireSesion } from "@/lib/auth";
import { cargarCertificado } from "@/lib/certificado";
import { fechaCorta } from "@/lib/fumi";
import { CertificadoPDF } from "@/lib/pdf/certificado";
import { cargarImagenPublica, cargarLogo } from "@/lib/pdf/empresa";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const servicioId = Number(id);
  if (!Number.isInteger(servicioId)) notFound();

  const { supabase, esEmpleado } = await requireSesion();
  const datos = await cargarCertificado(supabase, servicioId);
  if (!datos) notFound();
  if (!esEmpleado && datos.servicio.estado !== "terminado") notFound();

  if (!datos.filas.length) {
    const destino = esEmpleado ? `/servicios/${servicioId}` : "/reportes";
    rechazar(destino, "El servicio todavía no tiene productos aplicados: no hay datos para el certificado.");
  }

  const [logo, sello, firmaPrestador] = await Promise.all([
    cargarLogo(),
    cargarImagenPublica("sello-cleanerfumi.png"),
    cargarImagenPublica("firma-prestador.png"),
  ]);

  const pdf = await renderToBuffer(
    <CertificadoPDF
      cliente={datos.cliente}
      filas={datos.filas}
      sede={datos.sede}
      receptor={datos.servicio.receptor_nombre}
      fechaCertificado={datos.ultimaFecha ? fechaCorta(datos.ultimaFecha) : "—"}
      logo={logo}
      sello={sello}
      firmaPrestador={firmaPrestador}
      firmaReceptor={datos.firmaReceptor}
    />,
  );

  return respuestaPdf(pdf, `certificado-servicio-${servicioId}.pdf`, request);
}
