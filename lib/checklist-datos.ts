import type { createClient } from "@/lib/supabase/server";
import { fallo } from "@/lib/auth";
import type { AreaForm } from "@/lib/checklist";
import type { OpcionCombo } from "@/components/checklist/combobox";

export type OpcionSede = OpcionCombo & { sede: string; clienteId: number | null; clienteNombre: string };

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Todas las sedes como opciones (con su cliente), ordenadas por «Cliente · Sede». */
export async function cargarOpcionesSedes(supabase: Supabase): Promise<OpcionSede[]> {
  const { data, error } = await supabase.from("sedes").select("id, nombre, cliente_id, clientes(nombre)").order("nombre");
  if (error) fallo("checklist/sedes", error);
  return (data ?? [])
    .map((s: any) => ({
      valor: s.id as number,
      texto: `${s.clientes?.nombre ?? "—"} · ${s.nombre}`,
      sede: s.nombre as string,
      clienteId: (s.cliente_id ?? null) as number | null,
      clienteNombre: (s.clientes?.nombre ?? "—") as string,
    }))
    .sort((a, b) => a.texto.localeCompare(b.texto, "es"));
}

/** Opciones de Lugar (Cliente · Sede) y Team Líder, y las secciones del catálogo con sus ítems. */
export async function cargarCatalogo(supabase: Supabase) {
  const [sedes, perfiles, tipos] = await Promise.all([
    cargarOpcionesSedes(supabase),
    supabase.from("perfiles").select("id, nombre").neq("rol", "cliente").order("nombre"),
    supabase.from("tipos_area").select("id, nombre, checklist_items(id, descripcion, orden)").order("id"),
  ]);
  if (perfiles.error) fallo("checklist/perfiles", perfiles.error);
  if (tipos.error) fallo("checklist/tipos", tipos.error);

  const areas: AreaForm[] = (tipos.data ?? []).map((t: any) => ({
    tipo_area_id: t.id,
    area_id: null,
    area_nombre: t.nombre,
    no_aplica: false,
    items: [...(t.checklist_items ?? [])]
      .sort((a: any, b: any) => (a.orden ?? 0) - (b.orden ?? 0) || a.id - b.id)
      .map((i: any) => ({ item_id: i.id, item: i.descripcion, resultado: null, observaciones: "", recomendaciones: "", fotos: [] })),
  }));

  return {
    sedes,
    lideres: (perfiles.data ?? []).map((p) => ({ valor: p.id as string, texto: p.nombre as string })),
    areas,
  };
}
