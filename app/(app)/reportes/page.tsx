import Link from "next/link";
import { Suspense } from "react";
import { AlertTriangle, CalendarCheck, Download, Receipt, SprayCan } from "lucide-react";
import { requireSesion } from "@/lib/auth";
import { fechaCorta, moneda } from "@/lib/fumi";
import { cargarServicios, filtrosAQuery, leerFiltros } from "@/lib/reportes";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";
import { SmallBox } from "@/components/layout/small-box";

const campo = "border rounded px-3 py-2 bg-card w-full";

function top(conteo: Map<string, number>, n = 5) {
  return [...conteo].sort((a, b) => b[1] - a[1]).slice(0, n);
}

function Ranking({ titulo, filas }: { titulo: string; filas: [string, number][] }) {
  return (
    <Card titulo={titulo}>
      {filas.length ? (
        <ol className="flex flex-col gap-1 text-sm">
          {filas.map(([nombre, n]) => (
            <li key={nombre} className="flex justify-between gap-2 border-b py-1 last:border-0">
              <span>{nombre}</span>
              <span className="font-medium">{n}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted-foreground">Sin datos en el período.</p>
      )}
    </Card>
  );
}

async function Contenido({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filtros = leerFiltros(await searchParams);
  const { supabase, perfil, esEmpleado } = await requireSesion();
  const esAdmin = perfil.rol === "admin";

  const [servicios, { data: clientes }] = await Promise.all([
    cargarServicios(supabase, filtros),
    esEmpleado ? supabase.from("clientes").select("id, nombre").order("nombre") : Promise.resolve({ data: [] }),
  ]);

  const enRango = (fecha: string) =>
    (!filtros.desde || fecha >= filtros.desde) && (!filtros.hasta || fecha <= filtros.hasta);

  let visitas = 0;
  let hallazgos = 0;
  const areas = new Map<string, number>();
  const productos = new Map<string, number>();
  for (const s of servicios) {
    for (const v of s.servicio_visitas ?? []) {
      if (!enRango(v.fecha)) continue;
      visitas++;
      for (const h of v.hallazgos ?? []) {
        hallazgos++;
        const a = h.areas?.nombre ?? "Sin área";
        areas.set(a, (areas.get(a) ?? 0) + 1);
      }
      for (const ap of v.aplicaciones ?? []) {
        productos.set(ap.producto, (productos.get(ap.producto) ?? 0) + 1);
      }
    }
  }

  const facturas = new Map<string, number>();
  for (const s of servicios) {
    const f = s.facturas;
    if (f && (f.estado === "emitida" || f.estado === "pagada")) facturas.set(`${f.numero}-${s.id}`, Number(f.total));
  }
  const facturado = [...facturas.values()].reduce((a, b) => a + b, 0);

  const query = filtrosAQuery(filtros);
  const hayFiltros = !!query;

  return (
    <>
      <ContentHeader
        titulo={esEmpleado ? "Reportes" : "Mis reportes"}
        subtitulo="Reportes de visita de control de plagas de los servicios terminados."
        migas={[{ texto: "Reportes" }]}
        acciones={
          <a
            href={`/reportes/exportar${query ? `?${query}` : ""}`}
            className="inline-flex items-center gap-1 rounded border bg-card px-4 py-2 text-sm hover:bg-accent"
          >
            <Download className="h-4 w-4" /> Exportar hallazgos (CSV)
          </a>
        }
      />

      <Card>
        <form method="get" className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_auto] lg:items-end">
          {esEmpleado && (
            <label className="flex flex-col gap-1">
              Cliente
              <select name="cliente" defaultValue={filtros.cliente ?? ""} className={campo}>
                <option value="">Todos</option>
                {clientes?.map((c: any) => (
                  <option key={c.id} value={c.id}>{c.nombre}</option>
                ))}
              </select>
            </label>
          )}
          <label className="flex flex-col gap-1">
            Desde
            <input type="date" name="desde" defaultValue={filtros.desde ?? ""} className={campo} />
          </label>
          <label className="flex flex-col gap-1">
            Hasta
            <input type="date" name="hasta" defaultValue={filtros.hasta ?? ""} className={campo} />
          </label>
          <div className="flex gap-2">
            <button className="rounded bg-primary px-4 py-2 text-primary-foreground hover:opacity-90">Filtrar</button>
            {hayFiltros && (
              <Link href="/reportes" className="rounded border bg-card px-4 py-2 hover:bg-accent">
                Limpiar
              </Link>
            )}
          </div>
        </form>
      </Card>

      <div className={`grid grid-cols-2 gap-4 ${esAdmin ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
        <SmallBox valor={servicios.length} titulo="Servicios terminados" icono={SprayCan} color="success" />
        <SmallBox valor={visitas} titulo="Visitas realizadas" icono={CalendarCheck} color="info" />
        <SmallBox valor={hallazgos} titulo="Hallazgos registrados" icono={AlertTriangle} color="warning" />
        {esAdmin && <SmallBox valor={moneda(facturado)} titulo="Facturado (con ITBIS)" icono={Receipt} color="primary" />}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Ranking titulo="Áreas con más hallazgos" filas={top(areas)} />
        <Ranking titulo="Productos más aplicados" filas={top(productos)} />
      </div>

      <Card titulo={`Reportes (${servicios.length})`}>
        <div className="divide-y">
          {servicios.map((s: any) => {
            const fechas = (s.servicio_visitas ?? []).map((v: any) => v.fecha).sort();
            return (
              <Link
                key={s.id}
                href={`/reportes/${s.id}`}
                className="flex items-start justify-between gap-3 py-3 text-sm hover:bg-accent"
              >
                <span className="flex flex-col gap-1">
                  <span className="font-medium">
                    {s.facturas?.solicitudes?.clientes?.nombre} — {s.sedes?.nombre}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Servicio #{s.id} ·{" "}
                    {fechas.length
                      ? `${fechaCorta(fechas[0])}${fechas.length > 1 ? ` al ${fechaCorta(fechas[fechas.length - 1])}` : ""}`
                      : "Sin visitas"}
                  </span>
                </span>
                {esEmpleado && (
                  <span
                    className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium ${
                      s.resumen_enviado_at ? "bg-success text-success-foreground" : "bg-warning text-warning-foreground"
                    }`}
                  >
                    {s.resumen_enviado_at ? `Enviado ${fechaCorta(s.resumen_enviado_at)}` : "Sin enviar"}
                  </span>
                )}
              </Link>
            );
          })}
          {!servicios.length && (
            <p className="py-2 text-sm text-muted-foreground">
              {hayFiltros ? "No hay reportes con esos filtros." : "Todavía no hay reportes disponibles."}
            </p>
          )}
        </div>
      </Card>
    </>
  );
}

export default function ReportesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}
