import { Suspense } from "react";
import { EMPLEADOS, requireRol } from "@/lib/auth";
import { Proximamente } from "@/components/layout/proximamente";

async function Contenido() {
  await requireRol(...EMPLEADOS);
  return (
    <Proximamente
      titulo="Servicios"
      descripcion="Aquí se registrarán las visitas, productos aplicados y hallazgos con evidencia (etapa 4)."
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
