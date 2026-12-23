import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Download, Eye, FileSearch, Plus } from "lucide-react";
import { requireSesion } from "@/lib/auth";
import { fechaDe, horaDe } from "@/lib/checklist";
import {
  enteroPositivo,
  finDia,
  hayFiltros as hayFiltrosDe,
  hrefLista,
  inicioDia,
  leerBase,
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

const RUTA = "/checklist";

function nombresSedes(f: any) {
  const nombres = [...(f.inspeccion_sedes ?? [])].sort((a: any, b: any) => a.orden - b.orden).map((s: any) => s.sedes?.nombre ?? "—");
  if (!nombres.length) return f.sedes?.nombre;
  return nombres.length > 3 ? `${nombres.slice(0, 3).join(", ")} +${nombres.length - 3} más` : nombres.join(", ");
}
const ESTADOS: Record<string, { texto: string; color: string }> = {
  borrador: { texto: "Borrador", color: "bg-warning text-warning-foreground" },
  finalizada: { texto: "Finalizada", color: "bg-success text-success-foreground" },
};

async function Lista({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const b = leerBase(sp, true);
  const estado = uno(sp.estado) in ESTADOS ? uno(sp.estado) : "";
  const { supabase, esEmpleado } = await requireSesion();
  const cliente = esEmpleado ? enteroPositivo(uno(sp.cliente)) : null;
  const filas = rangoFilas(b);

  let consulta = supabase
    .from("inspecciones")
    .select("id, numero, estado, fecha_hora, solicitud_id, team_leader_nombre, sedes!sede_id(nombre), inspeccion_sedes(orden, sedes(nombre)), clientes(nombre)", { count: "exact" })
    .order("id", { ascending: false })
    .range(filas.desde, filas.hasta);

  if (estado) consulta = consulta.eq("estado", estado);
  if (cliente) consulta = consulta.eq("cliente_id", cliente);
  if (b.desde) consulta = consulta.gte("fecha_hora", inicioDia(b.desde));
  if (b.hasta) consulta = consulta.lte("fecha_hora", finDia(b.hasta));
  if (b.q) consulta = consulta.ilike("numero", `%${b.q}%`);

  const [{ data: inspecciones, count, error }, { data: clientes }] = await Promise.all([
    consulta,
    esEmpleado ? supabase.from("clientes").select("id, nombre").order("nombre") : Promise.resolve({ data: [] }),
  ]);

  const href = (n: number) => hrefLista(RUTA, b, { estado, cliente }, n);
  if (error?.code === "PGRST103") redirect(href(1));
  if (error) {
    console.error("[checklist/lista]", error.message);
    throw new Error("No se pudieron cargar los check list.");
  }

  const total = count ?? 0;
  const conFiltros = hayFiltrosDe(b, [estado, cliente]);

  const columnas: Columna<any>[] = [
    { titulo: "Número", clase: "whitespace-nowrap font-mono text-xs font-medium", celda: (f) => f.numero },
    {
      titulo: "Cliente / Sede",
      celda: (f) => (
        <>
          <span className="block font-medium">{f.clientes?.nombre}</span>
          <span className="text-xs text-muted-foreground">{nombresSedes(f)}</span>
        </>
      ),
    },
    { titulo: "Solicitud", desde: "md", clase: "whitespace-nowrap", celda: (f) => (f.solicitud_id ? `#${f.solicitud_id}` : "—") },
    { titulo: "Team Líder", desde: "lg", celda: (f) => f.team_leader_nombre || "—" },
    {
      titulo: "Fecha",
      desde: "sm",
      clase: "whitespace-nowrap",
      celda: (f) => `${fechaDe(f.fecha_hora)} ${horaDe(f.fecha_hora)}`,
    },
    {
      titulo: "Estado",
      celda: (f) => {
        const e = ESTADOS[f.estado];
        return <span className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium ${e.color}`}>{e.texto}</span>;
      },
    },
    {
      titulo: "Acciones",
      soloLector: true,
      derecha: true,
      celda: (f) => (
        <Acciones>
          <AccionIcono href={`${RUTA}/${f.id}`} titulo={`${f.estado === "borrador" ? "Continuar" : "Ver"} ${f.numero}`} icono={Eye} />
          {f.estado === "finalizada" && (
            <>
              <AccionIcono href={`${RUTA}/${f.id}/pdf?ver=1`} titulo={`Vista previa de ${f.numero}`} icono={FileSearch} nuevaPestana />
              <AccionIcono href={`${RUTA}/${f.id}/pdf`} titulo={`Descargar PDF de ${f.numero}`} icono={Download} externa />
            </>
          )}
        </Acciones>
      ),
    },
  ];

  return (
    <>
      <ContentHeader
        titulo={esEmpleado ? "Check list" : "Mis check list"}
        migas={[{ texto: "Check list" }]}
        acciones={
          esEmpleado ? (
            <Link
              href={`${RUTA}/nuevo`}
              className="inline-flex min-h-10 items-center gap-1 rounded bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90"
            >
              <Plus className="h-4 w-4" /> Nuevo check list
            </Link>
          ) : undefined
        }
      />

      <FiltrosLista
        q={{ valor: b.q, placeholder: "N.º de check list" }}
        selects={[
          ...(esEmpleado
            ? [
                {
                  nombre: "estado",
                  etiqueta: "Estado",
                  valor: estado,
                  opciones: Object.entries(ESTADOS).map(([valor, e]) => ({ valor, texto: e.texto })),
                },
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
          filas={inspecciones ?? []}
          clave={(f: any) => f.id}
          vacio={mensajeVacio("check list", b, conFiltros)}
          minAncho="32rem"
        />
        <Paginacion pagina={b.pagina} totalPaginas={Math.max(1, Math.ceil(total / b.por))} total={total} tamano={b.por} hrefDe={href} />
      </div>
    </>
  );
}

export default function ChecklistPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Lista searchParams={searchParams} />
    </Suspense>
  );
}
