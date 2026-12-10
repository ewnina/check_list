import { renderToBuffer } from "@react-pdf/renderer";
import { respuestaPdf } from "@/lib/pdf/respuesta";
import { notFound } from "next/navigation";
import { requireSesion } from "@/lib/auth";
import { fechaCorta } from "@/lib/fumi";
import { cargarLogo } from "@/lib/pdf/empresa";
import { FacturaPDF, type DatosFactura } from "@/lib/pdf/factura";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const facturaId = Number(id);
  if (!Number.isInteger(facturaId)) notFound();

  const { supabase } = await requireSesion();

  const { data: f } = await supabase
    .from("facturas")
    .select("id, numero, fecha, estado, periodo_desde, periodo_hasta, ncf, ncf_tipo, ncf_vence, subtotal, impuesto_pct, impuesto, total, clientes(nombre, rnc, direccion), contratos(nombre), solicitudes(id, sedes(nombre))")
    .eq("id", facturaId)
    .single();
  if (!f) notFound();

  const { data: lineas } = await supabase
    .from("factura_lineas")
    .select("descripcion, cantidad, precio_unitario, importe")
    .eq("factura_id", f.id)
    .order("id");

  const sol: any = f.solicitudes;
  const datos: DatosFactura = {
    id: f.id,
    numero: f.numero,
    fecha: f.fecha,
    estado: f.estado,
    subtotal: Number(f.subtotal),
    impuestoPct: Number(f.impuesto_pct),
    impuesto: Number(f.impuesto),
    total: Number(f.total),
    cliente: {
      nombre: (f.clientes as any)?.nombre ?? "—",
      rnc: (f.clientes as any)?.rnc ?? null,
      direccion: (f.clientes as any)?.direccion ?? null,
    },
    sede: sol?.sedes?.nombre ?? null,
    solicitudId: sol?.id ?? null,
    contrato: (f.contratos as any)?.nombre ?? null,
    periodo: f.periodo_desde && f.periodo_hasta ? `${fechaCorta(f.periodo_desde)} al ${fechaCorta(f.periodo_hasta)}` : null,
    ncf: f.ncf,
    ncfVence: f.ncf_vence,
    ncfTipo: f.ncf_tipo,
    lineas: (lineas ?? []).map((l: any) => ({
      descripcion: l.descripcion,
      cantidad: Number(l.cantidad),
      precio: Number(l.precio_unitario),
      importe: Number(l.importe),
    })),
  };

  const logo = await cargarLogo();
  const pdf = await renderToBuffer(<FacturaPDF datos={datos} logo={logo} />);

  return respuestaPdf(pdf, `factura-${f.numero ?? f.id}.pdf`, request);
}
