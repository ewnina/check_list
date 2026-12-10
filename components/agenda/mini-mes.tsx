import Link from "next/link";
import { cn } from "@/lib/utils";
import { DIAS_CORTOS, MESES, TIPOS } from "@/lib/agenda/constantes";
import { aISO, diaSemana, diasEnMes, inicioSemana, sumarDias } from "@/lib/agenda/fechas";
import type { EventoAgenda, TipoEvento } from "@/lib/agenda/tipos";

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

type Props = {
  anio: number;
  mes: number;
  hoy: string;
  eventosPorDia: Map<string, EventoAgenda[]>;
  total: number;
  hrefMes: string;
  hrefDia: (fecha: string) => string;
};

/** Mes en miniatura con puntos de color por tipo; el título lleva a la vista mensual. */
export function MiniMes({ anio, mes, hoy, eventosPorDia, total, hrefMes, hrefDia }: Props) {
  const primero = aISO(anio, mes, 1);
  const inicio = inicioSemana(primero);
  const desfase = (diaSemana(primero) + 6) % 7;
  const semanas = Math.ceil((desfase + diasEnMes(anio, mes)) / 7);

  return (
    <section className="rounded bg-card p-3 shadow-card">
      <Link href={hrefMes} className="mb-2 flex cursor-pointer items-baseline justify-between gap-2 hover:text-primary">
        <h2 className="font-semibold">{capital(MESES[mes - 1])}</h2>
        <span className="text-xs text-muted-foreground">
          {total} evento{total === 1 ? "" : "s"}
        </span>
      </Link>

      <div className="grid grid-cols-7 text-center text-[10px] text-muted-foreground">
        {DIAS_CORTOS.map((d) => (
          <span key={d}>{d.charAt(0)}</span>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {Array.from({ length: semanas * 7 }, (_, i) => {
          const fecha = sumarDias(inicio, i);
          const dentro = Number(fecha.slice(5, 7)) === mes;
          if (!dentro) return <span key={fecha} />;
          const eventos = eventosPorDia.get(fecha) ?? [];
          const tipos = [...new Set(eventos.map((e) => e.tipo))].slice(0, 3) as TipoEvento[];

          return (
            <Link
              key={fecha}
              href={hrefDia(fecha)}
              title={eventos.length ? `${eventos.length} evento${eventos.length === 1 ? "" : "s"}` : undefined}
              aria-label={`${Number(fecha.slice(8))} de ${MESES[mes - 1]}${eventos.length ? `, ${eventos.length} eventos` : ""}`}
              className="flex min-h-8 cursor-pointer flex-col items-center rounded py-0.5 text-xs hover:bg-accent"
            >
              <span
                className={cn(
                  "flex h-5 w-5 items-center justify-center rounded-full",
                  fecha === hoy && "bg-primary font-semibold text-primary-foreground",
                  diaSemana(fecha) === 0 && fecha !== hoy && "text-muted-foreground",
                )}
              >
                {Number(fecha.slice(8))}
              </span>
              <span className="flex h-1.5 gap-0.5" aria-hidden>
                {tipos.map((t) => (
                  <span key={t} className={cn("h-1.5 w-1.5 rounded-full", TIPOS[t].punto)} />
                ))}
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
