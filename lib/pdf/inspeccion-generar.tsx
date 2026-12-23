import { renderToBuffer } from "@react-pdf/renderer";
import type { createClient } from "@/lib/supabase/server";
import { fechaDe, fechaHoraDe, horaDe, textoLugar } from "@/lib/checklist";
import { cargarLogo } from "./empresa";
import { InspeccionPDF, type DatosInspeccionPDF } from "./inspeccion";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export const BUCKET_PDF = "inspecciones-pdf";

/**
 * PDF de una inspección finalizada. Si ya está guardado en el bucket privado lo reutiliza
 * (una inspección finalizada no cambia); si no, lo genera y, con `guardar`, lo almacena.
 * Devuelve null si no existe, no es visible para el usuario o aún es borrador.
 */
export async function obtenerPdfInspeccion(supabase: Supabase, id: number, { guardar, forzar = false }: { guardar: boolean; forzar?: boolean }) {
  const { data: i } = await supabase
    .from("inspecciones")
    .select(
      "id, numero, estado, fecha_hora, pdf_path, team_leader_nombre, nombre_realizo, firma_realizo_url, firma_realizo_at, nombre_recibio, firma_recibio_url, firma_recibio_at, sedes!sede_id(nombre, clientes(nombre)), inspeccion_sedes(orden, sedes(nombre)), inspeccion_areas(area_nombre, no_aplica, orden, areas(nombre), inspeccion_items(item, resultado, observaciones, recomendaciones, orden, inspeccion_item_fotos(id, storage_path)))",
    )
    .eq("id", id)
    .maybeSingle();
  if (!i || i.estado !== "finalizada") return null;

  const sede: any = i.sedes;
  const nombresSedes = [...((i.inspeccion_sedes ?? []) as any[])].sort((a, b) => a.orden - b.orden).map((s) => s.sedes?.nombre as string);
  const sedesTexto = nombresSedes.length ? nombresSedes : [sede?.nombre];
  const lugar = textoLugar(sede?.clientes?.nombre, sedesTexto);
  const resumen = { numero: i.numero as string, lugar: textoLugar(sede?.clientes?.nombre, sedesTexto, 3), fecha: fechaDe(i.fecha_hora) };

  if (i.pdf_path && !forzar) {
    const { data } = await supabase.storage.from(BUCKET_PDF).download(i.pdf_path);
    if (data) return { ...resumen, pdf: new Uint8Array(await data.arrayBuffer()) };
  }

  let faltantes = 0;
  async function descargar(ruta: string | null) {
    if (!ruta) return null;
    const { data, error } = await supabase.storage.from("evidencias").download(ruta);
    if (error || !data) {
      faltantes++;
      console.error("[checklist/pdf/descarga]", ruta, error?.message);
      return null;
    }
    return Buffer.from(await data.arrayBuffer());
  }

  async function itemsConFotos(items: any[]) {
    const ordenados = [...items].sort((x, y) => x.orden - y.orden);
    return Promise.all(
      ordenados.map(async (it) => {
        const rutas = [...it.inspeccion_item_fotos].sort((f: any, g: any) => f.id - g.id).map((f: any) => f.storage_path as string);
        const fotos = (await Promise.all(rutas.map(descargar))).filter((b) => b !== null);
        return { item: it.item, resultado: it.resultado, observaciones: it.observaciones, recomendaciones: it.recomendaciones, fotos };
      }),
    );
  }

  const [firmaRealizo, firmaRecibio, logo] = await Promise.all([
    descargar(i.firma_realizo_url),
    descargar(i.firma_recibio_url),
    cargarLogo(),
  ]);

  const areasOrdenadas = [...((i.inspeccion_areas ?? []) as any[])].sort((a, b) => a.orden - b.orden);
  const areas = await Promise.all(
    areasOrdenadas.map(async (a) => ({
      nombre: a.areas?.nombre ? `${a.area_nombre} · ${a.areas.nombre}` : (a.area_nombre as string),
      noAplica: a.no_aplica as boolean,
      items: a.no_aplica ? [] : await itemsConFotos(a.inspeccion_items),
    })),
  );

  const datos: DatosInspeccionPDF = {
    numero: i.numero,
    lugar,
    teamLider: i.team_leader_nombre,
    fecha: fechaDe(i.fecha_hora),
    hora: horaDe(i.fecha_hora),
    areas,
    realizo: { nombre: i.nombre_realizo ?? "", fecha: i.firma_realizo_at ? fechaHoraDe(i.firma_realizo_at) : "", firma: firmaRealizo },
    recibio: { nombre: i.nombre_recibio ?? "", fecha: i.firma_recibio_at ? fechaHoraDe(i.firma_recibio_at) : "", firma: firmaRecibio },
  };

  const pdf = new Uint8Array(await renderToBuffer(<InspeccionPDF datos={datos} logo={logo} />));

  // Un PDF al que le faltaron fotos o firmas no se guarda, para no repetir el defecto en cada descarga.
  if (guardar && faltantes === 0) {
    const ruta = `${i.id}.pdf`;
    const { error } = await supabase.storage
      .from(BUCKET_PDF)
      .upload(ruta, pdf, { contentType: "application/pdf", upsert: true });
    if (error) {
      console.error("[checklist/pdf/guardar]", error.message);
    } else {
      await supabase.from("inspecciones").update({ pdf_path: ruta, pdf_generado_at: new Date().toISOString() }).eq("id", i.id);
    }
  }

  return { ...resumen, pdf };
}
