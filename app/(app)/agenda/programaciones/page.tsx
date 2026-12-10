import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CalendarPlus, Pause, Pencil, Play } from "lucide-react";
import { requireRol, EMPLEADOS } from "@/lib/auth";
import { fechaCorta } from "@/lib/fumi";
import { hayFiltros as hayFiltrosDe, hrefLista, leerBase, mensajeVacio, rangoFilas, uno, type Params } from "@/lib/listas";
import { EQUIPOS, rangoHorario } from "@/lib/agenda/constantes";
import { sumarDias } from "@/lib/agenda/fechas";
import { describirRegla } from "@/lib/agenda/recurrencia";
import { hoyISO, reglaGuardada } from "@/lib/agenda/servidor";
import { PestanasAgenda } from "@/components/agenda/pestanas-agenda";
import { AccionBoton } from "@/components/layout/accion-boton";
import { AccionIcono, Acciones } from "@/components/layout/accion-icono";
import { AvisoError } from "@/components/layout/aviso-error";
import { ContentHeader } from "@/components/layout/content-header";
import { FiltrosLista } from "@/components/layout/filtros-lista";
import { Paginacion } from "@/components/layout/paginacion";
import { TablaDatos, type Columna } from "@/components/layout/tabla";
import { extenderProgramacion, pausarProgramacion, reactivarProgramacion } from "../acciones";

const RUTA = "/agenda/programaciones";

