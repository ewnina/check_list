import { FileSearch } from "lucide-react";

/** Abre el PDF en una pestaña nueva, en el visor del navegador, sin descargarlo. */
export function BotonVistaPrevia({ href, texto = "Vista previa" }: { href: string; texto?: string }) {
  const destino = `${href}${href.includes("?") ? "&" : "?"}ver=1`;
  return (
    <a
      href={destino}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex cursor-pointer items-center gap-1 rounded border bg-card px-3 py-1.5 text-sm hover:bg-accent"
    >
      <FileSearch className="h-4 w-4" /> {texto}
    </a>
  );
}
