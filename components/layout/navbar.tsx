"use client";

import { Menu } from "lucide-react";
import { LogoutButton } from "@/components/logout-button";

type Props = {
  nombre: string;
  rol: string;
  onToggleColapso: () => void;
  onAbrirMovil: () => void;
};

export function Navbar({ nombre, rol, onToggleColapso, onAbrirMovil }: Props) {
  return (
    <header className="sticky top-0 z-20 flex h-14 print:hidden items-center justify-between border-b bg-navbar px-4">
      <div>
        <button
          onClick={onAbrirMovil}
          className="rounded p-2 text-secondary hover:bg-accent lg:hidden"
          aria-label="Abrir menú"
        >
          <Menu className="h-5 w-5" />
        </button>
        <button
          onClick={onToggleColapso}
          className="hidden rounded p-2 text-secondary hover:bg-accent lg:inline-flex"
          aria-label="Contraer o expandir menú"
        >
          <Menu className="h-5 w-5" />
        </button>
      </div>

      <div className="flex items-center gap-3 text-sm">
        <div className="hidden text-right sm:block">
          <p className="font-medium leading-tight">{nombre}</p>
          <p className="text-xs capitalize text-muted-foreground">{rol}</p>
        </div>
        <LogoutButton />
      </div>
    </header>
  );
}
