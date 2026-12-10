import Link from "next/link";
import { cn } from "@/lib/utils";

const PESTANAS = [
  { id: "mes", texto: "Mes", href: "/agenda" },
  { id: "anio", texto: "Año", href: "/agenda/anio" },
  { id: "programaciones", texto: "Programaciones", href: "/agenda/programaciones" },
  { id: "turnos", texto: "Turnos de noche", href: "/agenda/turnos-noche" },
] as const;

export type PestanaAgenda = (typeof PESTANAS)[number]["id"];

export function PestanasAgenda({ activa }: { activa: PestanaAgenda }) {
  return (
    <nav aria-label="Secciones de la agenda" className="flex gap-1 overflow-x-auto border-b">
      {PESTANAS.map((p) => (
        <Link
          key={p.id}
          href={p.href}
          aria-current={p.id === activa ? "page" : undefined}
          className={cn(
            "-mb-px cursor-pointer whitespace-nowrap border-b-2 px-4 py-2 text-sm",
            p.id === activa ? "border-primary font-semibold text-primary" : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          {p.texto}
        </Link>
      ))}
    </nav>
  );
}
