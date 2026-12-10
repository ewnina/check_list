import { renderToBuffer } from "@react-pdf/renderer";
import { EMPLEADOS, requireRol } from "@/lib/auth";
import { cargarCumplimiento } from "@/lib/cumplimiento";
import { fechaCorta } from "@/lib/fumi";
import { enteroPositivo, leerBase, uno } from "@/lib/listas";
import { leerTipoCliente, prepararFiltros } from "@/lib/operaciones";
import { CumplimientoPDF } from "@/lib/pdf/cumplimiento";
import { cargarLogo } from "@/lib/pdf/empresa";
import { respuestaPdf } from "@/lib/pdf/respuesta";

const MAXIMO = 300;

export async function GET(request: Request) {
  const { supabase, perfil } = await requireRol(...EMPLEADOS);
  const esAdmin = perfil.rol === "admin";
  const sp = Object.fromEntries(new URL(request.url).searchParams);
  const b = leerBase(sp, true);
  const f = await prepararFiltros(
    supabase,
    { cliente: enteroPositivo(uno(sp.cliente)), desde: b.desde, hasta: b.hasta },
    leerTipoCliente(uno(sp.tipo)),
    null,
  );

  const [datos, logo, cliente] = await Promise.all([
    cargarCumplimiento(supabase, f, esAdmin, MAXIMO),
    cargarLogo(),
    f.cliente
      ? supabase.from("clientes").select("nombre").eq("id", f.cliente).single().then((r) => r.data?.nombre ?? null)
      : Promise.resolve(null),
  ]);

  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Santo_Domingo" });
  const pdf = await renderToBuffer(
    <CumplimientoPDF
      datos={datos}
      logo={logo}
      esAdmin={esAdmin}
      maximo={MAXIMO}
      encabezado={{
        desde: f.desde ? fechaCorta(f.desde) : "",
        hasta: f.hasta ? fechaCorta(f.hasta) : "",
        cliente,
        tipo: f.tipo === "contrato" ? "De contrato" : f.tipo === "eventual" ? "Eventual" : "Todos",
        generado: fechaCorta(hoy),
      }}
    />,
  );

  return respuestaPdf(pdf, "cumplimiento-cleanerfumi.pdf", request);
}
