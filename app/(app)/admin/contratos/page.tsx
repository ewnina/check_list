import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Eye, Plus } from "lucide-react";
import Link from "next/link";
import { requireRol } from "@/lib/auth";
import { CICLOS, ESTADOS_CONTRATO, MODALIDADES, estadoContrato } from "@/lib/contratos";
import { fechaCorta, moneda } from "@/lib/fumi";
import { enteroPositivo, hayFiltros as hayFiltrosDe, hrefLista, leerBase, mensajeVacio, rangoFilas, uno, type Params } from "@/lib/listas";
import { hoyISO } from "@/lib/agenda/servidor";
import { eliminarContrato } from "./acciones";
import { AccionIcono, Acciones } from "@/components/layout/accion-icono";
import { AvisoError } from "@/components/layout/aviso-error";
import { BotonEliminar } from "@/components/layout/boton-eliminar";
import { ContentHeader } from "@/components/layout/content-header";
import { FiltrosLista } from "@/components/layout/filtros-lista";
import { Paginacion } from "@/components/layout/paginacion";
import { TablaDatos, type Columna } from "@/components/layout/tabla";

const RUTA = "/admin/contratos";
const ESTADOS_FILTRO = ["vigente", "vencido", "inactivo", "futuro"] as const;

async function Lista({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const b = leerBase(sp);
  const estado = (ESTADOS_FILTRO as readonly string[]).includes(uno(sp.estado)) ? uno(sp.estado) : "";
  const { supabase, perfil } = await requireRol("admin", "supervisor");
  const esAdmin = perfil.rol === "admin";
  const cliente = enteroPositivo(uno(sp.cliente));
  const filas = rangoFilas(b);
  const hoy = hoyISO();

  let consulta = supabase
    .from("contratos")
    .select("id, nombre, vigente_desde, vigente_hasta, modalidad_cobro, tarifa, ciclo_facturacion, activo, clientes(nombre), sedes(nombre)", { count: "exact" })
    .order("id", { ascending: false })
    .range(filas.desde, filas.hasta);

  if (cliente) consulta = consulta.eq("cliente_id", cliente);
  if (b.q) consulta = consulta.ilike("nombre", `%${b.q}%`);
  if (estado === "inactivo") consulta = consulta.eq("activo", false);
  if (estado === "vigente") consulta = consulta.eq("activo", true).lte("vigente_desde", hoy).or(`vigente_hasta.is.null,vigente_hasta.gte.${hoy}`);
  if (estado === "vencido") consulta = consulta.eq("activo", true).lt("vigente_hasta", hoy);
  if (estado === "futuro") consulta = consulta.eq("activo", true).gt("vigente_desde", hoy);

  const [{ data: contratos, count, error }, { data: clientes }] = await Promise.all([
    consulta,
    supabase.from("clientes").select("id, nombre").order("nombre"),
  ]);

  const href = (n: number) => hrefLista(RUTA, b, { estado, cliente }, n);
  if (error?.code === "PGRST103") redirect(href(1));
  if (error) {
    console.error("[contratos/lista]", error.message);
    throw new Error("No se pudieron cargar los contratos.");
  }

  const total = count ?? 0;
  const conFiltros = hayFiltrosDe(b, [estado, cliente]);

  const columnas: Columna<any>[] = [
    { titulo: "Contrato", clase: "font-medium", celda: (c) => c.nombre },
    {
      titulo: "Cliente / Sede",
      celda: (c) => (
        <>
          <span className="block">{c.clientes?.nombre}</span>
          <span className="text-xs text-muted-foreground">{c.sedes?.nombre ?? "Todas las sedes"}</span>
        </>
      ),
    },
    {
      titulo: "Vigencia",
      desde: "sm",
      clase: "whitespace-nowrap",
      celda: (c) => `${fechaCorta(c.vigente_desde)} al ${c.vigente_hasta ? fechaCorta(c.vigente_hasta) : "sin fin"}`,
    },
    {
      titulo: "Cobro",
      desde: "md",
      celda: (c) => (
        <>
          <span className="block">{MODALIDADES[c.modalidad_cobro]}</span>
          <span className="text-xs text-muted-foreground">
            {CICLOS[c.ciclo_facturacion]}
            {esAdmin && c.modalidad_cobro !== "manual" ? ` · ${moneda(c.tarifa)}` : ""}
          </span>
        </>
      ),
    },
    {
      titulo: "Estado",
      celda: (c) => {
        const e = ESTADOS_CONTRATO[estadoContrato(c, hoy)];
        return <span className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium ${e.color}`}>{e.texto}</span>;
      },
    },
    {
      titulo: "Acciones",
      soloLector: true,
      derecha: true,
      celda: (c) => (
        <Acciones>
          <AccionIcono href={`${RUTA}/${c.id}`} titulo={`Ver el contrato ${c.nombre}`} icono={Eye} />
          {esAdmin && (
            <BotonEliminar
              accion={eliminarContrato}
              campo="contrato_id"
              id={c.id}
              titulo={`Eliminar el contrato ${c.nombre}`}
              confirmacion={`¿Eliminar el contrato "${c.nombre}"?

Esta acción no se puede deshacer. Si ya tiene servicios, facturas o solicitudes no se podrá eliminar.`}
            />
          )}
        </Acciones>
      ),
    },
  ];

  return (
    <>
      <ContentHeader
        titulo="Contratos"
        subtitulo="Clientes recurrentes que no requieren cotización."
        migas={[{ texto: "Contratos" }]}
        acciones={
          esAdmin && (
            <Link
              href={`${RUTA}/nuevo`}
              className="inline-flex cursor-pointer items-center gap-1 rounded bg-primary px-4 py-2 text-sm text-primary-foreground hover:opacity-90"
            >
              <Plus className="h-4 w-4" /> Nuevo contrato
            </Link>
          )
        }
      />

      <AvisoError mensaje={uno(sp.error)} />
      <FiltrosLista
        q={{ valor: b.q, placeholder: "Nombre del contrato" }}
        selects={[
          {
            nombre: "estado",
            etiqueta: "Estado",
            valor: estado,
            opciones: ESTADOS_FILTRO.map((e) => ({ valor: e, texto: ESTADOS_CONTRATO[e].texto })),
          },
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

      <div className="flex flex-col gap-3">
        <TablaDatos
          columnas={columnas}
          filas={contratos ?? []}
          clave={(c: any) => c.id}
          vacio={mensajeVacio("contratos", b, conFiltros)}
          minAncho="40rem"
        />
        <Paginacion pagina={b.pagina} totalPaginas={Math.max(1, Math.ceil(total / b.por))} total={total} tamano={b.por} hrefDe={href} />
      </div>
    </>
  );
}

export default function ContratosPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Lista searchParams={searchParams} />
    </Suspense>
  );
}
