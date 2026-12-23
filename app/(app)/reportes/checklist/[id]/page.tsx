import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { FileDown } from "lucide-react";
import { EMPLEADOS, requireRol } from "@/lib/auth";
import { fechaCorta } from "@/lib/fumi";
import { cargarReporteChecklist, MAX_INSPECCIONES_REPORTE, urlsFotosReporte } from "@/lib/reporte-checklist";
import { BotonEliminarReporte } from "@/components/checklist/boton-eliminar-reporte";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";
import { BotonVistaPrevia } from "@/components/layout/vista-previa";

const MAX_FILAS_PANTALLA = 500;

const lista = (valores: string[]) => (valores.length ? valores.join(", ") : "—");

async function Contenido({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const reporteId = Number(id);
  if (!Number.isInteger(reporteId) || reporteId <= 0) notFound();

  const { supabase, perfil } = await requireRol(...EMPLEADOS);
  const r = await cargarReporteChecklist(supabase, reporteId);
  if (!r) notFound();

  const filas = r.filas.slice(0, MAX_FILAS_PANTALLA);
  const urls = await urlsFotosReporte(supabase, filas, 5, 400);
  const pdf = `/reportes/checklist/${r.id}/pdf`;

  return (
    <>
      <ContentHeader
        titulo={`Resumen de check list #${r.id}`}
        subtitulo={`${r.cliente} · ${fechaCorta(r.desde)} al ${fechaCorta(r.hasta)}`}
        migas={[{ texto: "Reportes", href: "/reportes" }, { texto: "Resumen de check list", href: "/reportes/checklist" }, { texto: `#${r.id}` }]}
        acciones={
          <div className="flex flex-wrap gap-2">
            <BotonVistaPrevia href={pdf} />
            <a
              href={pdf}
              className="inline-flex cursor-pointer items-center gap-1 rounded bg-primary px-4 py-2 text-sm text-primary-foreground hover:opacity-90"
            >
              <FileDown className="h-4 w-4" /> Descargar PDF
            </a>
            {(perfil.rol === "admin" || perfil.rol === "supervisor") && <BotonEliminarReporte id={r.id} cliente={r.cliente} conTexto />}
          </div>
        }
      />

      <Card titulo="Información general">
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[14rem_1fr]">
          <dt className="font-medium">Cliente</dt>
          <dd>{r.cliente}</dd>
          <dt className="font-medium">Departamento</dt>
          <dd>{r.departamento || "—"}</dd>
          <dt className="font-medium">Personal receptor del servicio</dt>
          <dd>{lista(r.receptores)}</dd>
          <dt className="font-medium">Supervisores técnicos</dt>
          <dd>{lista(r.supervisores)}</dd>
          <dt className="font-medium">Técnicos aplicadores</dt>
          <dd>{lista(r.aplicadores)}</dd>
          <dt className="font-medium">Rango de fechas</dt>
          <dd>
            {fechaCorta(r.desde)} al {fechaCorta(r.hasta)}
          </dd>
          <dt className="font-medium">Ubicación ({r.cantidadSedes})</dt>
          <dd className="max-h-32 overflow-y-auto">{r.ubicacion}</dd>
        </dl>
      </Card>

      <div className="flex flex-col gap-2">
        <h2 className="text-base font-semibold">Informe de check list</h2>
        <p className="text-xs text-muted-foreground">
          {r.inspecciones} {r.inspecciones === 1 ? "check list finalizado" : "check list finalizados"} · {r.filas.length}{" "}
          {r.filas.length === 1 ? "ítem con observaciones o recomendaciones" : "ítems con observaciones o recomendaciones"}.
        </p>
        {r.truncado && (
          <p role="alert" className="rounded border border-warning bg-warning/10 p-3 text-sm">
            Hay más de {MAX_INSPECCIONES_REPORTE} check list en el rango: el reporte muestra solo los primeros {MAX_INSPECCIONES_REPORTE}. Reduce las fechas o las
            sedes para verlos todos.
          </p>
        )}
        {r.filas.length > MAX_FILAS_PANTALLA && (
          <p className="text-xs text-muted-foreground">En pantalla se muestran las primeras {MAX_FILAS_PANTALLA} filas.</p>
        )}

        <div className="overflow-x-auto rounded bg-card shadow-card">
          <table className="w-full text-left text-sm" style={{ minWidth: "64rem" }}>
            <thead className="bg-brand text-brand-foreground">
              <tr>
                {["#", "Sede / Área observada", "Fecha check list", "Observaciones", "Recomendaciones", "Supervisor técnico", "Personal receptor del servicio", "Evidencia"].map((t) => (
                  <th key={t} className="px-3 py-2.5 font-semibold">
                    {t}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filas.map((f, i) => (
                <tr key={`${f.inspeccionId}-${i}`} className="border-t align-top even:bg-muted/40">
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">
                    <Link href={`/checklist/${f.inspeccionId}`} className="text-primary hover:underline">
                      {f.numero}
                    </Link>
                  </td>
                  <td className="px-3 py-2">
                    <span className="block font-medium">{f.sede}</span>
                    <span className="text-xs text-muted-foreground">{f.area}</span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">{f.fecha}</td>
                  <td className="whitespace-pre-line px-3 py-2">{f.observaciones || "—"}</td>
                  <td className="whitespace-pre-line px-3 py-2">{f.recomendaciones || "—"}</td>
                  <td className="px-3 py-2">{f.supervisor}</td>
                  <td className="px-3 py-2">{f.receptor}</td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      {f.fotos.slice(0, 5).map((ruta, n) => {
                        const url = urls.get(ruta);
                        return url ? (
                          <a key={ruta} href={url} target="_blank" rel="noreferrer">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={url} alt={`Foto ${n + 1} de ${f.numero}`} className="h-16 w-16 rounded border object-cover" />
                          </a>
                        ) : null;
                      })}
                      {!f.fotos.length && "—"}
                    </div>
                  </td>
                </tr>
              ))}
              {!filas.length && (
                <tr>
                  <td colSpan={8} className="px-3 py-6 text-center text-muted-foreground">
                    No hay check list finalizados con observaciones o recomendaciones para ese cliente, sedes y rango de fechas.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

export default function ReporteChecklistPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Contenido params={params} />
    </Suspense>
  );
}
