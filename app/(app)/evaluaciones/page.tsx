import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Eye, Plus } from "lucide-react";
import { EMPLEADOS, requireRol } from "@/lib/auth";
import { fechaCorta } from "@/lib/fumi";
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
import { AccionIcono, Acciones } from "@/components/layout/accion-icono";
import { ContentHeader } from "@/components/layout/content-header";
import { FiltrosLista } from "@/components/layout/filtros-lista";
import { Paginacion } from "@/components/layout/paginacion";
import { TablaDatos, type Columna } from "@/components/layout/tabla";

const RUTA = "/evaluaciones";
const ESTADOS = [
  { valor: "completada", texto: "Completada" },
  { valor: "en_curso", texto: "En curso" },
];

async function Lista({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const b = leerBase(sp, true);
  const estado = ESTADOS.some((e) => e.valor === uno(sp.estado)) ? uno(sp.estado) : "";
  const { supabase } = await requireRol(...EMPLEADOS);
  const cliente = enteroPositivo(uno(sp.cliente));
  const filas = rangoFilas(b);

  let consulta = supabase
    .from("evaluaciones")
    .select("id, fecha, completada, solicitud_id, perfiles(nombre), clientes(nombre), sedes(nombre)", {
      count: "exact",
    })
    .order("fecha", { ascending: false })
    .order("id", { ascending: false })
    .range(filas.desde, filas.hasta);

  if (estado) consulta = consulta.eq("completada", estado === "completada");
  if (cliente) consulta = consulta.eq("cliente_id", cliente);
  if (b.desde) consulta = consulta.gte("fecha", b.desde);
  if (b.hasta) consulta = consulta.lte("fecha", b.hasta);
  if (/^\d+$/.test(b.q)) consulta = consulta.or(`id.eq.${b.q},solicitud_id.eq.${b.q}`);

  const [{ data: evaluaciones, count, error }, { data: clientes }] = await Promise.all([
    consulta,
    supabase.from("clientes").select("id, nombre").order("nombre"),
  ]);

  const href = (n: number) => hrefLista(RUTA, b, { estado, cliente }, n);
  if (error?.code === "PGRST103") redirect(href(1));
  if (error) {
    console.error("[evaluaciones/lista]", error.message);
    throw new Error("No se pudieron cargar las evaluaciones.");
  }

  const total = count ?? 0;
  const conFiltros = hayFiltrosDe(b, [estado, cliente]);

  const columnas: Columna<any>[] = [
    { titulo: "N.º", clase: "whitespace-nowrap font-medium", celda: (e) => `#${e.id}` },
    {
      titulo: "Cliente / Sede",
      celda: (e) => (
        <>
          <span className="block font-medium">{e.clientes?.nombre}</span>
          <span className="text-xs text-muted-foreground">{e.sedes?.nombre}</span>
        </>
      ),
    },
    { titulo: "Solicitud", desde: "sm", clase: "whitespace-nowrap", celda: (e) => (e.solicitud_id ? `#${e.solicitud_id}` : "—") },
    { titulo: "Fecha", desde: "sm", clase: "whitespace-nowrap", celda: (e) => fechaCorta(e.fecha) },
    { titulo: "Team líder", desde: "md", celda: (e) => e.perfiles?.nombre ?? "—" },
    {
      titulo: "Estado",
      celda: (e) => (
        <span
          className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium ${
            e.completada ? "bg-success text-success-foreground" : "bg-info text-info-foreground"
          }`}
        >
          {e.completada ? "Completada" : "En curso"}
        </span>
      ),
    },
    {
      titulo: "Acciones",
      soloLector: true,
      derecha: true,
      celda: (e) => (
        <Acciones>
          <AccionIcono href={`${RUTA}/${e.id}`} titulo={`Ver evaluación #${e.id}`} icono={Eye} />
        </Acciones>
      ),
    },
  ];

  return (
    <>
      <ContentHeader
        titulo="Evaluaciones"
        migas={[{ texto: "Evaluaciones" }]}
        acciones={
          <Link
            href="/evaluaciones/nueva"
            className="inline-flex cursor-pointer items-center gap-1 rounded bg-primary px-4 py-2 text-sm text-primary-foreground hover:opacity-90"
          >
            <Plus className="h-4 w-4" /> Nueva evaluación
          </Link>
        }
      />

      <FiltrosLista
        q={{ valor: b.q, placeholder: "N.º de evaluación o solicitud" }}
        selects={[
          { nombre: "estado", etiqueta: "Estado", valor: estado, opciones: ESTADOS },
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

      <div className="flex flex-col gap-3">
        <TablaDatos
          columnas={columnas}
          filas={evaluaciones ?? []}
          clave={(e: any) => e.id}
          vacio={mensajeVacio("evaluaciones", b, conFiltros)}
        />
        <Paginacion pagina={b.pagina} totalPaginas={Math.max(1, Math.ceil(total / b.por))} total={total} tamano={b.por} hrefDe={href} />
      </div>
    </>
  );
}

export default function EvaluacionesPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Lista searchParams={searchParams} />
    </Suspense>
  );
}
