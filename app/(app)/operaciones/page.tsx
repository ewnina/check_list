import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ClipboardCheck, ClipboardList, Download, Eye, FileDown, FileSearch, Receipt, SprayCan } from "lucide-react";
import { EMPLEADOS, requireRol } from "@/lib/auth";
import { EstadoBadge, EstadoFacturaBadge, EstadoServicioBadge, fechaCorta, moneda } from "@/lib/fumi";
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
import { CONDICIONES, SECCIONES_OP, consultaOp, estadoCobroVisita, filtrosDeParams, totalFacturado, type SeccionOp } from "@/lib/operaciones";
import { AccionIcono, Acciones } from "@/components/layout/accion-icono";
import { ContentHeader } from "@/components/layout/content-header";
import { BotonVistaPrevia } from "@/components/layout/vista-previa";
import { FiltrosLista } from "@/components/layout/filtros-lista";
import { Paginacion } from "@/components/layout/paginacion";
import { SmallBox } from "@/components/layout/small-box";
import { TablaDatos, type Columna } from "@/components/layout/tabla";

const RUTA = "/operaciones";
const TURNOS: Record<string, string> = { dia: "Día", noche: "Noche" };

function clienteSede(cliente?: string, sede?: string) {
  return (
    <>
      <span className="block font-medium">{cliente}</span>
      <span className="text-xs text-muted-foreground">{sede}</span>
    </>
  );
}

