import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Download, Eye, FileSearch, Plus } from "lucide-react";
import { requireRol } from "@/lib/auth";
import { ESTADOS_COTIZACION, EstadoCotizacionBadge, fechaCorta, moneda } from "@/lib/fumi";
import {
  enteroPositivo,
  hayFiltros as hayFiltrosDe,
  hrefLista,
  leerBase,
  limpiarBusqueda,
  mensajeVacio,
  rangoFilas,
  uno,
  type Params,
} from "@/lib/listas";
import { AccionIcono, Acciones } from "@/components/layout/accion-icono";
import { ContentHeader } from "@/components/layout/content-header";
import { FiltrosLista } from "@/components/layout/filtros-lista";
import { Paginacion } from "@/components/layout/paginacion";
import { TablaDatos, type Columna } from "@/components/layout/tabla";

const RUTA = "/cotizaciones";

async function Lista({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const b = leerBase(sp, true);
  const estado = uno(sp.estado) in ESTADOS_COTIZACION ? uno(sp.estado) : "";
  const { supabase, perfil } = await requireRol("admin", "cliente");
  const esAdmin = perfil.rol === "admin";
  const cliente = esAdmin ? enteroPositivo(uno(sp.cliente)) : null;
  const filas = rangoFilas(b);

  let consulta = supabase
    .from("cotizaciones")
    .select("id, numero, fecha, total, estado, solicitud_id, cliente_id, clientes(nombre), sedes(nombre)", {
      count: "exact",
    })
    .order("id", { ascending: false })
    .range(filas.desde, filas.hasta);

  if (estado) consulta = consulta.eq("estado", estado);
  if (cliente) consulta = consulta.eq("cliente_id", cliente);
  if (b.desde) consulta = consulta.gte("fecha", b.desde);
  if (b.hasta) consulta = consulta.lte("fecha", b.hasta);
  const q = limpiarBusqueda(b.q);
  if (q) consulta = consulta.ilike("numero", `%${q}%`);

  const [{ data: cotizaciones, count, error }, { data: clientes }] = await Promise.all([
    consulta,
    esAdmin ? supabase.from("clientes").select("id, nombre").order("nombre") : Promise.resolve({ data: [] }),
  ]);

  const href = (n: number) => hrefLista(RUTA, b, { estado, cliente }, n);
  if (error?.code === "PGRST103") redirect(href(1));
  if (error) {
    console.error("[cotizaciones/lista]", error.message);
    throw new Error("No se pudieron cargar las cotizaciones.");
  }

  const total = count ?? 0;
  const conFiltros = hayFiltrosDe(b, [estado, cliente]);

  const columnas: Columna<any>[] = [
    { titulo: "Cotización", clase: "whitespace-nowrap font-medium", celda: (c) => c.numero ?? `#${c.id}` },
    {
      titulo: esAdmin ? "Cliente / Sede" : "Sede",
      celda: (c) => (
        <>
          {esAdmin && <span className="block font-medium">{c.clientes?.nombre}</span>}
          <span className={esAdmin ? "text-xs text-muted-foreground" : "font-medium"}>{c.sedes?.nombre ?? "—"}</span>
        </>
      ),
    },
    { titulo: "Solicitud", desde: "md", clase: "whitespace-nowrap", celda: (c) => (c.solicitud_id ? `#${c.solicitud_id}` : "—") },
    { titulo: "Fecha", desde: "sm", clase: "whitespace-nowrap", celda: (c) => fechaCorta(c.fecha) },
    { titulo: "Total", derecha: true, clase: "whitespace-nowrap", celda: (c) => moneda(c.total) },
    { titulo: "Estado", celda: (c) => <EstadoCotizacionBadge estado={c.estado} /> },
    {
      titulo: "Acciones",
      soloLector: true,
      derecha: true,
      celda: (c) => (
        <Acciones>
          <AccionIcono href={`${RUTA}/${c.id}`} titulo={`Ver cotización ${c.numero ?? c.id}`} icono={Eye} />
          <AccionIcono href={`${RUTA}/${c.id}/pdf?ver=1`} titulo={`Vista previa de la cotización ${c.numero ?? c.id}`} icono={FileSearch} nuevaPestana />
          <AccionIcono href={`${RUTA}/${c.id}/pdf`} titulo={`Descargar PDF de la cotización ${c.numero ?? c.id}`} icono={Download} externa />
        </Acciones>
      ),
    },
  ];

  return (
    <>
      <ContentHeader
        titulo={esAdmin ? "Cotizaciones" : "Mis cotizaciones"}
        subtitulo={esAdmin ? "Cada cotización es independiente; se puede asociar a una solicitud o inspección." : undefined}
        migas={[{ texto: "Cotizaciones" }]}
        acciones={
          esAdmin ? (
            <Link
              href={`${RUTA}/nueva`}
              className="inline-flex items-center gap-1 rounded bg-primary px-3 py-1.5 text-sm text-primary-foreground hover:opacity-90"
            >
              <Plus className="h-4 w-4" /> Nueva cotización
            </Link>
          ) : undefined
        }
      />

      <FiltrosLista
        q={{ valor: b.q, placeholder: "N.º de cotización" }}
        selects={[
          {
            nombre: "estado",
            etiqueta: "Estado",
            valor: estado,
            opciones: Object.entries(ESTADOS_COTIZACION)
              .filter(([valor]) => esAdmin || valor !== "borrador")
              .map(([valor, e]) => ({ valor, texto: e.texto })),
          },
          ...(esAdmin
            ? [
                {
                  nombre: "cliente",
                  etiqueta: "Cliente",
                  valor: cliente ?? "",
                  opciones: (clientes ?? []).map((c: any) => ({ valor: c.id, texto: c.nombre })),
                },
              ]
            : []),
        ]}
        fechas={{ desde: b.desde, hasta: b.hasta }}
        por={b.por}
        hayFiltros={conFiltros}
        limpiarHref={RUTA}
      />

      <div className="flex flex-col gap-3">
        <TablaDatos
          columnas={columnas}
          filas={cotizaciones ?? []}
          clave={(c: any) => c.id}
          vacio={mensajeVacio("cotizaciones", b, conFiltros)}
          minAncho="38rem"
        />
        <Paginacion pagina={b.pagina} totalPaginas={Math.max(1, Math.ceil(total / b.por))} total={total} tamano={b.por} hrefDe={href} />
      </div>
    </>
  );
}

export default function CotizacionesPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Lista searchParams={searchParams} />
    </Suspense>
  );
}