async function Lista({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const b = leerBase(sp);
  const estado = ["activa", "pausada"].includes(uno(sp.estado)) ? uno(sp.estado) : "";
  const { supabase, perfil } = await requireRol(...EMPLEADOS);
  const gestor = perfil.rol === "admin" || perfil.rol === "supervisor";
  const filas = rangoFilas(b);
  const hoy = hoyISO();

  let consulta = supabase
    .from("programaciones")
    .select(
      "id, servicio_id, contrato_id, sede_id, regla, hora_inicio, hora_fin, equipo, vigente_desde, vigente_hasta, generada_hasta, activa, servicios(id, estado, sedes(nombre), clientes(nombre)), contratos(nombre, clientes(nombre)), sedes(nombre)",
      { count: "exact" },
    )
    .order("id", { ascending: false })
    .range(filas.desde, filas.hasta);
  if (estado) consulta = consulta.eq("activa", estado === "activa");

  const { data, count, error } = await consulta;
  const href = (n: number) => hrefLista(RUTA, b, { estado }, n);
  if (error?.code === "PGRST103") redirect(href(1));
  if (error) {
    console.error("[agenda/programaciones]", error.message);
    throw new Error("No se pudieron cargar las programaciones.");
  }

  const programaciones = (data ?? []) as any[];
  const detalle = new Map<number, { proxima: any; cualquiera: any }>();
  await Promise.all(
    programaciones.map(async (p) => {
      const [proxima, cualquiera] = await Promise.all([
        supabase
          .from("servicio_visitas")
          .select("id, fecha")
          .eq("programacion_id", p.id)
          .eq("estado", "programada")
          .gte("fecha", hoy)
          .order("fecha")
          .limit(1)
          .maybeSingle(),
        supabase.from("servicio_visitas").select("id").eq("programacion_id", p.id).order("fecha", { ascending: false }).limit(1).maybeSingle(),
      ]);
      detalle.set(p.id, { proxima: proxima.data, cualquiera: cualquiera.data });
    }),
  );

  const total = count ?? 0;
  const conFiltros = hayFiltrosDe(b, [estado]);
  const limiteAviso = sumarDias(hoy, 60);

  const columnas: Columna<any>[] = [
    {
      titulo: "Cliente / Sede",
      celda: (p) => (
        <>
          <span className="block font-medium">{p.servicios?.clientes?.nombre ?? p.contratos?.clientes?.nombre ?? "—"}</span>
          <span className="text-xs text-muted-foreground">
            {p.servicio_id
              ? `${p.servicios?.sedes?.nombre ?? ""} · servicio #${p.servicio_id}`
              : `Contrato ${p.contratos?.nombre ?? ""} · ${p.sedes?.nombre ?? "todas las sedes"}`}
          </span>
        </>
      ),
    },
    {
      titulo: "Patrón",
      celda: (p) => {
        const regla = reglaGuardada(p.regla);
        return (
          <>
            <span className="block">{regla ? describirRegla(regla) : "—"}</span>
            <span className="text-xs text-muted-foreground">
              {rangoHorario(p.hora_inicio, p.hora_fin)} · {EQUIPOS[p.equipo as keyof typeof EQUIPOS]}
            </span>
          </>
        );
      },
    },
    {
      titulo: "Vigencia",
      desde: "md",
      clase: "whitespace-nowrap",
      celda: (p) => (
        <>
          {fechaCorta(p.vigente_desde)} al {p.vigente_hasta ? fechaCorta(p.vigente_hasta) : "sin fin"}
          <span className="block text-xs text-muted-foreground">Generada hasta {fechaCorta(p.generada_hasta)}</span>
        </>
      ),
    },
    {
      titulo: "Próxima",
      desde: "sm",
      clase: "whitespace-nowrap",
      celda: (p) => (detalle.get(p.id)?.proxima ? fechaCorta(detalle.get(p.id)!.proxima.fecha) : "—"),
    },
    {
      titulo: "Estado",
      celda: (p) => {
        const porExtender = p.activa && !p.vigente_hasta && p.generada_hasta && p.generada_hasta < limiteAviso;
        return (
          <span className="flex flex-col items-start gap-1">
            <span
              className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium ${p.activa ? "bg-success text-success-foreground" : "bg-muted text-foreground"}`}
            >
              {p.activa ? "Activa" : "Pausada"}
            </span>
            {porExtender && (
              <span className="whitespace-nowrap rounded bg-warning px-2 py-1 text-xs font-medium text-warning-foreground">
                Por extender
              </span>
            )}
          </span>
        );
      },
    },
    ...(gestor
      ? [
          {
            titulo: "Acciones",
            soloLector: true,
            derecha: true,
            celda: (p: any) => {
              const d = detalle.get(p.id);
              const visitaId = d?.proxima?.id ?? d?.cualquiera?.id;
              return (
                <Acciones>
                  {visitaId && <AccionIcono href={`/agenda/visita/${visitaId}/editar`} titulo="Editar la programación" icono={Pencil} />}
                  <form action={p.activa ? pausarProgramacion : reactivarProgramacion}>
                    <input type="hidden" name="programacion_id" value={p.id} />
                    <AccionBoton titulo={p.activa ? "Pausar y cancelar las visitas futuras" : "Reactivar y generar las visitas"} icono={p.activa ? Pause : Play} />
                  </form>
                  {p.activa && (!p.vigente_hasta || (p.generada_hasta ?? "") < p.vigente_hasta) && (
                    <form action={extenderProgramacion}>
                      <input type="hidden" name="programacion_id" value={p.id} />
                      <AccionBoton titulo="Extender 12 meses" icono={CalendarPlus} />
                    </form>
                  )}
                </Acciones>
              );
            },
          } as Columna<any>,
        ]
      : []),
  ];

  return (
    <>
      <ContentHeader
        titulo="Agenda"
        subtitulo="Programaciones de visitas que se repiten."
        migas={[{ texto: "Agenda", href: "/agenda" }, { texto: "Programaciones" }]}
      />
      <PestanasAgenda activa="programaciones" />
      <AvisoError mensaje={uno(sp.error)} />

      <FiltrosLista
        selects={[
          {
            nombre: "estado",
            etiqueta: "Estado",
            valor: estado,
            opciones: [
              { valor: "activa", texto: "Activas" },
              { valor: "pausada", texto: "Pausadas" },
            ],
          },
        ]}
        por={b.por}
        hayFiltros={conFiltros}
        limpiarHref={RUTA}
      />

      <div className="flex flex-col gap-3">
        <TablaDatos
          columnas={columnas}
          filas={programaciones}
          clave={(p: any) => p.id}
          vacio={mensajeVacio("programaciones", b, conFiltros)}
          minAncho="44rem"
        />
        <Paginacion pagina={b.pagina} totalPaginas={Math.max(1, Math.ceil(total / b.por))} total={total} tamano={b.por} hrefDe={href} />
      </div>
    </>
  );
}

export default function ProgramacionesPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Lista searchParams={searchParams} />
    </Suspense>
  );
}
