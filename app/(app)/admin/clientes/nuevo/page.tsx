import { Suspense } from "react";
import { requireRol } from "@/lib/auth";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";
import { crearCliente } from "../acciones";
import { FormCliente } from "../form-cliente";

async function Contenido() {
  await requireRol("admin");
  return (
    <Card>
      <FormCliente accion={crearCliente} etiquetaBoton="Crear cliente" />
    </Card>
  );
}

export default function NuevoClientePage() {
  return (
    <>
      <ContentHeader
        titulo="Nuevo cliente"
        migas={[
          { texto: "Clientes y sedes", href: "/admin/clientes" },
          { texto: "Nuevo" },
        ]}
      />
      <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
        <Contenido />
      </Suspense>
    </>
  );
}
