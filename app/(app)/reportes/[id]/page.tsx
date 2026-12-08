/* eslint-disable @next/next/no-img-element */
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireSesion } from "@/lib/auth";
import { fechaCorta } from "@/lib/fumi";
import { Logo } from "@/components/layout/logo";
import { marcarResumenEnviado } from "../acciones";
import { BotonImprimir } from "./boton-imprimir";

const TURNOS: Record<string, string> = { dia: "Día", noche: "Noche" };

function Dato({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:gap-2">
      <dt className="font-semibold sm:w-56 sm:shrink-0">{etiqueta}:</dt>
      <dd>{children}</dd>
    </div>
  );
}

async function Reporte({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const servicioId = Number(id);
  if (!Number.isInteger(servicioId)) notFound();
  const { supabase, perfil, esEmpleado } = await requireSesion();
  const gestor = perfil.rol === "admin" || perfil.rol === "supervisor";

  const { data: s } = await supabase
    .from("servicios")
    .select(
      "id, estado, frecuencia, receptor_nombre, receptor_firma_url, resumen_enviado_at, sedes(nombre, direccion), facturas(solicitudes(id, clientes(nombre, email)))",
    )
    .eq("id", servicioId)
    .single();
  if (!s || s.estado !== "terminado") notFound();

  const [{ data: personal }, { data: visitas }, { data: nombresData }] = await Promise.all([
    supabase.from("servicio_personal").select("perfil_id, funcion").eq("servicio_id", s.id),
    supabase
      .from("servicio_visitas")
      .select(
        "id, fecha, turno, aplicaciones(id, producto, ingrediente_activo, dosis, plaga_objetivo, metodo, areas(nombre)), hallazgos(id, hallazgo, recomendacion, receptor_nombre, supervisor_id, areas(nombre), hallazgo_fotos(id, storage_path))",
      )
      .eq("servicio_id", s.id)
      .order("fecha")
      .order("id"),
    supabase.rpc("nombres_servicio", { p_servicio: s.id }),
  ]);

  const nombres = new Map<string, string>((nombresData ?? []).map((n: any) => [n.perfil_id, n.nombre]));
  const personas = (funcion: string) =>
    (personal ?? [])
      .filter((p: any) => p.funcion === funcion)
      .map((p: any) => nombres.get(p.perfil_id) ?? "—")
      .join(", ") || "—";

  const rutas: string[] = [];
  for (const v of (visitas ?? []) as any[])
    for (const h of v.hallazgos ?? []) for (const f of h.hallazgo_fotos ?? []) rutas.push(f.storage_path);
  if (s.receptor_firma_url) rutas.push(s.receptor_firma_url);

  const urls = new Map<string, string>();
  if (rutas.length) {
    const { data: firmadas } = await supabase.storage.from("evidencias").createSignedUrls(rutas, 3600);
    for (const f of firmadas ?? []) if (f.path && f.signedUrl) urls.set(f.path, f.signedUrl);
  }

  const sol: any = (s.facturas as any)?.solicitudes;
  const sede: any = s.sedes;
  const filas = ((visitas ?? []) as any[]).flatMap((v) =>
    (v.hallazgos ?? []).map((h: any) => ({ v, h })),
  );
  const aplicaciones = ((visitas ?? []) as any[]).flatMap((v) =>
    (v.aplicaciones ?? []).map((a: any) => ({ v, a })),
  );

  let enlaceCorreo: string | null = null;
  if (gestor && sol?.clientes?.email) {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host");
    const proto = h.get("x-forwarded-proto") ?? "https";
    const asunto = `Reporte de visita de control de plagas - ${sede?.nombre ?? ""}`;
    const cuerpo = `Estimado cliente,\n\nYa está disponible el reporte del servicio de control de plagas en ${sede?.nombre ?? "su sede"}.\nPuede consultarlo ingresando a: ${proto}://${host}/reportes/${s.id}\n\nSaludos,\nCleanerfumi`;
    enlaceCorreo = `mailto:${sol.clientes.email}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`;
  }

  return (
    <article className="flex flex-col gap-5 rounded bg-card p-5 shadow-card print:p-0 print:shadow-none">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <BotonImprimir />
        {esEmpleado && gestor && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {s.resumen_enviado_at && (
              <span className="text-muted-foreground">Enviado el {fechaCorta(s.resumen_enviado_at)}</span>
            )}
            {enlaceCorreo ? (
              <a href={enlaceCorreo} className="rounded border bg-card px-3 py-2 hover:bg-accent">
                Enviar por correo
              </a>
            ) : (
              <span className="text-xs text-muted-foreground">El cliente no tiene correo registrado</span>
            )}
            <form action={marcarResumenEnviado}>
              <input type="hidden" name="servicio_id" value={s.id} />
              <button className="rounded border bg-card px-3 py-2 hover:bg-accent">Marcar como enviado</button>
            </form>
          </div>
        )}
      </div>

      <header className="flex items-center gap-4 border-b pb-4">
        <Logo className="w-24" />
        <div>
          <h1 className="text-xl font-bold">Reporte de visita control de plagas Cleanerfumi</h1>
          <p className="text-sm text-muted-foreground">Servicio #{s.id}</p>
        </div>
      </header>

      <section>
        <h2 className="mb-2 font-semibold">Información general</h2>
        <dl className="flex flex-col gap-1 text-sm">
          <Dato etiqueta="Cliente">{sol?.clientes?.nombre}</Dato>
          <Dato etiqueta="Departamento">{sede?.nombre ?? "—"}</Dato>
          <Dato etiqueta="Personal receptor del servicio">{s.receptor_nombre ?? "—"}</Dato>
          <Dato etiqueta="Supervisores técnicos">{personas("supervisor")}</Dato>
          <Dato etiqueta="Técnico aplicador">{personas("aplicador")}</Dato>
          <Dato etiqueta="Fecha(s) del servicio">
            {(visitas ?? []).length
              ? (visitas as any[]).map((v) => `${fechaCorta(v.fecha)} (${TURNOS[v.turno]})`).join(" · ")
              : "—"}
          </Dato>
          <Dato etiqueta="Frecuencia">{s.frecuencia ?? "—"}</Dato>
          <Dato etiqueta="Ubicación">
            {[sede?.nombre, sede?.direccion].filter(Boolean).join(" — ") || "—"}
          </Dato>
        </dl>
      </section>

      <section>
        <h2 className="mb-2 font-semibold">Informe de servicios de control de plagas</h2>
        <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-muted text-left">
                {[
                  "No.",
                  "Área observada",
                  "Fecha servicio",
                  "Turno",
                  "Hallazgos detectados durante el servicio técnico",
                  "Evidencia (imágenes)",
                  "Recomendaciones técnicas inmediatas",
                  "Supervisor técnico",
                  "Personal receptor del servicio",
                ].map((t) => (
                  <th key={t} className="border p-2 align-top">{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filas.map(({ v, h }, i) => (
                <tr key={h.id} className="break-inside-avoid align-top">
                  <td className="border p-2">{i + 1}</td>
                  <td className="border p-2">{h.areas?.nombre}</td>
                  <td className="border p-2 whitespace-nowrap">{fechaCorta(v.fecha)}</td>
                  <td className="border p-2">{TURNOS[v.turno]}</td>
                  <td className="border p-2">{h.hallazgo}</td>
                  <td className="border p-2">
                    <div className="flex flex-wrap gap-1">
                      {h.hallazgo_fotos?.map((f: any) => {
                        const url = urls.get(f.storage_path);
                        return url ? (
                          <img key={f.id} src={url} alt="Evidencia" className="h-20 w-20 rounded border object-cover" />
                        ) : null;
                      })}
                    </div>
                  </td>
                  <td className="border p-2">{h.recomendacion ?? "—"}</td>
                  <td className="border p-2">{h.supervisor_id ? (nombres.get(h.supervisor_id) ?? "—") : "—"}</td>
                  <td className="border p-2">{h.receptor_nombre ?? "—"}</td>
                </tr>
              ))}
              {!filas.length && (
                <tr>
                  <td colSpan={9} className="border p-3 text-center text-muted-foreground">
                    No se registraron hallazgos en este servicio.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {aplicaciones.length > 0 && (
        <section>
          <h2 className="mb-2 font-semibold">Productos aplicados</h2>
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-muted text-left">
                  {["Fecha", "Producto", "Ingrediente activo", "Dosis", "Plaga objetivo", "Método", "Área"].map((t) => (
                    <th key={t} className="border p-2">{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {aplicaciones.map(({ v, a }) => (
                  <tr key={a.id} className="break-inside-avoid">
                    <td className="border p-2 whitespace-nowrap">{fechaCorta(v.fecha)}</td>
                    <td className="border p-2">{a.producto}</td>
                    <td className="border p-2">{a.ingrediente_activo ?? "—"}</td>
                    <td className="border p-2">{a.dosis ?? "—"}</td>
                    <td className="border p-2">{a.plaga_objetivo ?? "—"}</td>
                    <td className="border p-2">{a.metodo ?? "—"}</td>
                    <td className="border p-2">{a.areas?.nombre ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="break-inside-avoid text-sm">
        <h2 className="mb-2 font-semibold">Conformidad del receptor del servicio</h2>
        {s.receptor_firma_url && urls.get(s.receptor_firma_url) && (
          <img src={urls.get(s.receptor_firma_url)} alt="Firma del receptor" className="h-20 rounded border bg-white" />
        )}
        <p className="mt-1">{s.receptor_nombre ?? "—"}</p>
      </section>
    </article>
  );
}

export default function ReportePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando reporte...</p>}>
      <Reporte params={params} />
    </Suspense>
  );
}
