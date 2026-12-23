import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CalendarPlus, Eye, Plus } from "lucide-react";
import { requireSesion } from "@/lib/auth";
import { ESTADOS, EstadoBadge, fechaCorta } from "@/lib/fumi";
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

const RUTA = "/solicitudes";

/** Abre la nueva entrada de agenda con la solicitud y su fecha preferida (sin fecha, se propone hoy). */
const hrefAgendar = (s: { id: number; fecha_preferida: string | null }) =>
  `/agenda/nueva?tipo=solicitud&solicitud_id=${s.id}${s.fecha_preferida ? `&fecha=${s.fecha_preferida}` : ""}`;

async function Lista({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const b = leerBase(sp, true);
  const estado = uno(sp.estado) in ESTADOS ? uno(sp.estado) : "";
  const { supabase, esEmpleado, perfil } = await requireSesion();
  const esGestor = perfil.rol === "admin" || perfil.rol === "supervisor";
  const cliente = esEmpleado ? enteroPositivo(uno(sp.cliente)) : null;
  const filas = rangoFilas(b);

  let consulta = supabase
    .from("solicitudes")
    .select("id, descripcion, plagas, estado, created_at, fecha_preferida, clientes(nombre), sedes(nombre)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(filas.desde, filas.hasta);

  if (estado) consulta = consulta.eq("estado", estado);
  if (cliente) consulta = consulta.eq("cliente_id", cliente);
  if (b.desde) consulta = consulta.gte("created_at", inicioDia(b.desde));
  if (b.hasta) consulta = consulta.lte("created_at", finDia(b.hasta));
  if (b.q) {
    const numero = /^\d+$/.test(b.q) ? `,id.eq.${b.q}` : "";
    consulta = consulta.or(`descripcion.ilike.%${b.q}%,plagas.ilike.%${b.q}%${numero}`);
  }

  const [{ data: solicitudes, count, error }, { data: clientes }] = await Promise.all([
    consulta,
    esEmpleado ? supabase.from("clientes").select("id, nombre").order("nombre") : Promise.resolve({ data: [] }),
  ]);

  const href = (n: number) => hrefLista(RUTA, b, { estado, cliente }, n);
  if (error?.code === "PGRST103") redirect(href(1));
  if (error) {
    console.error("[solicitudes/lista]", error.message);
    throw new Error("No se pudieron cargar las solicitudes.");
  }

  const total = count ?? 0;
  const conFiltros = hayFiltrosDe(b, [estado, cliente]);

  const columnas: Columna<any>[] = [
    { titulo: "N.º", clase: "whitespace-nowrap font-medium", celda: (s) => `#${s.id}` },
    {
      titulo: esEmpleado ? "Cliente / Sede" : "Sede",
      celda: (s) => (
        <>
          {esEmpleado && <span className="block font-medium">{s.clientes?.nombre}</span>}
          <span className={esEmpleado ? "text-xs text-muted-foreground" : "font-medium"}>{s.sedes?.nombre}</span>
        </>
      ),
    },
    { titulo: "Descripción", desde: "sm", clase: "max-w-xs", celda: (s) => <span className="line-clamp-2">{s.descripcion}</span> },
    { titulo: "Plagas", desde: "md", celda: (s) => s.plagas ?? "—" },
    { titulo: "Fecha", desde: "md", clase: "whitespace-nowrap", celda: (s) => fechaCorta(s.created_at) },
    { titulo: "Estado", celda: (s) => <EstadoBadge estado={s.estado} /> },
    {
      titulo: "Acciones",
      soloLector: true,
      derecha: true,
      celda: (s) => (
        <Acciones>
          <AccionIcono href={`${RUTA}/${s.id}`} titulo={`Ver solicitud #${s.id}`} icono={Eye} />
          {esGestor && (
            <AccionIcono href={hrefAgendar(s)} titulo={`Agregar la solicitud #${s.id} a la agenda`} icono={CalendarPlus} />
          )}
        </Acciones>
      ),
    },
  ];

  return (
    <>
      <ContentHeader
        titulo={esEmpleado ? "Solicitudes de servicio" : "Mis solicitudes"}
        migas={[{ texto: "Solicitudes" }]}
        acciones={
          <Link
            href="/solicitudes/nueva"
            className="inline-flex cursor-pointer items-center gap-1 rounded bg-primary px-4 py-2 text-sm text-primary-foreground hover:opacity-90"
          >
            <Plus className="h-4 w-4" /> Nueva solicitud
          </Link>
        }
      />

      <FiltrosLista
        q={{ valor: b.q, placeholder: "N.º, descripción o plaga" }}
        selects={[
          {
            nombre: "estado",
            etiqueta: "Estado",
            valor: estado,
            opciones: Object.entries(ESTADOS).map(([valor, e]) => ({ valor, texto: e.texto })),
          },
          ...(esEmpleado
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
          filas={solicitudes ?? []}
          clave={(s: any) => s.id}
          vacio={mensajeVacio("solicitudes", b, conFiltros)}
        />
        <Paginacion pagina={b.pagina} totalPaginas={Math.max(1, Math.ceil(total / b.por))} total={total} tamano={b.por} hrefDe={href} />
      </div>
    </>
  );
}

export default function SolicitudesPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Lista searchParams={searchParams} />
    </Suspense>
  );
}
