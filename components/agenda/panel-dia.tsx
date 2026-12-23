import Link from "next/link";
import { Check, ClipboardCheck, Eye, Moon, Pencil, Plus, Sun, Trash2, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { EQUIPOS, ESTADOS_AGENDA, TIPOS, fechaLarga, rangoHorario } from "@/lib/agenda/constantes";
import { diaSemana } from "@/lib/agenda/fechas";
import type { EventoAgenda } from "@/lib/agenda/tipos";
import { cambiarEstadoAgenda } from "@/app/(app)/agenda/acciones";
import { AccionBoton } from "@/components/layout/accion-boton";
import { AccionIcono, Acciones } from "@/components/layout/accion-icono";
import { Card } from "@/components/layout/card";

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Lista completa del día seleccionado, ordenada por hora. */
export function PanelDia({
  fecha,
  eventos,
  esEmpleado,
  gestor,
}: {
  fecha: string;
  eventos: EventoAgenda[];
  esEmpleado: boolean;
  gestor: boolean;
}) {
  const dia = diaSemana(fecha);

  return (
    <Card
      titulo={capital(fechaLarga(fecha, dia))}
      acciones={
        gestor && (
          <Link
            href={`/agenda/nueva?fecha=${fecha}`}
            className="inline-flex cursor-pointer items-center gap-1 rounded bg-primary px-3 py-1.5 text-sm text-primary-foreground hover:opacity-90"
          >
            <Plus className="h-4 w-4" /> Agregar
          </Link>
        )
      }
    >
      {dia === 0 && <p className="mb-3 text-xs text-muted-foreground">Domingo: cerrado.</p>}

      {!eventos.length ? (
        <p className="text-sm text-muted-foreground">No hay eventos este día.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {eventos.map((e) => {
            const estado = ESTADOS_AGENDA[e.estado];
            return (
              <li
                key={e.clave}
                className={cn("flex gap-3 rounded border p-3 text-sm", e.mio && "border-primary bg-primary/5")}
              >
                <span className={cn("mt-1 h-3 w-3 shrink-0 rounded-full", TIPOS[e.tipo].punto)} aria-hidden />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className={cn("font-medium", e.estado === "cancelada" && "line-through opacity-70")}>{e.titulo}</p>
                      {e.subtitulo && <p className="text-xs text-muted-foreground">{e.subtitulo}</p>}
                    </div>
                    <span className={cn("whitespace-nowrap rounded px-2 py-1 text-xs font-medium", estado.color)}>
                      {estado.texto}
                    </span>
                  </div>

                  <p className="text-xs text-muted-foreground">
                    {TIPOS[e.tipo].texto} · {rangoHorario(e.horaInicio, e.horaFin)}
                    {e.turno && (
                      <span className="ml-1 inline-flex items-center gap-0.5 align-middle">
                        {e.turno === "noche" ? <Moon className="h-3 w-3" aria-hidden /> : <Sun className="h-3 w-3" aria-hidden />}
                        {e.turno === "noche" ? "Noche" : "Día"}
                      </span>
                    )}
                    {e.equipo && ` · ${EQUIPOS[e.equipo]}`}
                  </p>

                  {e.mio && <p className="text-xs font-medium text-primary">Asignado a ti</p>}

                  {!!e.personal.length && (
                    <p className="flex items-start gap-1 text-xs text-muted-foreground">
                      <Users className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
                      {e.personal.join(", ")}
                    </p>
                  )}
                  {e.notas && <p className="text-xs">{e.notas}</p>}
                </div>

                {esEmpleado && (
                  <Acciones>
                    {e.tipo === "checklist" && e.clienteId && e.sedeIds.length > 0 && e.estado !== "cancelada" && (
                      <AccionIcono
                        href={`/checklist/nuevo?sedes=${e.sedeIds.join(",")}`}
                        titulo={`Iniciar el check list de ${e.titulo}`}
                        icono={ClipboardCheck}
                      />
                    )}
                    {e.tipo === "solicitud" && e.solicitudId && (
                      <AccionIcono href={`/solicitudes/${e.solicitudId}`} titulo={`Ver la solicitud #${e.solicitudId}`} icono={Eye} />
                    )}
                    {e.servicioId && (
                      <AccionIcono href={`/servicios/${e.servicioId}`} titulo={`Ver el servicio de ${e.titulo}`} icono={Eye} />
                    )}
                    {gestor && (
                      <>
                        <AccionIcono href={`/agenda/${e.origen}/${e.id}/editar`} titulo={`Editar ${e.titulo}`} icono={Pencil} />
                        {e.estado !== "realizada" && e.estado !== "cancelada" && (
                          <form action={cambiarEstadoAgenda}>
                            <input type="hidden" name="origen" value={e.origen} />
                            <input type="hidden" name="id" value={e.id} />
                            <input type="hidden" name="estado" value="realizada" />
                            <input type="hidden" name="d" value={fecha} />
                            <AccionBoton titulo={`Marcar como realizada: ${e.titulo}`} icono={Check} />
                          </form>
                        )}
                        <AccionIcono href={`/agenda/${e.origen}/${e.id}/editar#eliminar`} titulo={`Eliminar ${e.titulo}`} icono={Trash2} />
                      </>
                    )}
                  </Acciones>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
