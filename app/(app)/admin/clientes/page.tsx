import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Pencil, Plus } from "lucide-react";
import { requireRol } from "@/lib/auth";
import { hrefLista, hayFiltros as hayFiltrosDe, leerBase, mensajeVacio, rangoFilas, type Params } from "@/lib/listas";
import { AccionIcono, Acciones } from "@/components/layout/accion-icono";
import { ContentHeader } from "@/components/layout/content-header";
import { FiltrosLista } from "@/components/layout/filtros-lista";
import { Paginacion } from "@/components/layout/paginacion";
import { TablaDatos, type Columna } from "@/components/layout/tabla";

const RUTA = "/admin/clientes";

async function Lista({ searchParams }: { searchParams: Promise<Params> }) {
  const b = leerBase(await searchParams);
  const { supabase } = await requireRol("admin");
  const filas = rangoFilas(b);

  let consulta = supabase
    .from("clientes")
    .select("id, nombre, rnc, contacto, telefono, requiere_ncf, tipo_ncf, sedes(id)", { count: "exact" })
    .order("nombre")
    .range(filas.desde, filas.hasta);
  if (b.q) consulta = consulta.or(`nombre.ilike.%${b.q}%,rnc.ilike.%${b.q}%,contacto.ilike.%${b.q}%`);

  const { data: clientes, count, error } = await consulta;

  const href = (n: number) => hrefLista(RUTA, b, {}, n);
  if (error?.code === "PGRST103") redirect(href(1));
  if (error) {
    console.error("[clientes/lista]", error.message);
    throw new Error("No se pudieron cargar los clientes.");
  }

  const total = count ?? 0;
  const conFiltros = hayFiltrosDe(b);

  const columnas: Columna<any>[] = [
    { titulo: "Cliente", clase: "font-medium", celda: (c) => c.nombre },
    { titulo: "RNC", desde: "md", clase: "whitespace-nowrap", celda: (c) => c.rnc ?? "—" },
    {
      titulo: "Contacto",
      desde: "sm",
      celda: (c) => (
        <>
          <span className="block">{c.contacto ?? "—"}</span>
          {c.telefono && <span className="text-xs text-muted-foreground">{c.telefono}</span>}
        </>
      ),
    },
    { titulo: "Sedes", clase: "whitespace-nowrap", celda: (c) => (c.sedes ?? []).length },
    {
      titulo: "NCF",
      desde: "lg",
      celda: (c) =>
        c.requiere_ncf ? (
          <span className="whitespace-nowrap rounded bg-info px-2 py-1 text-xs font-medium text-info-foreground">
            Exige {c.tipo_ncf}
          </span>
        ) : (
          "—"
        ),
    },
    {
      titulo: "Acciones",
      soloLector: true,
      derecha: true,
      celda: (c) => (
        <Acciones>
          <AccionIcono href={`${RUTA}/${c.id}`} titulo={`Editar ${c.nombre}`} icono={Pencil} />
        </Acciones>
      ),
    },
  ];

  return (
    <>
      <ContentHeader
        titulo="Clientes y sedes"
        migas={[{ texto: "Administración" }, { texto: "Clientes y sedes" }]}
        acciones={
          <Link
            href={`${RUTA}/nuevo`}
            className="inline-flex cursor-pointer items-center gap-1 rounded bg-primary px-4 py-2 text-sm text-primary-foreground hover:opacity-90"
          >
            <Plus className="h-4 w-4" /> Nuevo cliente
          </Link>
        }
      />

      <FiltrosLista
        q={{ valor: b.q, placeholder: "Nombre, RNC o contacto" }}
        por={b.por}
        hayFiltros={conFiltros}
        limpiarHref={RUTA}
      />

      <div className="flex flex-col gap-3">
        <TablaDatos
          columnas={columnas}
          filas={clientes ?? []}
          clave={(c: any) => c.id}
          vacio={mensajeVacio("clientes", b, conFiltros)}
        />
        <Paginacion pagina={b.pagina} totalPaginas={Math.max(1, Math.ceil(total / b.por))} total={total} tamano={b.por} hrefDe={href} />
      </div>
    </>
  );
}

export default function ClientesPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Lista searchParams={searchParams} />
    </Suspense>
  );
}
