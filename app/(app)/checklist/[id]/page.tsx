import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { requireSesion } from "@/lib/auth";
import { cargarCatalogo } from "@/lib/checklist-datos";
import { fechaDe, fechaHoraDe, type DatosInspeccion } from "@/lib/checklist";
import { BotonVistaPrevia } from "@/components/layout/vista-previa";
import { ContentHeader } from "@/components/layout/content-header";
import { Card } from "@/components/layout/card";
import { EnviarInspeccion } from "@/components/checklist/enviar-inspeccion";
import { InspeccionForm } from "@/components/checklist/inspeccion-form";

async function Contenido({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const inspeccionId = Number(id);
  if (!Number.isInteger(inspeccionId) || inspeccionId <= 0) notFound();

  const { supabase, esEmpleado } = await requireSesion();

  const { data: i } = await supabase
    .from("inspecciones")
    .select(
      "id, numero, estado, fecha_hora, sede_id, team_leader_id, team_leader_nombre, nombre_realizo, firma_realizo_url, firma_realizo_at, nombre_recibio, firma_recibio_url, firma_recibio_at, sedes(nombre, clientes(nombre)), inspeccion_areas(id, tipo_area_id, area_nombre, no_aplica, orden, inspeccion_items(id, item_id, item, resultado, observaciones, orden, inspeccion_item_fotos(id, storage_path)))",
    )
    .eq("id", inspeccionId)
    .maybeSingle();
  if (!i) notFound();

  const finalizada = i.estado === "finalizada";
  const soloLectura = finalizada || !esEmpleado;

  const sede: any = i.sedes;
  const textoSede = `${sede?.clientes?.nombre ?? "—"} · ${sede?.nombre ?? "—"}`;
  const catalogo = soloLectura ? null : await cargarCatalogo(supabase);

  const areas = [...((i.inspeccion_areas ?? []) as any[])]
    .sort((a, b) => a.orden - b.orden)
    .map((a) => ({
      tipo_area_id: a.tipo_area_id as number | null,
      area_nombre: a.area_nombre as string,
      no_aplica: a.no_aplica as boolean,
      items: [...(a.inspeccion_items as any[])]
        .sort((x, y) => x.orden - y.orden)
        .map((it) => ({
          item_id: it.item_id as number | null,
          item: it.item as string,
          resultado: it.resultado as "ok" | "no" | null,
          observaciones: (it.observaciones ?? "") as string,
          fotos: [...it.inspeccion_item_fotos].sort((f: any, g: any) => f.id - g.id).map((f: any) => f.storage_path as string),
        })),
    }));

  const rutas = [i.firma_realizo_url, i.firma_recibio_url, ...areas.flatMap((a) => a.items.flatMap((it) => it.fotos))].filter(Boolean) as string[];
  const urls = new Map<string, string>();
  if (rutas.length) {
    const { data: firmadas } = await supabase.storage.from("evidencias").createSignedUrls(rutas, 3600);
    for (const f of firmadas ?? []) if (f.path && f.signedUrl) urls.set(f.path, f.signedUrl);
  }

  const { data: envios } =
    finalizada && esEmpleado
      ? await supabase
          .from("inspeccion_envios")
          .select("id, canal, destinatario, estado, error_msg, enviado_at, perfiles(nombre)")
          .eq("inspeccion_id", i.id)
          .order("enviado_at", { ascending: false })
          .limit(50)
      : { data: [] };

  const inicial: DatosInspeccion = {
    sede_id: i.sede_id,
    team_leader_id: i.team_leader_id,
    areas,
    realizo: { nombre: i.nombre_realizo ?? "", ruta: i.firma_realizo_url, at: i.firma_realizo_at },
    recibio: { nombre: i.nombre_recibio ?? "", ruta: i.firma_recibio_url, at: i.firma_recibio_at },
  };

  return (
    <>
      <ContentHeader
        titulo={i.numero}
        subtitulo={finalizada ? "Inspección finalizada" : "Borrador"}
        migas={[{ texto: "Check list", href: "/checklist" }, { texto: i.numero }]}
        acciones={
          finalizada ? (
            <div className="flex flex-wrap gap-2">
              <BotonVistaPrevia href={`/checklist/${i.id}/pdf`} />
              <a
                href={`/checklist/${i.id}/pdf`}
                className="inline-flex cursor-pointer items-center gap-1 rounded bg-primary px-3 py-1.5 text-sm text-primary-foreground hover:opacity-90"
              >
                <Download className="h-4 w-4" /> Descargar PDF
              </a>
              {esEmpleado && (
                <a
                  href={`/checklist/${i.id}/pdf?ver=1&regenerar=1`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex cursor-pointer items-center gap-1 rounded border bg-card px-3 py-1.5 text-sm hover:bg-accent"
                >
                  Regenerar PDF
                </a>
              )}
              {esEmpleado && (
                <EnviarInspeccion
                  datos={{ inspeccionId: i.id, numero: i.numero, lugar: textoSede, fecha: fechaDe(i.fecha_hora) }}
                  correoConfigurado={!!process.env.RESEND_API_KEY && !!process.env.RESEND_FROM}
                />
              )}
            </div>
          ) : undefined
        }
      />
      <InspeccionForm
        inspeccionId={i.id}
        numero={i.numero}
        fechaHora={i.fecha_hora}
        inicial={inicial}
        soloLectura={soloLectura}
        sedes={catalogo?.sedes ?? [{ valor: i.sede_id, texto: textoSede }]}
        lideres={catalogo?.lideres ?? [{ valor: i.team_leader_id, texto: i.team_leader_nombre }]}
        fotoUrls={Object.fromEntries(urls)}
        firmaUrls={{
          realizo: i.firma_realizo_url ? (urls.get(i.firma_realizo_url) ?? null) : null,
          recibio: i.firma_recibio_url ? (urls.get(i.firma_recibio_url) ?? null) : null,
        }}
      />
      {(envios ?? []).length > 0 && (
        <Card titulo="Historial de envíos">
          <ul className="divide-y text-sm">
            {(envios as any[]).map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <span className="font-medium">{e.canal === "email" ? "Email" : "WhatsApp"}</span> · {e.destinatario}
                  <span className="block text-xs text-muted-foreground">
                    {fechaHoraDe(e.enviado_at)} · {e.perfiles?.nombre ?? "—"}
                  </span>
                </span>
                <span
                  className={`rounded px-2 py-0.5 text-xs font-medium ${e.estado === "enviado" ? "bg-success text-success-foreground" : "bg-danger text-destructive-foreground"}`}
                >
                  {e.estado === "enviado" ? (e.canal === "whatsapp" ? "Abierto" : "Enviado") : "Error"}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

export default function ChecklistDetallePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Contenido params={params} />
    </Suspense>
  );
}
