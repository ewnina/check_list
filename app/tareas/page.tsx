import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

async function agregar(formData: FormData) {
  "use server";
  const titulo = String(formData.get("titulo") ?? "").trim();
  if (!titulo) return;
  const supabase = await createClient();
  await supabase.from("tareas").insert({ titulo });
  revalidatePath("/tareas");
}

async function alternar(formData: FormData) {
  "use server";
  const id = Number(formData.get("id"));
  const completada = formData.get("completada") === "true";
  const supabase = await createClient();
  await supabase.from("tareas").update({ completada: !completada }).eq("id", id);
  revalidatePath("/tareas");
}

async function eliminar(formData: FormData) {
  "use server";
  const id = Number(formData.get("id"));
  const supabase = await createClient();
  await supabase.from("tareas").delete().eq("id", id);
  revalidatePath("/tareas");
}

async function ListaTareas() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  const { data: tareas } = await supabase
    .from("tareas")
    .select()
    .order("created_at", { ascending: true });

  const hechas = tareas?.filter((t) => t.completada).length ?? 0;

  return (
    <>
      <p className="text-sm text-muted-foreground">
        {hechas} de {tareas?.length ?? 0} completadas
      </p>

      <form action={agregar} className="flex gap-2">
        <input
          name="titulo"
          placeholder="Nueva tarea..."
          className="flex-1 border rounded px-3 py-2 bg-background"
          required
        />
        <button className="bg-primary text-primary-foreground rounded px-4 py-2">
          Agregar
        </button>
      </form>

      <ul className="flex flex-col gap-2">
        {tareas?.map((t) => (
          <li key={t.id} className="flex items-center gap-3 border rounded px-3 py-2">
            <form action={alternar}>
              <input type="hidden" name="id" value={t.id} />
              <input type="hidden" name="completada" value={String(t.completada)} />
              <button className="text-xl" aria-label="Marcar">
                {t.completada ? "☑" : "☐"}
              </button>
            </form>
            <span className={`flex-1 ${t.completada ? "line-through text-muted-foreground" : ""}`}>
              {t.titulo}
            </span>
            <form action={eliminar}>
              <input type="hidden" name="id" value={t.id} />
              <button className="text-red-500 text-sm">Eliminar</button>
            </form>
          </li>
        ))}
        {tareas?.length === 0 && (
          <p className="text-muted-foreground text-sm">No hay tareas todavía.</p>
        )}
      </ul>
    </>
  );
}

export default function TareasPage() {
  return (
    <main className="max-w-lg mx-auto p-6 flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Mi checklist</h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando tareas...</p>}>
        <ListaTareas />
      </Suspense>
    </main>
  );
}