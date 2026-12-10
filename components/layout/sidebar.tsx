"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { GrupoMenu } from "@/lib/menu";
import { ICONOS } from "./iconos";
import { Logo } from "./logo";

type Props = {
  grupos: GrupoMenu[];
  colapsado: boolean;
  movilAbierto: boolean;
  onCerrar: () => void;
};

export function Sidebar({ grupos, colapsado, movilAbierto, onCerrar }: Props) {
  const pathname = usePathname();
  // Solo se resalta la opción más específica (por ejemplo /facturas/mensual y no también /facturas).
  const coinciden = grupos.flatMap((g) => g.items.map((i) => i.href)).filter((h) => pathname === h || pathname.startsWith(`${h}/`));
  const masEspecifica = coinciden.sort((a, b) => b.length - a.length)[0];
  const esActivo = (href: string) => href === masEspecifica;

  const seccionActiva = grupos.find((g) => g.titulo && g.items.some((i) => esActivo(i.href)))?.id ?? null;
  const [abierto, setAbierto] = useState<string | null>(seccionActiva);

  useEffect(() => {
    setAbierto(seccionActiva);
  }, [seccionActiva]);

  return (
    <>
      {movilAbierto && (
        <div
          className="fixed inset-0 z-30 bg-black/50 lg:hidden print:hidden"
          onClick={onCerrar}
          aria-hidden
        />
      )}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-[250px] flex-col bg-sidebar-bg text-sidebar-text transition-all duration-200 print:hidden",
          colapsado ? "lg:w-[72px]" : "lg:w-[250px]",
          movilAbierto ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
        )}
      >
        <div className="flex h-24 items-center justify-between border-b border-sidebar-hover px-3">
          <div className="flex h-20 flex-1 items-center justify-center rounded bg-white p-1">
            <Logo className="max-h-[4.5rem]" />
          </div>
          <button
            onClick={onCerrar}
            className="ml-2 rounded p-1 hover:bg-sidebar-hover lg:hidden"
            aria-label="Cerrar menú"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-2">
          {grupos.map((grupo, indice) => {
            const expandido = !grupo.titulo || abierto === grupo.id;

            return (
              <div key={grupo.id} className={cn(indice > 0 && "mt-2")}>
                {grupo.titulo && (
                  <>
                    <button
                      type="button"
                      onClick={() => setAbierto((actual) => (actual === grupo.id ? null : grupo.id))}
                      aria-expanded={expandido}
                      className={cn(
                        "flex w-full items-center justify-between rounded px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-sidebar-text/60 hover:text-white",
                        colapsado && "lg:hidden",
                      )}
                    >
                      {grupo.titulo}
                      <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", !expandido && "-rotate-90")} />
                    </button>
                    {colapsado && <hr className="mx-2 hidden border-sidebar-hover lg:block" />}
                  </>
                )}

                <ul className={cn("flex flex-col gap-1", !expandido && "hidden", !expandido && colapsado && "lg:flex")}>
                  {grupo.items.map((item) => {
                    const Icono = ICONOS[item.icono];
                    const activo = esActivo(item.href);
                    return (
                      <li key={`${item.href}-${item.titulo}`}>
                        <Link
                          href={item.href}
                          onClick={onCerrar}
                          title={item.titulo}
                          className={cn(
                            "flex items-center gap-3 rounded px-3 py-2 text-sm transition-colors",
                            colapsado && "lg:justify-center lg:px-0",
                            activo
                              ? "bg-primary text-primary-foreground"
                              : "hover:bg-sidebar-hover hover:text-white",
                          )}
                        >
                          <Icono className="h-5 w-5 shrink-0" />
                          <span className={cn(colapsado && "lg:hidden")}>{item.titulo}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>
      </aside>
    </>
  );
}
