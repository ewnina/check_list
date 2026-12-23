import { Suspense } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Download, Wrench } from "lucide-react";
import { requireSesion } from "@/lib/auth";
import { cargarCatalogo } from "@/lib/checklist-datos";
import { fechaDe, fechaHoraDe, itemsConNo, textoLugar, type DatosInspeccion } from "@/lib/checklist";
import { candidatosVinculo } from "@/lib/vinculos";
import { AvisoError } from "@/components/layout/aviso-error";
import { SelectorVinculo } from "@/components/layout/selector-vinculo";
import { BotonVistaPrevia } from "@/components/layout/vista-previa";
import { ContentHeader } from "@/components/layout/content-header";
import { Card } from "@/components/layout/card";
import { EnviarInspeccion } from "@/components/checklist/enviar-inspeccion";
import { InspeccionForm } from "@/components/checklist/inspeccion-form";
import { asociarSolicitudInspeccion } from "../acciones";
import { crearServicioDesdeInspeccion } from "../servicios";

async function Contenido({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params;
  const { error } = await searchParams;
  const inspeccionId = Number(id);
  if (!Number.isInteger(inspeccionId) || inspeccionId <= 0) notFound();

  const { supabase, perfil, esEmpleado } = await requireSesion();
  const gestor = perfil.rol === "admin" || perfil.rol === "supervisor";

  const { data: i } = await supabase
    .from("inspecciones")
    .select(
      "id, numero, estado, fecha_hora, sede_id, cliente_id, solicitud_id, team_leader_id, team_leader_nombre, nombre_realizo, firma_realizo_url, firma_realizo_at, nombre_recibio, firma_recibio_url, firma_recibio_at, sedes!sede_id(nombre, clientes(nombre)), inspeccion_sedes(sede_id, orden, sedes(nombre)), inspeccion_areas(id, tipo_area_id, area_id, areas(id, sede_id, tipo_area_id, nombre), area_nombre, no_aplica, orden, inspeccion_items(id, item_id, item, resultado, observaciones, recomendaciones, orden, inspeccion_item_fotos(id, storage_path)))",
    )
    .eq("id", inspeccionId)
    .maybeSingle();
  if (!i) notFound();

  const finalizada = i.estado === "finalizada";
  const soloLectura = finalizada || !esEmpleado;

  const sede: any = i.sedes;
  const sedesInsp = [...((i.inspeccion_sedes ?? []) as any[])]
    .sort((a, b) => a.orden - b.orden)
    .map((s) => ({ id: s.sede_id as number, nombre: (s.sedes?.nombre ?? "—") as string }));
  if (!sedesInsp.length) sedesInsp.push({ id: i.sede_id as number, nombre: sede?.nombre ?? "—" });
  const textoSede = textoLugar(sede?.clientes?.nombre, sedesInsp.map((s) => s.nombre));
  const catalogo = soloLectura ? null : await cargarCatalogo(supabase);

  const areas = [...((i.inspeccion_areas ?? []) as any[])]
    .sort((a, b) => a.orden - b.orden)
    .map((a) => ({
      tipo_area_id: a.tipo_area_id as number | null,
      area_id: (a.area_id ?? null) as number | null,
      area_nombre: a.area_nombre as string,
      no_aplica: a.no_aplica as boolean,
      items: [...(a.inspeccion_items as any[])]
        .sort((x, y) => x.orden - y.orden)
        .map((it) => ({
          item_id: it.item_id as number | null,
          item: it.item as string,
          resultado: it.resultado as "ok" | "no" | null,
          observaciones: (it.observaciones ?? "") as string,
          recomendaciones: (it.recomendaciones ?? "") as string,
          fotos: [...it.inspeccion_item_fotos].sort((f: any, g: any) => f.id - g.id).map((f: any) => f.storage_path as string),
        })),
    }));

  const [solicitudes, servicioExistente] = esEmpleado
    ? await Promise.all([
        gestor ? candidatosVinculo(supabase, "solicitudes", i.cliente_id) : Promise.resolve([]),
        supabase.from("servicios").select("id").eq("inspeccion_id", i.id).limit(1).maybeSingle(),
      ])
    : [[], { data: null }];
  const servicioId = servicioExistente.data?.id ?? null;
  const puedeCrearServicio = gestor && finalizada && itemsConNo(areas) > 0;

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
    sede_ids: sedesInsp.map((s) => s.id),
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
                  datos={{ inspeccionId: i.id, numero: i.numero, lugar: textoLugar(sede?.clientes?.nombre, sedesInsp.map((s) => s.nombre), 3), fecha: fechaDe(i.fecha_hora) }}
                  correoConfigurado={!!process.env.RESEND_API_KEY && !!process.env.RESEND_FROM}
                />
              )}
            </div>
          ) : undefined
        }
      />
      <AvisoError mensaje={error} />
      {esEmpleado && (
        <Card titulo="Relacionado">
          <div className="flex flex-col gap-3 text-sm">
            <div className="flex flex-wrap items-center gap-4">
              {i.solicitud_id ? (
                <Link href={`/solicitudes/${i.solicitud_id}`} className="text-primary hover:underline">
                  Solicitud #{i.solicitud_id}
                </Link>
              ) : (
                <span className="text-muted-foreground">Sin solicitud asociada.</span>
              )}
              {servicioId && (
                <Link href={`/servicios/${servicioId}`} className="inline-flex items-center gap-1 text-primary hover:underline">
                  <Wrench className="h-4 w-4" /> Ver servicio #{servicioId}
                </Link>
              )}
              {puedeCrearServicio && !servicioId && (
                <form action={crearServicioDesdeInspeccion}>
                  <input type="hidden" name="inspeccion_id" value={i.id} />
                  <button className="inline-flex cursor-pointer items-center gap-1 rounded bg-primary px-3 py-1.5 text-sm text-primary-foreground hover:opacity-90">
                    <Wrench className="h-4 w-4" /> Crear servicio
                  </button>
                </form>
              )}
            </div>
            {gestor && (
              <form action={asociarSolicitudInspeccion} className="grid gap-2 sm:grid-cols-[1fr_auto]">
                <input type="hidden" name="inspeccion_id" value={i.id} />
                <SelectorVinculo
                  nombre="solicitud_id"
                  opciones={solicitudes}
                  valor={i.solicitud_id ?? null}
                  className="h-11 w-full rounded border bg-card px-3"
                />
                <button className="cursor-pointer rounded border bg-card px-3 py-2 text-sm hover:bg-accent">Guardar vínculo</button>
              </form>
            )}
          </div>
        </Card>
      )}
      <InspeccionForm
        inspeccionId={i.id}
        numero={i.numero}
        fechaHora={i.fecha_hora}
        inicial={inicial}
        soloLectura={soloLectura}
        sedes={
          catalogo?.sedes ??
          sedesInsp.map((s) => ({
            valor: s.id,
            texto: s.nombre,
            sede: s.nombre,
            clienteId: (i.cliente_id ?? null) as number | null,
            clienteNombre: sede?.clientes?.nombre ?? "—",
          }))
        }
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

export default function ChecklistDetallePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Contenido params={params} searchParams={searchParams} />
    </Suspense>
  );
}
