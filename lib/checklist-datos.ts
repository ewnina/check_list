import type { createClient } from "@/lib/supabase/server";
import { fallo } from "@/lib/auth";
import type { AreaForm } from "@/lib/checklist";
import type { OpcionCombo } from "@/components/checklist/combobox";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Opciones de Lugar (Cliente · Sede) y Team Líder, y las secciones del catálogo con sus ítems. */
export async function cargarCatalogo(supabase: Supabase) {
  const [sedes, perfiles, tipos, areasSede] = await Promise.all([
    supabase.from("sedes").select("id, nombre, clientes(nombre)").order("nombre"),
    supabase.from("perfiles").select("id, nombre").neq("rol", "cliente").order("nombre"),
    supabase.from("tipos_area").select("id, nombre, checklist_items(id, descripcion, orden)").order("id"),
    supabase.from("areas").select("id, sede_id, tipo_area_id, nombre").order("nombre"),
  ]);
  if (sedes.error) fallo("checklist/sedes", sedes.error);
  if (perfiles.error) fallo("checklist/perfiles", perfiles.error);
  if (tipos.error) fallo("checklist/tipos", tipos.error);
  if (areasSede.error) fallo("checklist/areas", areasSede.error);

  const opcionesSedes: OpcionCombo[] = (sedes.data ?? [])
    .map((s: any) => ({ valor: s.id as number, texto: `${s.clientes?.nombre ?? "—"} · ${s.nombre}` }))
    .sort((a, b) => a.texto.localeCompare(b.texto, "es"));

  const areas: AreaForm[] = (tipos.data ?? []).map((t: any) => ({
    tipo_area_id: t.id,
    area_id: null,
    area_nombre: t.nombre,
    no_aplica: false,
    items: [...(t.checklist_items ?? [])]
      .sort((a: any, b: any) => (a.orden ?? 0) - (b.orden ?? 0) || a.id - b.id)
      .map((i: any) => ({ item_id: i.id, item: i.descripcion, resultado: null, observaciones: "", fotos: [] })),
  }));

  return {
    sedes: opcionesSedes,
    lideres: (perfiles.data ?? []).map((p) => ({ valor: p.id as string, texto: p.nombre as string })),
    areas,
    areasSede: (areasSede.data ?? []).map((a: any) => ({
      id: a.id as number,
      sede_id: a.sede_id as number,
      tipo_area_id: a.tipo_area_id as number | null,
      nombre: a.nombre as string,
    })),
  };
}
