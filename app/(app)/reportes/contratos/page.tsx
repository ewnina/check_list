import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ClipboardCheck, Download, Eye, FileDown, Handshake, SprayCan } from "lucide-react";
import { EMPLEADOS, requireRol } from "@/lib/auth";
import {
  SECCIONES_CUMPLIMIENTO,
  cargarResumen,
  consultaEvaluaciones,
  consultaVisitas,
  normalizarEvaluacion,
  normalizarVisita,
  type FilaEvaluacion,
  type FilaResumen,
  type FilaVisitaDetalle,
  type SeccionCumplimiento,
} from "@/lib/cumplimiento";
import { moneda } from "@/lib/fumi";
import {
  enteroPositivo,
  hayFiltros as hayFiltrosDe,
  hrefLista,
  leerBase,
  mensajeVacio,
  rangoFilas,
  uno,
  type Params,
} from "@/lib/listas";
import { leerTipoCliente, prepararFiltros } from "@/lib/operaciones";
import { AccionIcono, Acciones } from "@/components/layout/accion-icono";
import { ContentHeader } from "@/components/layout/content-header";
import { FiltrosLista } from "@/components/layout/filtros-lista";
import { Paginacion } from "@/components/layout/paginacion";
import { SmallBox } from "@/components/layout/small-box";
import { TablaDatos, type Columna } from "@/components/layout/tabla";
import { BotonVistaPrevia } from "@/components/layout/vista-previa";

const RUTA = "/reportes/contratos";

const clienteSede = (cliente: string, sede?: string) => (
  <>
    <span className="block font-medium">{cliente}</span>
    {sede !== undefined && <span className="text-xs text-muted-foreground">{sede}</span>}
  </>
);