function columnasDe(seccion: SeccionOp): Columna<any>[] {
  if (seccion === "solicitudes") {
    return [
      { titulo: "Fecha", clase: "whitespace-nowrap", celda: (s) => fechaCorta(s.created_at) },
      { titulo: "Solicitud", clase: "whitespace-nowrap font-medium", celda: (s) => `#${s.id}` },
      { titulo: "Cliente / Sede", celda: (s) => clienteSede(s.clientes?.nombre, s.sedes?.nombre) },
      { titulo: "Descripción", desde: "md", clase: "max-w-xs", celda: (s) => <span className="line-clamp-2">{s.descripcion}</span> },
      { titulo: "Estado", celda: (s) => <EstadoBadge estado={s.estado} /> },
      {
        titulo: "Acciones",
        soloLector: true,
        derecha: true,
        celda: (s) => (
          <Acciones>
            <AccionIcono href={`/solicitudes/${s.id}`} titulo={`Ver solicitud #${s.id}`} icono={Eye} />
          </Acciones>
        ),
      },
    ];
  }

  if (seccion === "inspecciones") {
    return [
      { titulo: "Fecha", clase: "whitespace-nowrap", celda: (e) => fechaCorta(e.fecha_hora) },
      { titulo: "Inspección", clase: "whitespace-nowrap font-medium", celda: (e) => e.numero ?? `#${e.id}` },
      { titulo: "Cliente / Sede", celda: (e) => clienteSede(e.clientes?.nombre, e.sedes?.nombre) },
      { titulo: "Team líder", desde: "md", celda: (e) => e.team_leader_nombre ?? "—" },
      {
        titulo: "Estado",
        celda: (e) => (
          <span
            className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium ${
              e.estado === "finalizada" ? "bg-success text-success-foreground" : "bg-info text-info-foreground"
            }`}
          >
            {e.estado === "finalizada" ? "Finalizada" : "Borrador"}
          </span>
        ),
      },
      {
        titulo: "Acciones",
        soloLector: true,
        derecha: true,
        celda: (e) => (
          <Acciones>
            <AccionIcono href={`/checklist/${e.id}`} titulo={`Ver inspección ${e.numero ?? `#${e.id}`}`} icono={Eye} />
          </Acciones>
        ),
      },
    ];
  }

  if (seccion === "servicios") {
    return [
      { titulo: "Fecha", clase: "whitespace-nowrap", celda: (v) => fechaCorta(v.fecha) },
      { titulo: "Turno", desde: "sm", celda: (v) => TURNOS[v.turno] ?? v.turno },
      { titulo: "Servicio", clase: "whitespace-nowrap font-medium", celda: (v) => `#${v.servicios?.id}` },
      {
        titulo: "Cliente / Sede",
        celda: (v) => clienteSede(v.servicios?.clientes?.nombre, v.servicios?.sedes?.nombre),
      },
      { titulo: "Aplicaciones", desde: "md", celda: (v) => (v.aplicaciones ?? []).length },
      { titulo: "Hallazgos", desde: "md", celda: (v) => (v.hallazgos ?? []).length },
      { titulo: "Condición", desde: "md", celda: (v) => CONDICIONES[v.servicios?.condicion] ?? "—" },
      {
        titulo: "Cobro",
        desde: "md",
        celda: (v) => {
          const cobro = estadoCobroVisita(v.servicios?.condicion, v.factura_id, v.servicios?.factura_id);
          return (
            <span
              className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium ${
                cobro === "Facturado" ? "bg-success text-success-foreground" : "bg-warning text-warning-foreground"
              }`}
            >
              {cobro}
            </span>
          );
        },
      },
      { titulo: "Estado", celda: (v) => <EstadoServicioBadge estado={v.servicios?.estado} /> },
      {
        titulo: "Acciones",
        soloLector: true,
        derecha: true,
        celda: (v) => (
          <Acciones>
            <AccionIcono href={`/servicios/${v.servicios?.id}`} titulo={`Ver servicio #${v.servicios?.id}`} icono={Eye} />
          </Acciones>
        ),
      },
    ];
  }

  return [
    { titulo: "Fecha", clase: "whitespace-nowrap", celda: (f) => fechaCorta(f.fecha) },
    { titulo: "Factura", clase: "whitespace-nowrap font-medium", celda: (f) => f.numero ?? `#${f.id}` },
    { titulo: "NCF", desde: "lg", clase: "whitespace-nowrap font-mono text-xs", celda: (f) => f.ncf ?? "—" },
    { titulo: "Cliente / Sede", celda: (f) => clienteSede(f.clientes?.nombre, f.sedes?.nombre) },
    { titulo: "Total", derecha: true, clase: "whitespace-nowrap", celda: (f) => moneda(f.total) },
    { titulo: "Estado", celda: (f) => <EstadoFacturaBadge estado={f.estado} /> },
    {
      titulo: "Acciones",
      soloLector: true,
      derecha: true,
      celda: (f) => (
        <Acciones>
          <AccionIcono href={`/facturas/${f.id}`} titulo={`Ver factura ${f.numero ?? f.id}`} icono={Eye} />
          <AccionIcono href={`/facturas/${f.id}/pdf?ver=1`} titulo={`Vista previa de la factura ${f.numero ?? f.id}`} icono={FileSearch} nuevaPestana />
          <AccionIcono href={`/facturas/${f.id}/pdf`} titulo={`Descargar PDF de la factura ${f.numero ?? f.id}`} icono={FileDown} externa />
        </Acciones>
      ),
    },
  ];
}

const ICONOS = { solicitudes: ClipboardList, inspecciones: ClipboardCheck, servicios: SprayCan, facturacion: Receipt } as const;
const COLORES = { solicitudes: "warning", inspecciones: "info", servicios: "success", facturacion: "primary" } as const;

async function Contenido({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const b = leerBase(sp, true);
  const { supabase, perfil } = await requireRol(...EMPLEADOS);
  const esAdmin = perfil.rol === "admin";

  const secciones = SECCIONES_OP.filter((s) => s.id !== "facturacion" || esAdmin);
  const seccion: SeccionOp = secciones.find((s) => s.id === uno(sp.seccion))?.id ?? "solicitudes";
  const f = await filtrosDeParams(supabase, sp);
  const { cliente, tipo, contrato } = f;
  const filas = rangoFilas(b);

  const [conteos, datos, { data: clientes }, facturado] = await Promise.all([
    Promise.all(secciones.map((s) => consultaOp(supabase, s.id, f, true).then((r: any) => [s.id, r.count ?? 0] as const))),
    consultaOp(supabase, seccion, f).range(filas.desde, filas.hasta),
    supabase.from("clientes").select("id, nombre").order("nombre"),
    esAdmin ? totalFacturado(supabase, f) : Promise.resolve(0),
  ]);
  const { data: contratos } = await supabase.from("contratos").select("id, nombre, clientes(nombre)").order("nombre");

  const href = (n: number, s: SeccionOp = seccion) => hrefLista(RUTA, b, { seccion: s, cliente, tipo, contrato }, n);
  if (datos.error?.code === "PGRST103") redirect(href(1));
  if (datos.error) {
    console.error("[operaciones]", datos.error.message);
    throw new Error("No se pudieron cargar las operaciones.");
  }

  const cuenta = Object.fromEntries(conteos) as Record<string, number>;
  const total = datos.count ?? 0;
  const conFiltros = hayFiltrosDe(b, [cliente, tipo, contrato]);
  const query = hrefLista("", b, { cliente, tipo, contrato }, 1).replace(/^\??/, "");

  return (
    <>
      <ContentHeader
        titulo="Operaciones realizadas"
        subtitulo="Solicitudes, inspecciones, visitas de servicio y facturación del período, cada una por su cuenta y ordenadas por fecha."
        migas={[{ texto: "Operaciones" }]}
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
        selects={[
          {
            nombre: "cliente",
            etiqueta: "Cliente",
            valor: cliente ?? "",
            opciones: (clientes ?? []).map((c: any) => ({ valor: c.id, texto: c.nombre })),
          },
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
            nombre: "contrato",
            etiqueta: "Contrato",
            valor: contrato ?? "",
            opciones: (contratos ?? []).map((c: any) => ({ valor: c.id, texto: `${c.clientes?.nombre} — ${c.nombre}` })),
          },
        ]}
        fechas={{ desde: b.desde, hasta: b.hasta }}
        por={b.por}
        hayFiltros={conFiltros}
        limpiarHref={RUTA}
        ocultos={{ seccion }}
      />

      <div className={`grid grid-cols-2 gap-4 ${secciones.length === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
        {secciones.map((s) => (
          <SmallBox
            key={s.id}
            valor={cuenta[s.id] ?? 0}
            titulo={s.id === "facturacion" ? `${s.titulo} · ${moneda(facturado)}` : s.titulo}
            icono={ICONOS[s.id]}
            color={COLORES[s.id]}
            href={href(1, s.id)}
            activo={s.id === seccion}
          />
        ))}
      </div>

      <div className="flex flex-col gap-3">
        <h2 className="text-base font-semibold">{secciones.find((s) => s.id === seccion)?.titulo}</h2>
        <TablaDatos
          columnas={columnasDe(seccion)}
          filas={datos.data ?? []}
          clave={(fila: any) => fila.id}
          vacio={mensajeVacio("operaciones", b, conFiltros)}
          minAncho="36rem"
        />
        <Paginacion pagina={b.pagina} totalPaginas={Math.max(1, Math.ceil(total / b.por))} total={total} tamano={b.por} hrefDe={(n) => href(n)} />
      </div>
    </>
  );
}

export default function OperacionesPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}
