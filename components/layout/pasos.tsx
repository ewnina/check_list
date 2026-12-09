import Link from "next/link";
import { Check, Lock } from "lucide-react";
import { cn } from "@/lib/utils";

export type EstadoPaso = "completado" | "actual" | "bloqueado";

export type DatosPaso = { numero: number; titulo: string; estado: EstadoPaso; href: string };

const ETIQUETA: Record<EstadoPaso, { texto: string; color: string }> = {
  completado: { texto: "Completado", color: "bg-success text-success-foreground" },
  actual: { texto: "En curso", color: "bg-primary text-primary-foreground" },
  bloqueado: { texto: "Pendiente", color: "bg-muted text-muted-foreground" },
};

/** Barra horizontal de pasos; cada paso es un enlace (sin JavaScript) que selecciona qué contenido se muestra. */
export function Pasos({ pasos, seleccionado }: { pasos: DatosPaso[]; seleccionado: number }) {
  return (
    <nav aria-label="Progreso de la solicitud" className="rounded bg-card px-2 py-5 shadow-card sm:px-6">
      <ol className="flex">
        {pasos.map((p, i) => {
          const activo = p.numero === seleccionado;
          return (
            <li
              key={p.numero}
              className="relative flex flex-1 flex-col items-center text-center"
              aria-current={activo ? "step" : undefined}
            >
              {i > 0 && (
                <span
                  aria-hidden
                  className={cn(
                    "absolute left-[-50%] right-[50%] top-5 h-0.5 -translate-y-1/2",
                    pasos[i - 1].estado === "completado" ? "bg-success" : "bg-border",
                  )}
                />
              )}

              <Link href={p.href} scroll={false} className="group flex cursor-pointer flex-col items-center gap-1.5 outline-none">
                <span
                  className={cn(
                    "relative z-10 flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold ring-4 ring-card transition-shadow",
                    p.estado === "completado" && "bg-success text-success-foreground",
                    p.estado === "actual" && "bg-primary text-primary-foreground",
                    p.estado === "bloqueado" && "border bg-card text-muted-foreground",
                    activo && "shadow-[0_0_0_3px_hsl(var(--brand))]",
                    "group-hover:shadow-[0_0_0_3px_hsl(var(--brand))] group-focus-visible:shadow-[0_0_0_3px_hsl(var(--brand))]",
                  )}
                >
                  {p.estado === "completado" ? (
                    <Check className="h-5 w-5" aria-hidden />
                  ) : p.estado === "bloqueado" ? (
                    <Lock className="h-4 w-4" aria-hidden />
                  ) : (
                    p.numero
                  )}
                </span>
                <span className={cn("text-sm", activo ? "font-semibold" : "font-medium text-muted-foreground")}>
                  {p.titulo}
                </span>
                <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-medium", ETIQUETA[p.estado].color)}>
                  {ETIQUETA[p.estado].texto}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function PanelPaso({
  numero,
  titulo,
  estado,
  children,
}: {
  numero: number;
  titulo: string;
  estado: EstadoPaso;
  children: React.ReactNode;
}) {
  return (
    <section
      className={cn(
        "rounded bg-card shadow-card",
        estado === "actual" && "border-l-4 border-primary",
        estado === "bloqueado" && "opacity-80",
      )}
    >
      <header className="flex items-center justify-between gap-3 border-b px-4 py-3">
        <h2 className="text-base font-semibold">
          Paso {numero}: {titulo}
        </h2>
        <span className={cn("whitespace-nowrap rounded px-2 py-1 text-xs font-medium", ETIQUETA[estado].color)}>
          {ETIQUETA[estado].texto}
        </span>
      </header>
      <div className="p-4">{children}</div>
    </section>
  );
}
