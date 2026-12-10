import { TIPOS } from "@/lib/agenda/constantes";
import type { TipoEvento } from "@/lib/agenda/tipos";

export function LeyendaTipos({ tipos }: { tipos: TipoEvento[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Leyenda de colores">
      {tipos.map((t) => (
        <li key={t} className="flex items-center gap-1.5">
          <span className={`h-2.5 w-2.5 rounded-full ${TIPOS[t].punto}`} aria-hidden />
          {TIPOS[t].texto}
        </li>
      ))}
    </ul>
  );
}
