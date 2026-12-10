import { Suspense } from "react";
import { requireRol } from "@/lib/auth";
import { uno, type Params } from "@/lib/listas";
import { CONTRATO_NUEVO, FormularioContrato, valoresDeParams } from "@/components/contratos/formulario-contrato";
import { AvisoError } from "@/components/layout/aviso-error";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";
import { crearContrato } from "../acciones";

async function Contenido({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const { supabase } = await requireRol("admin");

  const [{ data: clientes }, { data: sedes }] = await Promise.all([
    supabase.from("clientes").select("id, nombre").order("nombre"),
    supabase.from("sedes").select("id, nombre, cliente_id").order("nombre"),
  ]);

  return (
    <>
      <AvisoError mensaje={uno(sp.error)} />
      <Card>
        <FormularioContrato
          accion={crearContrato}
          etiquetaBoton="Crear contrato"
          valores={uno(sp.devuelto) ? valoresDeParams(sp) : CONTRATO_NUEVO}
          clientes={(clientes ?? []) as any[]}
          sedes={(sedes ?? []) as any[]}
        />
      </Card>
    </>
  );
}

export default function NuevoContratoPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <>
      <ContentHeader
        titulo="Nuevo contrato"
        migas={[{ texto: "Contratos", href: "/admin/contratos" }, { texto: "Nuevo" }]}
      />
      <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
        <Contenido searchParams={searchParams} />
      </Suspense>
    </>
  );
}
