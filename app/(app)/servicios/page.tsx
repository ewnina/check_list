import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Eye } from "lucide-react";
import { EMPLEADOS, requireRol } from "@/lib/auth";
import { ESTADOS_SERVICIO, EstadoServicioBadge, fechaCorta } from "@/lib/fumi";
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

const RUTA = "/servicios";

async function Lista({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const b = leerBase(sp, true);
  const estado = uno(sp.estado) in ESTADOS_SERVICIO ? uno(sp.estado) : "";
  const { supabase } = await requireRol(...EMPLEADOS);
  const cliente = enteroPositivo(uno(sp.cliente));
  const filas = rangoFilas(b);

  let consulta = supabase
    .from("servicios")
    .select(
      "id, estado, created_at, sedes(nombre), facturas!inner(numero, solicitudes!inner(id, cliente_id, clientes(nombre))), servicio_visitas(fecha)",
      { count: "exact" },
    )
    .order("id", { ascending: false })
    .range(filas.desde, filas.hasta);

  if (estado) consulta = consulta.eq("estado", estado);
  if (cliente) consulta = consulta.eq("facturas.solicitudes.cliente_id", cliente);
  if (b.desde) consulta = consulta.gte("created_at", inicioDia(b.desde));
  if (b.hasta) consulta = consulta.lte("created_at", finDia(b.hasta));
  if (/^\d+$/.test(b.q)) consulta = consulta.eq("id", Number(b.q));

  const [{ data: servicios, count, error }, { data: clientes }] = await Promise.all([
    consulta,
    supabase.from("clientes").select("id, nombre").order("nombre"),
  ]);

  const href = (n: number) => hrefLista(RUTA, b, { estado, cliente }, n);
  if (error?.code === "PGRST103") redirect(href(1));
  if (error) {
    console.error("[servicios/lista]", error.message);
    throw new Error("No se pudieron cargar los servicios.");
  }

  const total = count ?? 0;
  const conFiltros = hayFiltrosDe(b, [estado, cliente]);

  const columnas: Columna<any>[] = [
    { titulo: "Servicio", clase: "whitespace-nowrap font-medium", celda: (s) => `#${s.id}` },
    {
      titulo: "Cliente / Sede",
      celda: (s) => (
        <>
          <span className="block font-medium">{s.facturas?.solicitudes?.clientes?.nombre}</span>
          <span className="text-xs text-muted-foreground">{s.sedes?.nombre}</span>
        </>
      ),
    },
    {
      titulo: "Factura",
      desde: "md",
      clase: "whitespace-nowrap",
      celda: (s) => `${s.facturas?.numero ?? "—"} · Sol. #${s.facturas?.solicitudes?.id}`,
    },
    {
      titulo: "Visitas",
      desde: "sm",
      clase: "whitespace-nowrap",
      celda: (s) => {
        const fechas = (s.servicio_visitas ?? []).map((v: any) => v.fecha).sort();
        return fechas.length ? `${fechas.length} · última ${fechaCorta(fechas[fechas.length - 1])}` : "Sin visitas";
      },
    },
    { titulo: "Estado", celda: (s) => <EstadoServicioBadge estado={s.estado} /> },
    {
      titulo: "Acciones",
      soloLector: true,
      derecha: true,
      celda: (s) => (
        <Acciones>
          <AccionIcono href={`${RUTA}/${s.id}`} titulo={`Ver servicio #${s.id}`} icono={Eye} />
        </Acciones>
      ),
    },
  ];

  return (
    <>
      <ContentHeader
        titulo="Servicios"
        subtitulo="Para iniciar un servicio, emite la factura de la solicitud y usa el botón «Iniciar servicio»."
        migas={[{ texto: "Servicios" }]}
      />

      <FiltrosLista
        q={{ valor: b.q, placeholder: "N.º de servicio" }}
        selects={[
          {
            nombre: "estado",
            etiqueta: "Estado",
            valor: estado,
            opciones: Object.entries(ESTADOS_SERVICIO).map(([valor, e]) => ({ valor, texto: e.texto })),
          },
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
          filas={servicios ?? []}
          clave={(s: any) => s.id}
          vacio={mensajeVacio("servicios", b, conFiltros)}
        />
        <Paginacion pagina={b.pagina} totalPaginas={Math.max(1, Math.ceil(total / b.por))} total={total} tamano={b.por} hrefDe={href} />
      </div>
    </>
  );
}

export default function ServiciosPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Lista searchParams={searchParams} />
    </Suspense>
  );
}
