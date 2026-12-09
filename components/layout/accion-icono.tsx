import Link from "next/link";
import type { LucideIcon } from "lucide-react";

const estilo =
  "inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded text-primary hover:bg-primary/10";

/** Botón de acción con solo ícono (ver, editar, descargar). `externa` usa un <a> normal, por ejemplo para descargas. */
export function AccionIcono({
  href,
  titulo,
  icono: Icono,
  externa = false,
}: {
  href: string;
  titulo: string;
  icono: LucideIcon;
  externa?: boolean;
}) {
  const contenido = <Icono className="h-4 w-4" />;
  return externa ? (
    <a href={href} title={titulo} aria-label={titulo} className={estilo}>
      {contenido}
    </a>
  ) : (
    <Link href={href} title={titulo} aria-label={titulo} className={estilo}>
      {contenido}
    </Link>
  );
}

export function Acciones({ children }: { children: React.ReactNode }) {
  return <div className="flex items-center justify-end gap-1">{children}</div>;
}
