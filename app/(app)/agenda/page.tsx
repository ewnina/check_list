import Link from "next/link";
import { Suspense } from "react";
import { Ban, CalendarCheck, CalendarClock, CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { requireSesion } from "@/lib/auth";
import { enteroPositivo, uno, type Params } from "@/lib/listas";
import { EQUIPOS, MESES, TIPOS } from "@/lib/agenda/constantes";
import { cargarEventos, filtrarEventos } from "@/lib/agenda/consultas";
import { aISO, diaSemana, diasEnMes, esFechaValida, inicioSemana, partes, sumarDias } from "@/lib/agenda/fechas";
import type { EventoAgenda, TipoEvento } from "@/lib/agenda/tipos";
import { hrefAgenda } from "@/lib/agenda/url";
import { GrillaMes } from "@/components/agenda/grilla-mes";
import { LeyendaTipos } from "@/components/agenda/leyenda-tipos";
import { PanelDia } from "@/components/agenda/panel-dia";
import { PestanasAgenda } from "@/components/agenda/pestanas-agenda";
import { AvisoError } from "@/components/layout/aviso-error";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";
import { FiltrosLista } from "@/components/layout/filtros-lista";
import { SmallBox } from "@/components/layout/small-box";

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

async function Contenido({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const { supabase, perfil, esEmpleado } = await requireSesion();

  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Santo_Domingo" });
  const dPedido = esFechaValida(uno(sp.d)) ? uno(sp.d) : "";

  const yPedido = Number(uno(sp.y));
  const mPedido = Number(uno(sp.m));
  const [aBase, mBase] = partes(dPedido || hoy);
  const anio = Number.isInteger(yPedido) && yPedido >= 2000 && yPedido <= 2100 ? yPedido : aBase;
  const mes = Number.isInteger(mPedido) && mPedido >= 1 && mPedido <= 12 ? mPedido : yPedido ? 1 : mBase;

  const tipoValido = esEmpleado && (uno(sp.tipo) in TIPOS) ? uno(sp.tipo) : "";
  const equipoValido = esEmpleado && (uno(sp.equipo) in EQUIPOS) ? uno(sp.equipo) : "";
  const clienteFiltro = esEmpleado ? enteroPositivo(uno(sp.cliente)) : null;
  const filtros = { tipo: tipoValido, equipo: equipoValido, cliente: clienteFiltro };
  const conFiltros = !!(tipoValido || equipoValido || clienteFiltro);

  const primero = aISO(anio, mes, 1);
  const inicio = inicioSemana(primero);
  const desfase = (diaSemana(primero) + 6) % 7;
  const semanas = Math.ceil((desfase + diasEnMes(anio, mes)) / 7);
  const fin = sumarDias(inicio, semanas * 7 - 1);

  const hoyEnMes = hoy.startsWith(`${anio}-${String(mes).padStart(2, "0")}`);
  const seleccionado = dPedido || (hoyEnMes ? hoy : primero);

  const [todos, { data: clientes }] = await Promise.all([
    cargarEventos(supabase, inicio, fin, { esEmpleado, perfilId: perfil.id }),
    esEmpleado ? supabase.from("clientes").select("id, nombre").order("nombre") : Promise.resolve({ data: [] }),
  ]);
  const eventos = filtrarEventos(todos, filtros);

  const porDia = new Map<string, EventoAgenda[]>();
  for (const e of eventos) porDia.set(e.fecha, [...(porDia.get(e.fecha) ?? []), e]);

  const prefijo = `${anio}-${String(mes).padStart(2, "0")}-`;
  const delMes = eventos.filter((e) => e.fecha.startsWith(prefijo));
  const cuenta = (...estados: string[]) => delMes.filter((e) => estados.includes(e.estado)).length;

  const base = { tipo: tipoValido, equipo: equipoValido, cliente: clienteFiltro };
  const mesAnterior = mes === 1 ? { y: anio - 1, m: 12 } : { y: anio, m: mes - 1 };
  const mesSiguiente = mes === 12 ? { y: anio + 1, m: 1 } : { y: anio, m: mes + 1 };
  const hrefDia = (fecha: string) => hrefAgenda({ ...base, y: anio, m: mes, d: fecha });
  const titulo = esEmpleado ? "Agenda" : "Mi calendario";

  const tiposLeyenda: TipoEvento[] = esEmpleado ? ["visita", "reunion", "capacitacion", "mantenimiento", "checklist", "solicitud", "otro"] : ["visita"];

  const error = uno(sp.error);
  const aviso = uno(sp.aviso);
  const gestor = perfil.rol === "admin" || perfil.rol === "supervisor";

  return (
    <>
      <ContentHeader
        titulo={titulo}
        subtitulo={
          esEmpleado
            ? "Visitas de servicio y actividades internas."
            : "Visitas de servicio programadas y realizadas en tu empresa."
        }
        migas={[{ texto: titulo }]}
      />

      {esEmpleado && <PestanasAgenda activa="mes" />}

      <AvisoError mensaje={error} />
      {aviso && <p className="rounded border border-warning bg-warning/10 p-3 text-sm">Guardado. {aviso}</p>}

      {esEmpleado && (
        <FiltrosLista
          ocultos={{ y: String(anio), m: String(mes), ...(dPedido ? { d: dPedido } : {}) }}
          selects={[
            {
              nombre: "tipo",
              etiqueta: "Tipo",
              valor: tipoValido,
              opciones: (Object.keys(TIPOS) as TipoEvento[]).map((t) => ({ valor: t, texto: TIPOS[t].texto })),
            },
            {
              nombre: "equipo",
              etiqueta: "Equipo",
              valor: equipoValido,
              opciones: Object.entries(EQUIPOS).map(([valor, texto]) => ({ valor, texto })),
            },
            {
              nombre: "cliente",
              etiqueta: "Cliente",
              valor: clienteFiltro ?? "",
              opciones: (clientes ?? []).map((c: any) => ({ valor: c.id, texto: c.nombre })),
            },
          ]}
          hayFiltros={conFiltros}
          limpiarHref={hrefAgenda({ y: anio, m: mes, d: dPedido })}
        />
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <SmallBox valor={delMes.length} titulo="Eventos del mes" icono={CalendarDays} color="primary" />
        <SmallBox valor={cuenta("realizada")} titulo="Realizados" icono={CalendarCheck} color="success" />
        <SmallBox valor={cuenta("programada")} titulo="Programados pendientes" icono={CalendarClock} color="warning" />
        <SmallBox valor={cuenta("cancelada", "reprogramada")} titulo="Cancelados / reprogramados" icono={Ban} color="danger" />
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex flex-col gap-3">
          <nav aria-label="Mes" className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <Link
                href={hrefAgenda({ ...base, ...mesAnterior })}
                aria-label="Mes anterior"
                title="Mes anterior"
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded border bg-card hover:bg-accent"
              >
                <ChevronLeft className="h-4 w-4" />
              </Link>
              <Link
                href={hrefAgenda({ ...base, ...mesSiguiente })}
                aria-label="Mes siguiente"
                title="Mes siguiente"
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded border bg-card hover:bg-accent"
              >
                <ChevronRight className="h-4 w-4" />
              </Link>
              <Link
                href={hrefAgenda(base)}
                className="ml-1 cursor-pointer rounded border bg-card px-3 py-1.5 text-sm hover:bg-accent"
              >
                Hoy
              </Link>
            </div>
            <h2 className="text-lg font-semibold">
              {capital(MESES[mes - 1])} de {anio}
            </h2>
          </nav>

          <GrillaMes
            mes={mes}
            inicio={inicio}
            semanas={semanas}
            hoy={hoy}
            seleccionado={seleccionado}
            eventosPorDia={Object.fromEntries(porDia)}
            hrefs={Object.fromEntries(Array.from({ length: semanas * 7 }, (_, i) => sumarDias(inicio, i)).map((f) => [f, hrefDia(f)]))}
            puedeMover={gestor}
          />
          <LeyendaTipos tipos={tiposLeyenda} />
        </div>

        <PanelDia fecha={seleccionado} eventos={porDia.get(seleccionado) ?? []} esEmpleado={esEmpleado} gestor={gestor} />
      </div>

      {!esEmpleado && !todos.length && (
        <Card>
          <p className="text-sm text-muted-foreground">Todavía no hay visitas programadas para tu empresa en este mes.</p>
        </Card>
      )}
    </>
  );
}

export default function AgendaPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}