const etiqueta = (texto: string, color: string) => (
  <span className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium ${color}`}>{texto}</span>
);

async function Contenido({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const b = leerBase(sp, true);
  const { supabase, perfil } = await requireRol(...EMPLEADOS);
  const esAdmin = perfil.rol === "admin";
  const seccion: SeccionCumplimiento = SECCIONES_CUMPLIMIENTO.find((s) => s.id === uno(sp.seccion))?.id ?? "resumen";
  const tipo = leerTipoCliente(uno(sp.tipo));
  const cliente = enteroPositivo(uno(sp.cliente));
  const f = await prepararFiltros(supabase, { cliente, desde: b.desde, hasta: b.hasta }, tipo, null);
  const filas = rangoFilas(b);

  const [resumen, evaluacionesCuenta, visitasCuenta, { data: clientes }] = await Promise.all([
    cargarResumen(supabase, f, esAdmin),
    consultaEvaluaciones(supabase, f, true),
    consultaVisitas(supabase, f, true),
    supabase.from("clientes").select("id, nombre").order("nombre"),
  ]);
  const cuenta = { resumen: resumen.length, evaluaciones: evaluacionesCuenta.count ?? 0, visitas: visitasCuenta.count ?? 0 };

  const detalle =
    seccion === "evaluaciones"
      ? await consultaEvaluaciones(supabase, f).range(filas.desde, filas.hasta)
      : seccion === "visitas"
        ? await consultaVisitas(supabase, f).range(filas.desde, filas.hasta)
        : null;

  const href = (n: number, s: SeccionCumplimiento = seccion) => hrefLista(RUTA, b, { seccion: s, tipo, cliente }, n);
  if (detalle?.error?.code === "PGRST103") redirect(href(1));
  if (detalle?.error) {
    console.error("[reportes/contratos]", detalle.error.message);
    throw new Error("No se pudo cargar el reporte.");
  }

  const total = seccion === "resumen" ? resumen.length : (detalle?.count ?? 0);
  const paginaResumen = resumen.slice(filas.desde, filas.hasta + 1);
  const conFiltros = hayFiltrosDe(b, [tipo, cliente]);
  const query = hrefLista("", b, { tipo, cliente }, 1).replace(/^\??/, "");

  const columnasResumen: Columna<FilaResumen>[] = [
    { titulo: "Cliente", celda: (r) => clienteSede(r.cliente, r.contratos || undefined) },
    {
      titulo: "Tipo",
      celda: (r) => etiqueta(r.tipo, r.tipo === "Contrato" ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"),
    },
    { titulo: "Visitas (prog. / real. / canc.)", desde: "sm", clase: "whitespace-nowrap", celda: (r) => `${r.programadas} / ${r.realizadas} / ${r.canceladas}` },
    {
      titulo: "Cumplimiento",
      clase: "whitespace-nowrap",
      celda: (r) =>
        r.cumplimiento === null
          ? "—"
          : etiqueta(
              `${r.cumplimiento} %`,
              r.cumplimiento >= 90 ? "bg-success text-success-foreground" : r.cumplimiento >= 70 ? "bg-warning text-warning-foreground" : "bg-danger text-danger-foreground",
            ),
    },
    { titulo: "Evaluaciones", desde: "md", celda: (r) => r.evaluaciones },
    { titulo: "Hallazgos", desde: "md", celda: (r) => r.hallazgos },
    { titulo: "Sin documentar", desde: "lg", celda: (r) => r.sinDocumentar },
    { titulo: "Por facturar", desde: "lg", celda: (r) => r.porFacturar },
    ...(esAdmin
      ? [
          {
            titulo: "Pendiente est.",
            desde: "lg",
            derecha: true,
            clase: "whitespace-nowrap",
            celda: (r: FilaResumen) => (r.pendiente === null ? "—" : moneda(r.pendiente)),
          } as Columna<FilaResumen>,
        ]
      : []),
  ];

  const columnasEvaluaciones: Columna<FilaEvaluacion>[] = [
    { titulo: "Fecha", clase: "whitespace-nowrap", celda: (e) => e.fecha },
    { titulo: "Cliente / Sede", celda: (e) => clienteSede(e.cliente, e.sede) },
    { titulo: "Team líder", desde: "md", celda: (e) => e.teamLider },
    {
      titulo: "Estado",
      celda: (e) => etiqueta(e.completada ? "Completada" : "En curso", e.completada ? "bg-success text-success-foreground" : "bg-info text-info-foreground"),
    },
    { titulo: "Ítems «No»", celda: (e) => e.itemsNo },
    { titulo: "Observaciones", desde: "lg", clase: "max-w-md", celda: (e) => <span className="line-clamp-3 text-xs">{e.observaciones || "—"}</span> },
    {
      titulo: "Acciones",
      soloLector: true,
      derecha: true,
      celda: (e) => (
        <Acciones>
          <AccionIcono href={`/evaluaciones/${e.id}`} titulo={`Ver evaluación de la solicitud #${e.solicitudId}`} icono={Eye} />
        </Acciones>
      ),
    },
  ];

  const columnasVisitas: Columna<FilaVisitaDetalle>[] = [
    { titulo: "Fecha", clase: "whitespace-nowrap", celda: (v) => v.fecha },
    { titulo: "Turno", desde: "sm", celda: (v) => v.turno },
    { titulo: "Cliente / Sede", celda: (v) => clienteSede(v.cliente, v.sede) },
    { titulo: "Condición", desde: "md", celda: (v) => v.condicion },
    { titulo: "Estado", celda: (v) => v.estado },
    { titulo: "Personal", desde: "lg", celda: (v) => <span className="line-clamp-2 text-xs">{v.personal}</span> },
    { titulo: "Hallazgos", desde: "md", celda: (v) => v.hallazgos },
    { titulo: "Cobro", desde: "md", celda: (v) => v.cobro },
    {
      titulo: "Acciones",
      soloLector: true,
      derecha: true,
      celda: (v) => (
        <Acciones>
          <AccionIcono href={`/servicios/${v.servicioId}`} titulo={`Ver servicio #${v.servicioId}`} icono={Eye} />
        </Acciones>
      ),
    },
  ];

  const totales = resumen.reduce(
    (t, r) => ({
      programadas: t.programadas + r.programadas,
      realizadas: t.realizadas + r.realizadas,
      canceladas: t.canceladas + r.canceladas,
      evaluaciones: t.evaluaciones + r.evaluaciones,
      hallazgos: t.hallazgos + r.hallazgos,
      sinDocumentar: t.sinDocumentar + r.sinDocumentar,
      porFacturar: t.porFacturar + r.porFacturar,
      pendiente: t.pendiente + (r.pendiente ?? 0),
    }),
    { programadas: 0, realizadas: 0, canceladas: 0, evaluaciones: 0, hallazgos: 0, sinDocumentar: 0, porFacturar: 0, pendiente: 0 },
  );
  const cumplimientoTotal = totales.programadas ? Math.round((totales.realizadas / totales.programadas) * 100) : null;

  return (
    <>
      <ContentHeader
        titulo="Cumplimiento por tipo de cliente"
        subtitulo="Evaluaciones y visitas de servicio de clientes de contrato y eventuales en un rango de fechas."
        migas={[{ texto: "Reportes", href: "/reportes" }, { texto: "Cumplimiento" }]}
        acciones={
          <div className="flex flex-wrap gap-2">
            <a
              href={`${RUTA}/pdf?${query}`}
              className="inline-flex cursor-pointer items-center gap-1 rounded bg-primary px-4 py-2 text-sm text-primary-foreground hover:opacity-90"
            >
              <FileDown className="h-4 w-4" /> Descargar PDF
            </a>
            <BotonVistaPrevia href={`${RUTA}/pdf?${query}`} />
            <a
              href={`${RUTA}/exportar?${query}`}
              className="inline-flex cursor-pointer items-center gap-1 rounded border bg-card px-4 py-2 text-sm hover:bg-accent"
            >
              <Download className="h-4 w-4" /> Exportar todo (CSV)
            </a>
          </div>
        }
      />

      <FiltrosLista
        ocultos={{ seccion }}
        selects={[
          {
            nombre: "tipo",
            etiqueta: "Tipo de cliente",
            valor: tipo,
            opciones: [
              { valor: "contrato", texto: "De contrato" },
              { valor: "eventual", texto: "Eventual" },
            ],
          },
          {
            nombre: "cliente",
            etiqueta: "Cliente",
            valor: cliente ?? "",
            opciones: (clientes ?? []).map((c: any) => ({ valor: c.id, texto: c.nombre })),
          },
        ]}
        fechas={{ desde: b.desde, hasta: b.hasta }}
        por={b.por}
        hayFiltros={conFiltros}
        limpiarHref={RUTA}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <SmallBox valor={cuenta.resumen} titulo="Clientes en el resumen" icono={Handshake} color="primary" href={href(1, "resumen")} activo={seccion === "resumen"} />
        <SmallBox valor={cuenta.evaluaciones} titulo="Evaluaciones" icono={ClipboardCheck} color="info" href={href(1, "evaluaciones")} activo={seccion === "evaluaciones"} />
        <SmallBox valor={cuenta.visitas} titulo="Visitas de servicio" icono={SprayCan} color="success" href={href(1, "visitas")} activo={seccion === "visitas"} />
      </div>

      <div className="flex flex-col gap-3">
        <h2 className="text-base font-semibold">{SECCIONES_CUMPLIMIENTO.find((s) => s.id === seccion)?.titulo}</h2>

        {seccion === "resumen" && (
          <>
            <TablaDatos columnas={columnasResumen} filas={paginaResumen} clave={(r) => r.clienteId} vacio={mensajeVacio("clientes", b, conFiltros)} minAncho="40rem" />
            {!!resumen.length && (
              <p className="text-xs text-muted-foreground">
                Totales: {totales.programadas} programadas · {totales.realizadas} realizadas · {totales.canceladas} canceladas
                {cumplimientoTotal !== null ? ` · ${cumplimientoTotal} % de cumplimiento` : ""} · {totales.evaluaciones} evaluaciones · {totales.hallazgos} hallazgos ·{" "}
                {totales.sinDocumentar} servicios sin documentar · {totales.porFacturar} visitas por facturar
                {esAdmin ? ` · pendiente estimado ${moneda(totales.pendiente)} (sin ITBIS)` : ""}.
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              «Programadas» cuenta las visitas agendadas sin las canceladas; el cumplimiento es realizadas entre programadas. «Sin documentar» es la situación
              actual. El pendiente estimado usa la modalidad del contrato: cuota fija por cada mes con visitas sin facturar, o tarifa por visita.
            </p>
          </>
        )}

        {seccion === "evaluaciones" && (
          <TablaDatos
            columnas={columnasEvaluaciones}
            filas={((detalle?.data ?? []) as any[]).map(normalizarEvaluacion)}
            clave={(e) => e.id}
            vacio={mensajeVacio("evaluaciones", b, conFiltros)}
            minAncho="40rem"
          />
        )}

        {seccion === "visitas" && (
          <TablaDatos
            columnas={columnasVisitas}
            filas={((detalle?.data ?? []) as any[]).map((v, i) => ({ ...normalizarVisita(v), _i: `${v.id}-${i}` }))}
            clave={(v: any) => v._i}
            vacio={mensajeVacio("visitas", b, conFiltros)}
            minAncho="44rem"
          />
        )}

        <Paginacion pagina={b.pagina} totalPaginas={Math.max(1, Math.ceil(total / b.por))} total={total} tamano={b.por} hrefDe={(n) => href(n)} />
      </div>
    </>
  );
}

export default function CumplimientoPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}
