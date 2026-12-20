import { renderToBuffer } from "@react-pdf/renderer";
import { notFound } from "next/navigation";
import { requireSesion } from "@/lib/auth";
import { cargarLogo } from "@/lib/pdf/empresa";
import { CotizacionPDF, type DatosCotizacion } from "@/lib/pdf/cotizacion";
import { respuestaPdf } from "@/lib/pdf/respuesta";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const cotizacionId = Number(id);
  if (!Number.isInteger(cotizacionId)) notFound();

  const { supabase } = await requireSesion();

  const { data: c } = await supabase
    .from("cotizaciones")
    .select("id, numero, fecha, vigencia_dias, estado, notas, subtotal, impuesto_pct, impuesto, total, solicitud_id, clientes(nombre, rnc, direccion), sedes(nombre)")
    .eq("id", cotizacionId)
    .single();
  if (!c) notFound();

  const { data: lineas } = await supabase
    .from("cotizacion_lineas")
    .select("descripcion, cantidad, precio_unitario, importe")
    .eq("cotizacion_id", c.id)
    .order("id");

  const vence = new Date(`${c.fecha}T00:00:00Z`);
  vence.setUTCDate(vence.getUTCDate() + Number(c.vigencia_dias));

  const cli: any = c.clientes;
  const sede: any = c.sedes;
  const datos: DatosCotizacion = {
    id: c.id,
    numero: c.numero,
    fecha: c.fecha,
    vencimiento: vence.toISOString().slice(0, 10),
    vigenciaDias: Number(c.vigencia_dias),
    estado: c.estado,
    notas: c.notas,
    subtotal: Number(c.subtotal),
    impuestoPct: Number(c.impuesto_pct),
    impuesto: Number(c.impuesto),
    total: Number(c.total),
    cliente: {
      nombre: cli?.nombre ?? "—",
      rnc: cli?.rnc ?? null,
      direccion: cli?.direccion ?? null,
    },
    sede: sede?.nombre ?? null,
    solicitudId: c.solicitud_id ?? null,
    lineas: (lineas ?? []).map((l: any) => ({
      descripcion: l.descripcion,
      cantidad: Number(l.cantidad),
      precio: Number(l.precio_unitario),
      importe: Number(l.importe),
    })),
  };

  const logo = await cargarLogo();
  const pdf = await renderToBuffer(<CotizacionPDF datos={datos} logo={logo} />);

  return respuestaPdf(pdf, `cotizacion-${c.numero ?? c.id}.pdf`, request);
}
