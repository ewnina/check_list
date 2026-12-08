"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import type { ItemMenu } from "@/lib/menu";
import { Sidebar } from "./sidebar";
import { Navbar } from "./navbar";

type Props = {
  items: Omit<ItemMenu, "roles">[];
  nombre: string;
  rol: string;
  children: React.ReactNode;
};

export function AppShell({ items, nombre, rol, children }: Props) {
  const [colapsado, setColapsado] = useState(false);
  const [movilAbierto, setMovilAbierto] = useState(false);

  return (
    <div className="min-h-screen bg-background">
      <Sidebar
        items={items}
        colapsado={colapsado}
        movilAbierto={movilAbierto}
        onCerrar={() => setMovilAbierto(false)}
      />

      <div
        className={cn(
          "flex min-h-screen flex-col transition-[margin] duration-200",
          colapsado ? "lg:ml-[72px]" : "lg:ml-[250px]",
          "print:ml-0",
        )}
      >
        <Navbar
          nombre={nombre}
          rol={rol}
          onToggleColapso={() => setColapsado((c) => !c)}
          onAbrirMovil={() => setMovilAbierto(true)}
        />

        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 p-4">{children}</main>

        <footer className="border-t bg-navbar print:hidden px-4 py-3 text-xs text-muted-foreground">
          © {new Date().getFullYear()} Cleanerfumi · Control de plagas
        </footer>
      </div>
    </div>
  );
}
