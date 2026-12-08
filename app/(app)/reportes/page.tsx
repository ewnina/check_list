import { Suspense } from "react";
import { requireSesion } from "@/lib/auth";
import { Proximamente } from "@/components/layout/proximamente";

async function Contenido() {
  await requireSesion();
  return (
    <Proximamente
      titulo="Reportes"
      descripcion="Aquí se consultarán los reportes de visita de control de plagas (etapa 5)."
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
