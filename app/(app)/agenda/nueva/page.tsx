import { Suspense } from "react";
import { requireRol } from "@/lib/auth";
import { uno, type Params } from "@/lib/listas";
import { advertenciasDe } from "@/lib/agenda/advertencias";
import { cargarOpcionesSedes } from "@/lib/checklist-datos";
import { esFechaValida } from "@/lib/agenda/fechas";
import { horasDe, horizonte, leerValores, reglaDe } from "@/lib/agenda/formulario";
import { describirRegla, generarOcurrencias } from "@/lib/agenda/recurrencia";
import { cargarSolicitudesAgenda, hoyISO } from "@/lib/agenda/servidor";
import { FormularioAgenda, type VistaPrevia } from "@/components/agenda/formulario-agenda";
import { AvisoError } from "@/components/layout/aviso-error";
import { ContentHeader } from "@/components/layout/content-header";

async function Contenido({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const { supabase } = await requireRol("admin", "supervisor");

  const q = new URLSearchParams();
  for (const [clave, valor] of Object.entries(sp)) {
    for (const x of Array.isArray(valor) ? valor : valor === undefined ? [] : [valor]) q.append(clave, x);
  }
  const valores = leerValores(q);
  if (!esFechaValida(valores.fecha)) valores.fecha = hoyISO();

  let vista: VistaPrevia | null = null;
  let errorVista = "";
  if (uno(sp.previsualizar) === "1") {
    const r = reglaDe(valores);
    if (!r) errorVista = "Elige cómo se repite para ver la vista previa.";
    else if ("error" in r) errorVista = r.error;
    else {
      const fechas = generarOcurrencias(r.regla, valores.fecha, horizonte(valores.fecha, valores.hasta));
      vista = {
        descripcion: describirRegla(r.regla),
        fechas: fechas.slice(0, 6),
        total: fechas.length,
        avisos: advertenciasDe(fechas, horasDe(valores).fin),
      };
      if (!fechas.length) errorVista = "La regla no genera ninguna fecha en ese período.";
    }
  }

  const hoy = hoyISO();
  const [{ data: servicios }, { data: perfiles }, { data: contratosBd }, sedesCatalogo, solicitudes] = await Promise.all([
    supabase
      .from("servicios")
      .select("id, sedes(nombre), clientes(nombre)")
      .in("estado", ["programado", "en_curso"])
      .order("id", { ascending: false })
      .limit(200),
    supabase.from("perfiles").select("id, nombre, rol").neq("rol", "cliente").order("nombre"),
    supabase
      .from("contratos")
      .select("id, nombre, cliente_id, sede_id, clientes(nombre), sedes(nombre)")
      .eq("activo", true)
      .or(`vigente_hasta.is.null,vigente_hasta.gte.${hoy}`)
      .order("nombre"),
    cargarOpcionesSedes(supabase),
    cargarSolicitudesAgenda(supabase, valores.solicitudId),
  ]);

  const contratos = ((contratosBd ?? []) as any[]).map((c) => ({
    id: c.id as number,
    texto: `${c.clientes?.nombre ?? "Cliente"} — ${c.nombre} (${c.sedes?.nombre ?? "todas las sedes"})`,
  }));
  const clientesTodasSedes = [...new Set(((contratosBd ?? []) as any[]).filter((c) => !c.sede_id).map((c) => c.cliente_id as number))];
  const { data: sedesBd } = clientesTodasSedes.length
    ? await supabase.from("sedes").select("id, nombre, clientes(nombre)").in("cliente_id", clientesTodasSedes).order("nombre")
    : { data: [] as any[] };
  const sedesContrato = ((sedesBd ?? []) as any[]).map((s) => ({ id: s.id as number, texto: `${s.clientes?.nombre} — ${s.nombre}` }));

  const opciones = ((servicios ?? []) as any[]).map((s) => ({
    id: s.id as number,
    texto: `#${s.id} · ${s.clientes?.nombre ?? "Cliente"} — ${s.sedes?.nombre ?? "Sin sede"}`,
  }));

  return (
    <>
      <ContentHeader
        titulo="Nueva entrada de agenda"
        subtitulo="Visita de servicio, check list o actividad interna, con repetición opcional."
        migas={[{ texto: "Agenda", href: "/agenda" }, { texto: "Nueva" }]}
      />
      <AvisoError mensaje={uno(sp.error) || errorVista} />
      <FormularioAgenda
        modo="crear"
        valores={valores}
        servicios={opciones}
        contratos={contratos}
        sedesContrato={sedesContrato}
        sedesCatalogo={sedesCatalogo}
        solicitudes={solicitudes}
        perfiles={(perfiles ?? []) as any[]}
        vista={vista}
        cancelarHref="/agenda"
      />
    </>
  );
}

export default function NuevaAgendaPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}
