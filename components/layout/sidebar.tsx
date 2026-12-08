"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ItemMenu } from "@/lib/menu";
import { ICONOS } from "./iconos";
import { Logo } from "./logo";

type Props = {
  items: Omit<ItemMenu, "roles">[];
  colapsado: boolean;
  movilAbierto: boolean;
  onCerrar: () => void;
};

export function Sidebar({ items, colapsado, movilAbierto, onCerrar }: Props) {
  const pathname = usePathname();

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
          "fixed inset-y-0 left-0 z-40 flex w-[250px] print:hidden flex-col bg-sidebar-bg text-sidebar-text transition-all duration-200",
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
          <ul className="flex flex-col gap-1">
            {items.map((item) => {
              const Icono = ICONOS[item.icono];
              const activo = pathname === item.href || pathname.startsWith(`${item.href}/`);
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
        </nav>
      </aside>
    </>
  );
}
