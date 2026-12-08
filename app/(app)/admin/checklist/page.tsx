import { Suspense } from "react";
import { requireRol } from "@/lib/auth";
import { Proximamente } from "@/components/layout/proximamente";

async function Contenido() {
  await requireRol("admin");
  return (
    <Proximamente
      titulo="Catálogo de checklist"
      descripcion="Administración de tipos de área y de los ítems del checklist."
    />
  );
}

export default function Page() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Contenido />
    </Suspense>
  );
}
