import Link from "next/link";
import { cn } from "@/lib/utils";
import { DIAS_CORTOS, TIPOS } from "@/lib/agenda/constantes";
import { diaSemana, partes, sumarDias } from "@/lib/agenda/fechas";
import type { EventoAgenda } from "@/lib/agenda/tipos";
import { ChipActividad } from "./chip-actividad";

const MAX_CHIPS = 4;

type Props = {
  mes: number;
  inicio: string;
  semanas: number;
  hoy: string;
  seleccionado: string;
  eventosPorDia: Map<string, EventoAgenda[]>;
  hrefDia: (fecha: string) => string;
};

/** Cuadrícula de lunes a domingo. Cada día es un enlace (funciona sin JavaScript) que selecciona el día. */
export function GrillaMes({ mes, inicio, semanas, hoy, seleccionado, eventosPorDia, hrefDia }: Props) {
  const celdas = Array.from({ length: semanas * 7 }, (_, i) => sumarDias(inicio, i));

  return (
    <div className="overflow-hidden rounded border bg-card shadow-card">
      <div className="grid grid-cols-7 bg-muted text-center text-xs font-semibold">
        {DIAS_CORTOS.map((d) => (
          <div key={d} className="px-1 py-2">
            {d}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {celdas.map((fecha) => {
          const [, m, d] = partes(fecha);
          const dentro = m === mes;
          const domingo = diaSemana(fecha) === 0;
          const eventos = eventosPorDia.get(fecha) ?? [];
          const resto = eventos.length - MAX_CHIPS;

          return (
            <Link
              key={fecha}
              href={hrefDia(fecha)}
              scroll={false}
              aria-label={`${d}/${m}${eventos.length ? `, ${eventos.length} evento${eventos.length === 1 ? "" : "s"}` : ""}${domingo ? ", cerrado" : ""}`}
              aria-current={fecha === hoy ? "date" : undefined}
              className={cn(
                "flex min-h-14 cursor-pointer flex-col gap-1 border-r border-t p-1 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-primary sm:min-h-28 sm:p-1.5",
                !dentro && "text-muted-foreground opacity-60",
                domingo && "bg-muted/50",
                fecha === seleccionado && "bg-accent ring-2 ring-inset ring-primary",
              )}
            >
              <span className="flex items-center justify-between">
                <span
                  className={cn(
                    "flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs font-semibold",
                    fecha === hoy && "bg-primary text-primary-foreground",
                  )}
                >
                  {d}
                </span>
                {domingo && dentro && <span className="hidden text-[10px] text-muted-foreground sm:inline">Cerrado</span>}
              </span>

              <span className="hidden flex-col gap-0.5 sm:flex">
                {eventos.slice(0, MAX_CHIPS).map((e) => (
                  <ChipActividad key={e.clave} evento={e} />
                ))}
                {resto > 0 && <span className="px-1 text-[11px] text-muted-foreground">+{resto} más</span>}
              </span>

              <span className="flex flex-wrap gap-0.5 sm:hidden" aria-hidden>
                {eventos.slice(0, MAX_CHIPS).map((e) => (
                  <span
                    key={e.clave}
                    className={cn("h-1.5 w-1.5 rounded-full", TIPOS[e.tipo].punto, e.estado === "cancelada" && "opacity-40")}
                  />
                ))}
                {resto > 0 && <span className="text-[9px] leading-none text-muted-foreground">+{resto}</span>}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
