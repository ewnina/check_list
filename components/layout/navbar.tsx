"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, LogOut, Menu, UserRound, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type Props = {
  nombre: string;
  rol: string;
  onToggleColapso: () => void;
  onAbrirMovil: () => void;
};

function iniciales(nombre: string) {
  const letras = nombre
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
  return letras || "U";
}

export function Navbar({ nombre, rol, onToggleColapso, onAbrirMovil }: Props) {
  const router = useRouter();

  async function cerrarSesion() {
    await createClient().auth.signOut();
    router.push("/auth/login");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b bg-navbar px-4 print:hidden">
      <div>
        <button
          onClick={onAbrirMovil}
          className="cursor-pointer rounded p-2 text-secondary hover:bg-accent lg:hidden"
          aria-label="Abrir menú"
        >
          <Menu className="h-5 w-5" />
        </button>
        <button
          onClick={onToggleColapso}
          className="hidden cursor-pointer rounded p-2 text-secondary hover:bg-accent lg:inline-flex"
          aria-label="Contraer o expandir menú"
        >
          <Menu className="h-5 w-5" />
        </button>
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Menú de usuario"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-xs font-bold text-brand-foreground">
              {iniciales(nombre)}
            </span>
            <span className="hidden max-w-40 text-left sm:block">
              <span className="block truncate font-medium leading-tight">{nombre}</span>
              <span className="block text-xs capitalize leading-tight text-muted-foreground">{rol}</span>
            </span>
            <ChevronDown className="h-4 w-4 text-muted-foreground" />
          </button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel className="font-normal">
            <span className="block truncate font-medium">{nombre}</span>
            <span className="block text-xs capitalize text-muted-foreground">{rol}</span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />

          <DropdownMenuItem asChild className="cursor-pointer">
            <Link href="/perfil">
              <UserRound className="mr-2 h-4 w-4" />
              Mi perfil
            </Link>
          </DropdownMenuItem>

          {rol === "admin" && (
            <DropdownMenuItem asChild className="cursor-pointer">
              <Link href="/admin/usuarios">
                <Users className="mr-2 h-4 w-4" />
                Usuarios
              </Link>
            </DropdownMenuItem>
          )}

          <DropdownMenuItem onSelect={cerrarSesion} className="cursor-pointer text-danger focus:text-danger">
            <LogOut className="mr-2 h-4 w-4" />
            Cerrar sesión
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
