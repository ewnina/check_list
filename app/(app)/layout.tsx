import { Suspense } from "react";
import { requireSesion } from "@/lib/auth";
import { menuParaRol } from "@/lib/menu";
import { AppShell } from "@/components/layout/app-shell";

async function Shell({ children }: { children: React.ReactNode }) {
  const { perfil } = await requireSesion();
  return (
    <AppShell grupos={menuParaRol(perfil.rol)} nombre={perfil.nombre} rol={perfil.rol}>
      {children}
    </AppShell>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Cargando...</p>}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}
