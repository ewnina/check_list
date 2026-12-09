import { Suspense } from "react";
import { AlertTriangle, CalendarCheck, Download, Eye, FileDown, FileSearch, Receipt, SprayCan } from "lucide-react";
import { requireSesion } from "@/lib/auth";
import { fechaCorta, moneda } from "@/lib/fumi";
import {
  hayFiltros as hayFiltrosDe,
  hrefLista,
  leerBase,
  mensajeVacio,
  uno,
  type Params,
} from "@/lib/listas";
import { cargarServicios, filtrosAQuery, leerFiltros } from "@/lib/reportes";
import { AccionIcono, Acciones } from "@/components/layout/accion-icono";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";
import { FiltrosLista } from "@/components/layout/filtros-lista";
import { Paginacion } from "@/components/layout/paginacion";
import { SmallBox } from "@/components/layout/small-box";
import { TablaDatos, type Columna } from "@/components/layout/tabla";

const RUTA = "/reportes";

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

async function Contenido({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const filtros = leerFiltros(sp);
  const b = leerBase(sp, true);
  const { supabase, perfil, esEmpleado } = await requireSesion();
  const esAdmin = perfil.rol === "admin";
  const envio = esEmpleado && ["si", "no"].includes(uno(sp.envio)) ? uno(sp.envio) : "";
  const cliente = esEmpleado ? filtros.cliente : null;

  const [todos, { data: clientes }] = await Promise.all([
    cargarServicios(supabase, { ...filtros, cliente }),
    esEmpleado ? supabase.from("clientes").select("id, nombre").order("nombre") : Promise.resolve({ data: [] }),
  ]);

  // Búsqueda y estado de envío se aplican en memoria sobre los servicios ya filtrados por cliente y fechas.
  const q = b.q.toLowerCase();
  const servicios = todos.filter((s: any) => {
    if (envio === "si" && !s.resumen_enviado_at) return false;
    if (envio === "no" && s.resumen_enviado_at) return false;
    if (!q) return true;
    const texto = `${s.id} ${s.facturas?.solicitudes?.clientes?.nombre ?? ""} ${s.sedes?.nombre ?? ""}`.toLowerCase();
    return texto.includes(q);
  });

  const enRango = (fecha: string) =>
    (!filtros.desde || fecha >= filtros.desde) && (!filtros.hasta || fecha <= filtros.hasta);

  let visitas = 0;
  let hallazgos = 0;
  const areas = new Map<string, number>();
  const productos = new Map<string, number>();
  const facturas = new Map<string, number>();
  for (const s of servicios) {
    for (const v of s.servicio_visitas ?? []) {
      if (!enRango(v.fecha)) continue;
      visitas++;
      for (const h of v.hallazgos ?? []) {
        hallazgos++;
        const a = h.areas?.nombre ?? "Sin área";
        areas.set(a, (areas.get(a) ?? 0) + 1);
      }
      for (const ap of v.aplicaciones ?? []) productos.set(ap.producto, (productos.get(ap.producto) ?? 0) + 1);
    }
    const f = s.facturas;
    if (f && (f.estado === "emitida" || f.estado === "pagada")) facturas.set(`${f.numero}-${s.id}`, Number(f.total));
  }
  const facturado = [...facturas.values()].reduce((a, c) => a + c, 0);

  const total = servicios.length;
  const totalPaginas = Math.max(1, Math.ceil(total / b.por));
  const pagina = Math.min(b.pagina, totalPaginas);
  const pagina_servicios = servicios.slice((pagina - 1) * b.por, pagina * b.por);

  const extras = { cliente, envio };
  const href = (n: number) => hrefLista(RUTA, b, extras, n);
  const conFiltros = hayFiltrosDe(b, [cliente, envio]);
  const query = filtrosAQuery({ ...filtros, cliente });

  const columnas: Columna<any>[] = [
    {
      titulo: esEmpleado ? "Cliente / Sede" : "Sede",
      celda: (s) => (
        <>
          {esEmpleado && <span className="block font-medium">{s.facturas?.solicitudes?.clientes?.nombre}</span>}
          <span className={esEmpleado ? "text-xs text-muted-foreground" : "font-medium"}>{s.sedes?.nombre}</span>
        </>
      ),
    },
    { titulo: "Servicio", desde: "sm", clase: "whitespace-nowrap", celda: (s) => `#${s.id}` },
    {
      titulo: "Período",
      clase: "whitespace-nowrap",
      celda: (s) => {
        const fechas = (s.servicio_visitas ?? []).map((v: any) => v.fecha).sort();
        if (!fechas.length) return "Sin visitas";
        return fechas.length > 1 ? `${fechaCorta(fechas[0])} al ${fechaCorta(fechas[fechas.length - 1])}` : fechaCorta(fechas[0]);
      },
    },
    { titulo: "Visitas", desde: "md", celda: (s) => (s.servicio_visitas ?? []).length },
    ...(esEmpleado
      ? [
          {
            titulo: "Envío",
            celda: (s: any) => (
              <span
                className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium ${
                  s.resumen_enviado_at ? "bg-success text-success-foreground" : "bg-warning text-warning-foreground"
                }`}
              >
                {s.resumen_enviado_at ? `Enviado ${fechaCorta(s.resumen_enviado_at)}` : "Sin enviar"}
              </span>
            ),
          },
        ]
      : []),
    {
      titulo: "Acciones",
      soloLector: true,
      derecha: true,
      celda: (s) => (
        <Acciones>
          <AccionIcono href={`${RUTA}/${s.id}`} titulo={`Ver reporte del servicio #${s.id}`} icono={Eye} />
          <AccionIcono href={`${RUTA}/${s.id}/pdf?ver=1`} titulo={`Vista previa del reporte del servicio #${s.id}`} icono={FileSearch} nuevaPestana />
          <AccionIcono href={`${RUTA}/${s.id}/pdf`} titulo={`Descargar PDF del servicio #${s.id}`} icono={FileDown} externa />
        </Acciones>
      ),
    },
  ];

  return (
    <>
      <ContentHeader
        titulo={esEmpleado ? "Reportes" : "Mis reportes"}
        subtitulo="Reportes de visita de control de plagas de los servicios terminados."
        migas={[{ texto: "Reportes" }]}
        acciones={
          <a
            href={`${RUTA}/exportar?${query}`}
            className="inline-flex cursor-pointer items-center gap-1 rounded border bg-card px-4 py-2 text-sm hover:bg-accent"
          >
            <Download className="h-4 w-4" /> Exportar hallazgos (CSV)
          </a>
        }
      />

      <FiltrosLista
        q={{ valor: b.q, placeholder: "Cliente, sede o N.º de servicio" }}
        selects={[
          ...(esEmpleado
            ? [
                {
                  nombre: "cliente",
                  etiqueta: "Cliente",
                  valor: cliente ?? "",
                  opciones: (clientes ?? []).map((c: any) => ({ valor: c.id, texto: c.nombre })),
                },
                {
                  nombre: "envio",
                  etiqueta: "Envío",
                  valor: envio,
                  opciones: [
                    { valor: "si", texto: "Enviados" },
                    { valor: "no", texto: "Sin enviar" },
                  ],
                },
              ]
            : []),
        ]}
        fechas={{ desde: b.desde, hasta: b.hasta }}
        por={b.por}
        hayFiltros={conFiltros}
        limpiarHref={RUTA}
      />

      <div className={`grid grid-cols-2 gap-4 ${esAdmin ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
        <SmallBox valor={total} titulo="Servicios terminados" icono={SprayCan} color="success" />
        <SmallBox valor={visitas} titulo="Visitas realizadas" icono={CalendarCheck} color="info" />
        <SmallBox valor={hallazgos} titulo="Hallazgos registrados" icono={AlertTriangle} color="warning" />
        {esAdmin && <SmallBox valor={moneda(facturado)} titulo="Facturado (con ITBIS)" icono={Receipt} color="primary" />}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Ranking titulo="Áreas con más hallazgos" filas={top(areas)} />
        <Ranking titulo="Productos más aplicados" filas={top(productos)} />
      </div>

      <div className="flex flex-col gap-3">
        <TablaDatos
          columnas={columnas}
          filas={pagina_servicios}
          clave={(s: any) => s.id}
          vacio={mensajeVacio("reportes", b, conFiltros)}
        />
        <Paginacion pagina={pagina} totalPaginas={totalPaginas} total={total} tamano={b.por} hrefDe={href} />
      </div>
    </>
  );
}

export default function ReportesPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}
