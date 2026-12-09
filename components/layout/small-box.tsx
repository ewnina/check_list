import Link from "next/link";
import { ArrowRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const COLORES = {
  primary: "bg-primary text-primary-foreground",
  secondary: "bg-secondary text-secondary-foreground",
  success: "bg-success text-success-foreground",
  info: "bg-info text-info-foreground",
  warning: "bg-warning text-warning-foreground",
  danger: "bg-danger text-danger-foreground",
} as const;

export function SmallBox({
  valor,
  titulo,
  icono: Icono,
  color,
  href,
  activo = false,
}: {
  valor: number | string;
  titulo: string;
  icono: LucideIcon;
  color: keyof typeof COLORES;
  href?: string;
  /** Resalta la tarjeta (por ejemplo, la sección seleccionada). */
  activo?: boolean;
}) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded shadow-card",
        COLORES[color],
        activo && "ring-2 ring-foreground ring-offset-2 ring-offset-background",
      )}
    >
      <div className="p-4">
        <p className="text-3xl font-bold">{valor}</p>
        <p className="text-sm">{titulo}</p>
      </div>
      <Icono className="absolute right-3 top-3 h-14 w-14 opacity-20" aria-hidden />
      {href && (
        <Link
          href={href}
          aria-current={activo ? "page" : undefined}
          className="flex cursor-pointer items-center justify-center gap-1 bg-black/10 py-1 text-xs hover:bg-black/20"
        >
          {activo ? "Viendo" : "Más info"} <ArrowRight className="h-3 w-3" />
        </Link>
      )}
    </div>
  );
}
