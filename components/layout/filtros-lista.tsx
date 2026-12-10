import Link from "next/link";
import { Search } from "lucide-react";
import { TAMANOS } from "@/lib/listas";
import { Card } from "./card";

const campo = "border rounded px-3 py-2 bg-card w-full";

type Opcion = { valor: string | number; texto: string };

type Props = {
  /** Parámetros que deben conservarse al filtrar (por ejemplo, la sección seleccionada). */
  ocultos?: Record<string, string>;
  q?: { valor: string; placeholder: string };
  selects?: { nombre: string; etiqueta: string; valor: string | number; opciones: Opcion[] }[];
  fechas?: { desde: string; hasta: string };
  por?: number;
  hayFiltros: boolean;
  limpiarHref: string;
};

/** Formulario de filtros por GET (funciona sin JavaScript); al enviarlo se reinicia la paginación. */
export function FiltrosLista({ q, selects = [], fechas, por, hayFiltros, limpiarHref, ocultos = {} }: Props) {
  return (
    <Card>
      <form method="get" className="flex flex-wrap items-end gap-3 text-sm">
        {Object.entries(ocultos).map(([nombre, valor]) => (
          <input key={nombre} type="hidden" name={nombre} value={valor} />
        ))}
        {q && (
          <label className="flex min-w-48 flex-[2] flex-col gap-1">
            Buscar
            <span className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <input type="search" name="q" defaultValue={q.valor} placeholder={q.placeholder} className={`${campo} pl-8`} />
            </span>
          </label>
        )}

        {selects.map((s) => (
          <label key={s.nombre} className="flex min-w-36 flex-1 flex-col gap-1">
            {s.etiqueta}
            <select name={s.nombre} defaultValue={s.valor} className={campo}>
              <option value="">Todos</option>
              {s.opciones.map((o) => (
                <option key={o.valor} value={o.valor}>{o.texto}</option>
              ))}
            </select>
          </label>
        ))}

        {fechas && (
          <>
            <label className="flex min-w-36 flex-1 flex-col gap-1">
              Desde
              <input type="date" name="desde" defaultValue={fechas.desde} className={campo} />
            </label>
            <label className="flex min-w-36 flex-1 flex-col gap-1">
              Hasta
              <input type="date" name="hasta" defaultValue={fechas.hasta} className={campo} />
            </label>
          </>
        )}

        {por !== undefined && (
          <label className="flex w-24 flex-col gap-1">
            Por página
            <select name="por" defaultValue={por} className={campo}>
              {TAMANOS.map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </label>
        )}

        <div className="flex gap-2">
          <button className="cursor-pointer rounded bg-primary px-4 py-2 text-primary-foreground hover:opacity-90">
            Filtrar
          </button>
          {hayFiltros && (
            <Link href={limpiarHref} className="cursor-pointer rounded border bg-card px-4 py-2 hover:bg-accent">
              Limpiar
            </Link>
          )}
        </div>
      </form>
    </Card>
  );
}
