import { renderToBuffer } from "@react-pdf/renderer";
import { respuestaPdf } from "@/lib/pdf/respuesta";
import { EMPLEADOS, requireRol } from "@/lib/auth";
import { fechaCorta } from "@/lib/fumi";
import { enteroPositivo, leerBase, uno } from "@/lib/listas";
import { cargarOperaciones } from "@/lib/operaciones";
import { cargarLogo } from "@/lib/pdf/empresa";
import { OperacionesPDF } from "@/lib/pdf/operaciones";

const MAXIMO = 300;

export async function GET(request: Request) {
  const { supabase, perfil } = await requireRol(...EMPLEADOS);
  const sp = Object.fromEntries(new URL(request.url).searchParams);
  const b = leerBase(sp, true);
  const f = { cliente: enteroPositivo(uno(sp.cliente)), desde: b.desde, hasta: b.hasta };
  const esAdmin = perfil.rol === "admin";

  const [datos, logo, cliente] = await Promise.all([
    cargarOperaciones(supabase, f, esAdmin, MAXIMO),
    cargarLogo(),
    f.cliente
      ? supabase.from("clientes").select("nombre").eq("id", f.cliente).single().then((r) => r.data?.nombre ?? null)
      : Promise.resolve(null),
  ]);

  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Santo_Domingo" });
  const pdf = await renderToBuffer(
    <OperacionesPDF
      datos={datos}
      logo={logo}
      esAdmin={esAdmin}
      maximo={MAXIMO}
      encabezado={{
        desde: f.desde ? fechaCorta(f.desde) : "",
        hasta: f.hasta ? fechaCorta(f.hasta) : "",
        cliente,
        generado: fechaCorta(hoy),
      }}
    />,
  );

  return respuestaPdf(pdf, "operaciones-cleanerfumi.pdf", request);
}
