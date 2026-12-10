import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Eye, FileSignature, Receipt, SprayCan, Wallet } from "lucide-react";
import { requireRol } from "@/lib/auth";
import { DIAS_ALERTA_SIN_DOCUMENTO } from "@/lib/documentacion";
import { fechaCorta } from "@/lib/fumi";
import { enteroPositivo, hayFiltros as hayFiltrosDe, hrefLista, leerBase, mensajeVacio, rangoFilas, uno, type Params } from "@/lib/listas";
import { AccionIcono, Acciones } from "@/components/layout/accion-icono";
import { BadgeDocumentacion } from "@/components/layout/badge-documentacion";
import { ContentHeader } from "@/components/layout/content-header";
import { FiltrosLista } from "@/components/layout/filtros-lista";
import { Paginacion } from "@/components/layout/paginacion";
import { SmallBox } from "@/components/layout/small-box";
import { TablaDatos, type Columna } from "@/components/layout/tabla";

const RUTA = "/servicios/pendientes";

async function Lista({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const b = leerBase(sp);
  const seccion = uno(sp.seccion) === "visitas" ? "visitas" : "servicios";
  const { supabase, perfil } = await requireRol("admin", "supervisor");
  const esAdmin = perfil.rol === "admin";
  const cliente = enteroPositivo(uno(sp.cliente));
  const filas = rangoFilas(b);

  const contar = (vista: string) => {
    let q = supabase.from(vista).select("*", { count: "exact", head: true });
    if (cliente) q = q.eq("cliente_id", cliente);
    return q;
  };

  let consulta =
    seccion === "servicios"
      ? supabase.from("servicios_por_documentar").select("*", { count: "exact" }).order("autorizado_at", { ascending: true })
      : supabase.from("visitas_por_facturar").select("*", { count: "exact" }).order("fecha", { ascending: true });
  if (cliente) consulta = consulta.eq("cliente_id", cliente);
  consulta = consulta.range(filas.desde, filas.hasta);

  const [{ data, count, error }, porDocumentar, porFacturar, { data: clientes }] = await Promise.all([
    consulta,
    contar("servicios_por_documentar"),
    contar("visitas_por_facturar"),
    supabase.from("clientes").select("id, nombre").order("nombre"),
  ]);

  const href = (n: number) => hrefLista(RUTA, b, { seccion, cliente }, n);
  if (error?.code === "PGRST103") redirect(href(1));
  if (error) {
    console.error("[servicios/pendientes]", error.message);
    throw new Error("No se pudieron cargar los pendientes.");
  }

  const total = count ?? 0;
  const conFiltros = hayFiltrosDe(b, [cliente]);

  const clienteSede = (f: any) => (
    <>
      <span className="block font-medium">{f.cliente}</span>
      <span className="text-xs text-muted-foreground">{f.sede ?? "—"}</span>
    </>
  );

  const columnasServicios: Columna<any>[] = [
    { titulo: "Cliente / Sede", celda: clienteSede },
    { titulo: "Servicio", desde: "sm", clase: "whitespace-nowrap", celda: (f) => `#${f.servicio_id}` },
    { titulo: "Autorizado", desde: "md", clase: "whitespace-nowrap", celda: (f) => fechaCorta(f.autorizado_at) },
    {
      titulo: "Días",
      celda: (f) => (
        <BadgeDocumentacion estado={{ estado: f.dias > DIAS_ALERTA_SIN_DOCUMENTO ? "vencido" : "pendiente", dias: Number(f.dias) }} />
      ),
    },
    {
      titulo: "Acciones",
      soloLector: true,
      derecha: true,
      celda: (f) => (
        <Acciones>
          <AccionIcono href={`/servicios/${f.servicio_id}`} titulo={`Ver servicio #${f.servicio_id}`} icono={Eye} />
          {esAdmin && f.solicitud_id && (
            <>
              <AccionIcono href={`/solicitudes/${f.solicitud_id}?paso=cotizacion`} titulo="Crear la cotización" icono={FileSignature} />
              <AccionIcono href={`/solicitudes/${f.solicitud_id}?paso=factura`} titulo="Crear la factura" icono={Receipt} />
            </>
          )}
        </Acciones>
      ),
    },
  ];

  const columnasVisitas: Columna<any>[] = [
    { titulo: "Fecha", clase: "whitespace-nowrap", celda: (f) => fechaCorta(f.fecha) },
    { titulo: "Turno", desde: "sm", celda: (f) => (f.turno === "noche" ? "Noche" : "Día") },
    { titulo: "Cliente / Sede", celda: clienteSede },
    {
      titulo: "Condición",
      desde: "md",
      celda: (f) => (f.condicion === "contrato" ? `Contrato ${f.contrato ?? ""}` : "Sin documento"),
    },
    {
      titulo: "Acciones",
      soloLector: true,
      derecha: true,
      celda: (f) => (
        <Acciones>
          <AccionIcono href={`/servicios/${f.servicio_id}`} titulo={`Ver servicio #${f.servicio_id}`} icono={Eye} />
          {esAdmin && f.condicion === "contrato" && f.contrato_id && (
            <AccionIcono href={`/facturas/mensual?contrato=${f.contrato_id}`} titulo="Facturar las visitas del contrato" icono={Receipt} />
          )}
        </Acciones>
      ),
    },
  ];

  return (
    <>
      <ContentHeader
        titulo="Pendientes de documentar y facturar"
        subtitulo={`Servicios ejecutados sin cotización ni factura (alerta pasados ${DIAS_ALERTA_SIN_DOCUMENTO} días) y visitas realizadas que aún no se cobran.`}
        migas={[{ texto: "Servicios", href: "/servicios" }, { texto: "Pendientes" }]}
      />

      <div className="grid grid-cols-2 gap-4">
        <SmallBox
          valor={porDocumentar.count ?? 0}
          titulo="Servicios por documentar"
          icono={SprayCan}
          color="warning"
          href={hrefLista(RUTA, b, { seccion: "servicios", cliente }, 1)}
          activo={seccion === "servicios"}
        />
        <SmallBox
          valor={porFacturar.count ?? 0}
          titulo="Visitas por facturar"
          icono={Wallet}
          color="info"
          href={hrefLista(RUTA, b, { seccion: "visitas", cliente }, 1)}
          activo={seccion === "visitas"}
        />
      </div>

      <FiltrosLista
        ocultos={{ seccion }}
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
        limpiarHref={`${RUTA}?seccion=${seccion}`}
      />

      <div className="flex flex-col gap-3">
        <TablaDatos
          columnas={seccion === "servicios" ? columnasServicios : columnasVisitas}
          filas={data ?? []}
          clave={(f: any) => (seccion === "servicios" ? f.servicio_id : f.visita_id)}
          vacio={
            conFiltros
              ? mensajeVacio("pendientes", b, true)
              : seccion === "servicios"
                ? "No hay servicios pendientes de documentar."
                : "No hay visitas pendientes de facturar."
          }
          minAncho="36rem"
        />
        <Paginacion pagina={b.pagina} totalPaginas={Math.max(1, Math.ceil(total / b.por))} total={total} tamano={b.por} hrefDe={href} />
      </div>
    </>
  );
}

export default function PendientesPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Lista searchParams={searchParams} />
    </Suspense>
  );
}
