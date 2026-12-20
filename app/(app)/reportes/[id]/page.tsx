/* eslint-disable @next/next/no-img-element */
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Download, FileText } from "lucide-react";
import { requireSesion } from "@/lib/auth";
import { fechaCorta } from "@/lib/fumi";
import { textoPlan } from "@/lib/plan-accion";
import { cargarReporte } from "@/lib/reportes";
import { BotonVistaPrevia } from "@/components/layout/vista-previa";
import { Logo } from "@/components/layout/logo";
import { marcarResumenEnviado } from "../acciones";
import { BotonImprimir } from "./boton-imprimir";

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

  const datos = await cargarReporte(supabase, servicioId);
  if (!datos) notFound();
  const { s, personal, visitas, nombres, urls } = datos;
  const personas = (funcion: string) =>
    personal
      .filter((p: any) => p.funcion === funcion)
      .map((p: any) => nombres.get(p.perfil_id) ?? "—")
      .join(", ") || "—";

  const cliente: any = (s as any).clientes;
  const sede: any = s.sedes;
  const fotosPorVisita = visitas
    .map((v, n) => ({
      v,
      n,
      fotos: (v.hallazgos ?? []).flatMap((h: any) => (h.hallazgo_fotos ?? []).filter((f: any) => urls.get(f.storage_path))),
    }))
    .filter((x) => x.fotos.length > 0);
  const aplicaciones = visitas.flatMap((v) =>
    (v.aplicaciones ?? []).map((a: any) => ({ v, a })),
  );

  let enlaceCorreo: string | null = null;
  if (gestor && cliente?.email) {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host");
    const proto = h.get("x-forwarded-proto") ?? "https";
    const asunto = `Reporte de visita de control de plagas - ${sede?.nombre ?? ""}`;
    const cuerpo = `Estimado cliente,\n\nYa está disponible el reporte del servicio de control de plagas en ${sede?.nombre ?? "su sede"}.\nPuede consultarlo ingresando a: ${proto}://${host}/reportes/${s.id}\n\nSaludos,\nCleanerfumi`;
    enlaceCorreo = `mailto:${cliente.email}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`;
  }

  return (
    <article className="flex flex-col gap-5 rounded bg-card p-5 shadow-card print:p-0 print:shadow-none">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap gap-2">
          <a
            href={`/reportes/${s.id}/pdf`}
            className="inline-flex items-center gap-1 rounded bg-primary px-4 py-2 text-sm text-primary-foreground hover:opacity-90"
          >
            <Download className="h-4 w-4" /> Descargar PDF
          </a>
          <BotonVistaPrevia href={`/reportes/${s.id}/pdf`} />
          <a
            href={`/servicios/${s.id}/certificado`}
            className="inline-flex cursor-pointer items-center gap-1 rounded border bg-card px-4 py-2 text-sm hover:bg-accent"
          >
            <FileText className="h-4 w-4" /> Certificado PDF
          </a>
          <BotonVistaPrevia href={`/servicios/${s.id}/certificado`} texto="Vista previa del certificado" />
          <BotonImprimir />
        </div>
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
          <h1 className="text-xl font-bold uppercase">Reporte de visita control de plagas</h1>
          <p className="text-sm text-muted-foreground">Servicio #{s.id}</p>
        </div>
      </header>

      <section>
        <h2 className="mb-2 font-semibold">Información general</h2>
        <dl className="flex flex-col gap-1 text-sm">
          <Dato etiqueta="Cliente">{cliente?.nombre ?? "—"}</Dato>
          <Dato etiqueta="Sucursal">{sede?.nombre ?? "—"}</Dato>
          <Dato etiqueta="Personal receptor del servicio">{s.receptor_nombre ?? "—"}</Dato>
          <Dato etiqueta="Supervisores técnicos operativos">{personas("supervisor")}</Dato>
          <Dato etiqueta="Técnico aplicador">{personas("aplicador")}</Dato>
          <Dato etiqueta="Fecha del servicio">
            {visitas.length ? visitas.map((v) => fechaCorta(v.fecha)).join(" · ") : "—"}
          </Dato>
          <Dato etiqueta="Frecuencia">{s.frecuencia ?? "—"}</Dato>
          <Dato etiqueta="Ubicación">{sede?.direccion ?? cliente?.direccion ?? "—"}</Dato>
        </dl>
      </section>

      {visitas.map((v, n) => (
        <section key={v.id}>
          <h2 className="mb-2 font-semibold">
            Informe visita {n + 1} <span className="font-normal text-muted-foreground">· {fechaCorta(v.fecha)}</span>
          </h2>
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-muted text-left">
                  {[
                    "No.",
                    "Área observada",
                    "Hallazgos detectados durante visita técnica",
                    "Recomendaciones técnicas inmediatas",
                    "Status plan de acción - Fecha",
                    "Responsable",
                    "Observaciones",
                  ].map((t) => (
                    <th key={t} className="border p-2 align-top">{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(v.hallazgos ?? []).map((h: any, i: number) => (
                  <tr key={h.id} className="break-inside-avoid align-top">
                    <td className="border p-2">{i + 1}</td>
                    <td className="border p-2">{h.areas?.nombre}</td>
                    <td className="border p-2">{h.hallazgo}</td>
                    <td className="border p-2">{h.recomendacion ?? "—"}</td>
                    <td className="border p-2">{textoPlan(h)}</td>
                    <td className="border p-2">{h.plan_responsable ?? "—"}</td>
                    <td className="border p-2">{h.plan_observaciones ?? "—"}</td>
                  </tr>
                ))}
                {!v.hallazgos?.length && (
                  <tr>
                    <td colSpan={7} className="border p-3 text-center text-muted-foreground">
                      No se registraron hallazgos en esta visita.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      ))}

      {fotosPorVisita.length > 0 && (
        <section>
          <h2 className="mb-2 font-semibold">Fotos día de la fumigación</h2>
          <div className="flex flex-col gap-3">
            {fotosPorVisita.map(({ v, n, fotos }) => (
              <div key={v.id} className="break-inside-avoid">
                <p className="mb-1 text-xs text-muted-foreground">
                  Visita {n + 1} · {fechaCorta(v.fecha)}
                </p>
                <div className="flex flex-wrap gap-2">
                  {fotos.map((f: any) => (
                    <img
                      key={f.id}
                      src={urls.get(f.storage_path)}
                      alt="Foto del día de la fumigación"
                      className="h-32 w-32 rounded border object-cover"
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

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
