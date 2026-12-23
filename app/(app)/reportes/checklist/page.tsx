import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Eye, FileDown, Plus } from "lucide-react";
import { EMPLEADOS, requireRol } from "@/lib/auth";
import { fechaCorta } from "@/lib/fumi";
import { enteroPositivo, hayFiltros as hayFiltrosDe, hrefLista, leerBase, mensajeVacio, rangoFilas, uno, type Params } from "@/lib/listas";
import { AccionIcono, Acciones } from "@/components/layout/accion-icono";
import { ContentHeader } from "@/components/layout/content-header";
import { FiltrosLista } from "@/components/layout/filtros-lista";
import { Paginacion } from "@/components/layout/paginacion";
import { BotonEliminarReporte } from "@/components/checklist/boton-eliminar-reporte";
import { TablaDatos, type Columna } from "@/components/layout/tabla";

const RUTA = "/reportes/checklist";

async function Lista({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const b = leerBase(sp);
  const { supabase, perfil } = await requireRol(...EMPLEADOS);
  const puedeEliminar = perfil.rol === "admin" || perfil.rol === "supervisor";
  const cliente = enteroPositivo(uno(sp.cliente));
  const filas = rangoFilas(b);

  let consulta = supabase
    .from("reportes_checklist")
    .select("id, desde, hasta, departamento, created_at, clientes(nombre), reporte_checklist_sedes(sede_id), perfiles(nombre)", { count: "exact" })
    .order("id", { ascending: false })
    .range(filas.desde, filas.hasta);
  if (cliente) consulta = consulta.eq("cliente_id", cliente);

  const [{ data: reportes, count, error }, { data: clientes }] = await Promise.all([
    consulta,
    supabase.from("clientes").select("id, nombre").order("nombre"),
  ]);

  const href = (n: number) => hrefLista(RUTA, b, { cliente }, n);
  if (error?.code === "PGRST103") redirect(href(1));
  if (error) {
    console.error("[reportes/checklist/lista]", error.message);
    throw new Error("No se pudieron cargar los reportes.");
  }

  const total = count ?? 0;
  const conFiltros = hayFiltrosDe(b, [cliente]);

  const columnas: Columna<any>[] = [
    { titulo: "N.º", clase: "whitespace-nowrap font-mono text-xs font-medium", celda: (r) => `#${r.id}` },
    {
      titulo: "Cliente",
      celda: (r) => (
        <>
          <span className="block font-medium">{r.clientes?.nombre}</span>
          {r.departamento && <span className="text-xs text-muted-foreground">{r.departamento}</span>}
        </>
      ),
    },
    { titulo: "Rango", clase: "whitespace-nowrap", celda: (r) => `${fechaCorta(r.desde)} al ${fechaCorta(r.hasta)}` },
    { titulo: "Sedes", desde: "sm", celda: (r) => r.reporte_checklist_sedes?.length ?? 0 },
    { titulo: "Creado por", desde: "lg", celda: (r) => r.perfiles?.nombre ?? "—" },
    { titulo: "Creado", desde: "md", clase: "whitespace-nowrap", celda: (r) => fechaCorta(r.created_at) },
    {
      titulo: "Acciones",
      soloLector: true,
      derecha: true,
      celda: (r) => (
        <Acciones>
          <AccionIcono href={`${RUTA}/${r.id}`} titulo={`Ver reporte #${r.id}`} icono={Eye} />
          <AccionIcono href={`${RUTA}/${r.id}/pdf`} titulo={`Descargar PDF del reporte #${r.id}`} icono={FileDown} externa />
          {puedeEliminar && <BotonEliminarReporte id={r.id} cliente={r.clientes?.nombre ?? "—"} />}
        </Acciones>
      ),
    },
  ];

  return (
    <>
      <ContentHeader
        titulo="Resumen de check list"
        subtitulo="Reportes con los check list finalizados de un cliente, por sedes y rango de fechas."
        migas={[{ texto: "Reportes", href: "/reportes" }, { texto: "Resumen de check list" }]}
        acciones={
          <a
            href={`${RUTA}/nuevo`}
            className="inline-flex cursor-pointer items-center gap-1 rounded bg-primary px-4 py-2 text-sm text-primary-foreground hover:opacity-90"
          >
            <Plus className="h-4 w-4" /> Nuevo reporte
          </a>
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
        ]}
        por={b.por}
        hayFiltros={conFiltros}
        limpiarHref={RUTA}
      />

      <TablaDatos columnas={columnas} filas={reportes ?? []} clave={(r: any) => r.id} vacio={mensajeVacio("reportes", b, conFiltros)} minAncho="36rem" />
      <Paginacion pagina={b.pagina} totalPaginas={Math.max(1, Math.ceil(total / b.por))} total={total} tamano={b.por} hrefDe={href} />
    </>
  );
}

export default function ReportesChecklistPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Lista searchParams={searchParams} />
    </Suspense>
  );
}
