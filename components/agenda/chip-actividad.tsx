import { cn } from "@/lib/utils";
import { TIPOS, horaCorta } from "@/lib/agenda/constantes";
import type { EventoAgenda } from "@/lib/agenda/tipos";

/** Etiqueta compacta de un evento dentro de la celda de un día. */
export function ChipActividad({ evento }: { evento: EventoAgenda }) {
  return (
    <span
      className={cn(
        "block truncate rounded px-1.5 py-0.5 text-[11px] leading-tight",
        TIPOS[evento.tipo].chip,
        evento.estado === "cancelada" && "line-through opacity-60",
        evento.mio && "ring-2 ring-foreground",
      )}
      title={`${evento.titulo}${evento.horaInicio ? ` · ${horaCorta(evento.horaInicio)}` : ""}`}
    >
      {evento.horaInicio && <span className="font-semibold">{horaCorta(evento.horaInicio)} </span>}
      {evento.titulo}
    </span>
  );
}
