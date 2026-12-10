import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Botón de acción con solo ícono para usar dentro de un <form> (mismo estilo que AccionIcono). */
export function AccionBoton({
  titulo,
  icono: Icono,
  peligro = false,
}: {
  titulo: string;
  icono: LucideIcon;
  peligro?: boolean;
}) {
  return (
    <button
      type="submit"
      title={titulo}
      aria-label={titulo}
      className={cn(
        "inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded",
        peligro ? "text-danger hover:bg-danger/10" : "text-primary hover:bg-primary/10",
      )}
    >
      <Icono className="h-4 w-4" />
    </button>
  );
}
