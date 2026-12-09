import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = {
  pagina: number;
  totalPaginas: number;
  total: number;
  tamano: number;
  hrefDe: (pagina: number) => string;
};

const base = "inline-flex h-8 min-w-8 items-center justify-center rounded border px-2 text-sm";

export function Paginacion({ pagina, totalPaginas, total, tamano, hrefDe }: Props) {
  if (total === 0) return null;

  const desde = (pagina - 1) * tamano + 1;
  const hasta = Math.min(pagina * tamano, total);

  const inicio = Math.max(1, Math.min(pagina - 2, totalPaginas - 4));
  const fin = Math.min(totalPaginas, inicio + 4);
  const numeros = Array.from({ length: fin - inicio + 1 }, (_, i) => inicio + i);

  return (
    <nav
      aria-label="Paginación"
      className="flex flex-col items-center justify-between gap-3 text-sm sm:flex-row"
    >
      <p className="text-muted-foreground">
        Mostrando {desde}–{hasta} de {total}
      </p>

      {totalPaginas > 1 && (
        <ul className="flex items-center gap-1">
          <li>
            {pagina > 1 ? (
              <Link href={hrefDe(pagina - 1)} className={cn(base, "bg-card hover:bg-accent")} aria-label="Página anterior">
                <ChevronLeft className="h-4 w-4" />
              </Link>
            ) : (
              <span className={cn(base, "cursor-not-allowed opacity-40")} aria-hidden>
                <ChevronLeft className="h-4 w-4" />
              </span>
            )}
          </li>

          {inicio > 1 && (
            <>
              <li>
                <Link href={hrefDe(1)} className={cn(base, "bg-card hover:bg-accent")}>1</Link>
              </li>
              {inicio > 2 && <li className="px-1 text-muted-foreground">…</li>}
            </>
          )}

          {numeros.map((n) => (
            <li key={n}>
              {n === pagina ? (
                <span aria-current="page" className={cn(base, "border-primary bg-primary text-primary-foreground")}>
                  {n}
                </span>
              ) : (
                <Link href={hrefDe(n)} className={cn(base, "bg-card hover:bg-accent")}>{n}</Link>
              )}
            </li>
          ))}

          {fin < totalPaginas && (
            <>
              {fin < totalPaginas - 1 && <li className="px-1 text-muted-foreground">…</li>}
              <li>
                <Link href={hrefDe(totalPaginas)} className={cn(base, "bg-card hover:bg-accent")}>{totalPaginas}</Link>
              </li>
            </>
          )}

          <li>
            {pagina < totalPaginas ? (
              <Link href={hrefDe(pagina + 1)} className={cn(base, "bg-card hover:bg-accent")} aria-label="Página siguiente">
                <ChevronRight className="h-4 w-4" />
              </Link>
            ) : (
              <span className={cn(base, "cursor-not-allowed opacity-40")} aria-hidden>
                <ChevronRight className="h-4 w-4" />
              </span>
            )}
          </li>
        </ul>
      )}
    </nav>
  );
}
