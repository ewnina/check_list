import type { createClient } from "@/lib/supabase/server";
import { descargarImagen } from "@/lib/pdf/empresa";

type Supabase = Awaited<ReturnType<typeof createClient>>;

const MESES = [
  "ENERO", "FEBRERO", "MARZO", "ABRIL", "MAYO", "JUNIO",
  "JULIO", "AGOSTO", "SEPTIEMBRE", "OCTUBRE", "NOVIEMBRE", "DICIEMBRE",
];

const UBICACIONES: Record<string, { texto: string; orden: number }> = {
  interior: { texto: "Interior", orden: 0 },
  exterior: { texto: "Exterior", orden: 1 },
};

export type FilaCertificado = {
  ubicacion: string;
  areas: string[];
  mes: string;
  frecuencia: string;
  fechas: string[];
  plagas: string[];
  productos: string[];
  antidotos: string[];
};

export function textoFrecuencia(frecuencia: string | null) {
  const f = (frecuencia ?? "").trim().toLowerCase();
  if (f === "mensual") return "1 VEZ POR MES";
  if (f === "quincenal") return "1 VEZ CADA 15 DÍAS";
  if (f === "semanal") return "1 VEZ POR SEMANA";
  if (f === "única" || f === "unica") return "SERVICIO ÚNICO";
  return f ? f.toUpperCase() : "";
}

const unicos = (valores: string[]) => [...new Set(valores.filter(Boolean))];

/** Arma los datos del certificado de un servicio: una fila por mes y ubicación (interior / exterior). */
export async function cargarCertificado(supabase: Supabase, servicioId: number) {
  const { data: s } = await supabase
    .from("servicios")
    .select(
      "id, estado, frecuencia, receptor_nombre, receptor_firma_url, sedes(nombre, direccion), facturas(solicitudes(clientes(nombre, direccion, telefono)))",
    )
    .eq("id", servicioId)
    .single();
  if (!s) return null;

  const [{ data: visitas }, { data: catalogo }] = await Promise.all([
    supabase
      .from("servicio_visitas")
      .select("id, fecha, aplicaciones(id, producto, ingrediente_activo, plaga_objetivo, areas(nombre, ubicacion))")
      .eq("servicio_id", s.id)
      .order("fecha"),
    supabase.from("productos").select("nombre, ingrediente_activo, antidoto"),
  ]);

  const antidotoDe = new Map<string, string>();
  const ingredienteDe = new Map<string, string>();
  for (const p of (catalogo ?? []) as any[]) {
    const clave = String(p.nombre).trim().toLowerCase();
    if (p.antidoto) antidotoDe.set(clave, p.antidoto);
    if (p.ingrediente_activo) ingredienteDe.set(clave, p.ingrediente_activo);
  }

  type Grupo = { ubicacion: string; orden: number; mes: string; clave: string; areas: string[]; fechas: string[]; plagas: string[]; productos: string[]; antidotos: string[] };
  const grupos = new Map<string, Grupo>();

  for (const v of (visitas ?? []) as any[]) {
    const [anio, mes] = String(v.fecha).split("-");
    const fecha = String(v.fecha).split("-").reverse().join("/");
    for (const a of v.aplicaciones ?? []) {
      const u = UBICACIONES[a.areas?.ubicacion ?? ""];
      const ubicacion = u?.texto ?? "Áreas del servicio";
      const clave = `${anio}-${mes}|${ubicacion}`;
      const g =
        grupos.get(clave) ??
        ({ ubicacion, orden: u?.orden ?? 2, mes: MESES[Number(mes) - 1] ?? mes, clave: `${anio}-${mes}`, areas: [], fechas: [], plagas: [], productos: [], antidotos: [] } as Grupo);

      if (a.areas?.nombre) g.areas.push(a.areas.nombre);
      g.fechas.push(fecha);
      for (const plaga of String(a.plaga_objetivo ?? "").split(",")) g.plagas.push(plaga.trim());

      const nombre = String(a.producto).trim();
      const ingrediente = a.ingrediente_activo ?? ingredienteDe.get(nombre.toLowerCase());
      g.productos.push(ingrediente ? `${nombre} (${ingrediente})` : nombre);
      const antidoto = antidotoDe.get(nombre.toLowerCase());
      if (antidoto) g.antidotos.push(antidoto);

      grupos.set(clave, g);
    }
  }

  const frecuencia = textoFrecuencia(s.frecuencia);
  const filas: FilaCertificado[] = [...grupos.values()]
    .sort((a, b) => a.clave.localeCompare(b.clave) || a.orden - b.orden)
    .map((g) => ({
      ubicacion: g.ubicacion,
      areas: unicos(g.areas),
      mes: g.mes,
      frecuencia,
      fechas: unicos(g.fechas),
      plagas: unicos(g.plagas),
      productos: unicos(g.productos),
      antidotos: unicos(g.antidotos),
    }));

  let firmaReceptor: Buffer | null = null;
  if (s.receptor_firma_url) {
    const { data } = await supabase.storage.from("evidencias").createSignedUrl(s.receptor_firma_url, 300);
    if (data?.signedUrl) firmaReceptor = await descargarImagen(data.signedUrl);
  }

  const cliente: any = (s.facturas as any)?.solicitudes?.clientes;
  const sede: any = s.sedes;
  const fechas = (visitas ?? []).map((v: any) => v.fecha as string).sort();

  return {
    servicio: s as any,
    cliente: {
      nombre: cliente?.nombre ?? "—",
      direccion: cliente?.direccion ?? sede?.direccion ?? "",
      telefono: cliente?.telefono ?? "",
    },
    sede: sede?.nombre ?? "",
    filas,
    ultimaFecha: fechas.length ? fechas[fechas.length - 1] : null,
    firmaReceptor,
  };
}
