import { cn } from "@/lib/utils";

const OCULTA = {
  sm: "hidden sm:table-cell",
  md: "hidden md:table-cell",
  lg: "hidden lg:table-cell",
} as const;

export type Columna<T> = {
  titulo: string;
  /** Desde qué ancho de pantalla se muestra (por defecto, siempre). */
  desde?: keyof typeof OCULTA;
  derecha?: boolean;
  /** Encabezado solo para lectores de pantalla (columnas de acciones). */
  soloLector?: boolean;
  clase?: string;
  celda: (fila: T) => React.ReactNode;
};

/** Tabla con encabezado de marca y filas alternadas. */
export function TablaDatos<T>({
  columnas,
  filas,
  clave,
  vacio,
  minAncho = "34rem",
}: {
  columnas: Columna<T>[];
  filas: T[];
  clave: (fila: T) => string | number;
  vacio: string;
  minAncho?: string;
}) {
  return (
    <div className="overflow-x-auto rounded bg-card shadow-card">
      <table className="w-full text-left text-sm" style={{ minWidth: minAncho }}>
        <thead className="bg-brand text-brand-foreground">
          <tr>
            {columnas.map((c) => (
              <th
                key={c.titulo}
                className={cn("px-3 py-2.5 font-semibold", c.derecha && "text-right", c.desde && OCULTA[c.desde])}
              >
                {c.soloLector ? <span className="sr-only">{c.titulo}</span> : c.titulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((fila) => (
            <tr key={clave(fila)} className="border-b align-middle last:border-0 odd:bg-card even:bg-muted/60 hover:bg-accent">
              {columnas.map((c) => (
                <td
                  key={c.titulo}
                  className={cn("px-3 py-2.5", c.derecha && "text-right", c.desde && OCULTA[c.desde], c.clase)}
                >
                  {c.celda(fila)}
                </td>
              ))}
            </tr>
          ))}
          {!filas.length && (
            <tr>
              <td colSpan={columnas.length} className="px-3 py-8 text-center text-muted-foreground">
                {vacio}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
