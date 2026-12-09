import { Suspense } from "react";
import { CheckCircle2 } from "lucide-react";
import { requireSesion } from "@/lib/auth";
import { AvisoError } from "@/components/layout/aviso-error";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";
import { actualizarPerfil } from "./acciones";

const campo = "border rounded px-3 py-2 bg-card w-full";
const soloLectura = "border rounded px-3 py-2 bg-muted w-full text-muted-foreground";
const ROLES: Record<string, string> = {
  admin: "Administrador",
  supervisor: "Supervisor",
  tecnico: "Técnico",
  cliente: "Cliente",
};

async function Contenido({ searchParams }: { searchParams: Promise<{ error?: string; guardado?: string }> }) {
  const { error, guardado } = await searchParams;
  const { supabase, user, perfil } = await requireSesion();

  let empresa: string | null = null;
  if (perfil.cliente_id) {
    const { data } = await supabase.from("clientes").select("nombre").eq("id", perfil.cliente_id).single();
    empresa = data?.nombre ?? null;
  }

  const { data: datos } = await supabase.from("perfiles").select("telefono").eq("id", user.id).single();

  return (
    <>
      <ContentHeader titulo="Mi perfil" migas={[{ texto: "Mi perfil" }]} />

      <AvisoError mensaje={error} />
      {guardado && (
        <p role="status" className="flex items-center gap-2 rounded border border-success bg-success/10 p-3 text-sm">
          <CheckCircle2 className="h-4 w-4 text-success" /> Tus datos se guardaron correctamente.
        </p>
      )}

      <Card titulo="Mis datos">
        <form action={actualizarPerfil} className="grid max-w-2xl gap-4 text-sm sm:grid-cols-2">
          <label className="flex flex-col gap-1 sm:col-span-2">
            Nombre *
            <input name="nombre" required maxLength={80} defaultValue={perfil.nombre} className={campo} />
          </label>

          <label className="flex flex-col gap-1">
            Teléfono
            <input
              name="telefono"
              type="tel"
              maxLength={30}
              defaultValue={datos?.telefono ?? ""}
              placeholder="809-000-0000"
              className={campo}
            />
          </label>

          <label className="flex flex-col gap-1">
            Correo electrónico
            <input value={user.email ?? ""} readOnly className={soloLectura} />
          </label>

          <label className="flex flex-col gap-1">
            Rol
            <input value={ROLES[perfil.rol] ?? perfil.rol} readOnly className={soloLectura} />
          </label>

          {perfil.rol === "cliente" && (
            <label className="flex flex-col gap-1">
              Empresa
              <input value={empresa ?? "Sin empresa asignada"} readOnly className={soloLectura} />
            </label>
          )}

          <p className="text-xs text-muted-foreground sm:col-span-2">
            El correo, el rol y la empresa los gestiona un administrador.
          </p>

          <div className="sm:col-span-2">
            <button className="cursor-pointer rounded bg-primary px-4 py-2 text-primary-foreground hover:opacity-90">
              Guardar cambios
            </button>
          </div>
        </form>
      </Card>
    </>
  );
}

export default function PerfilPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; guardado?: string }>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}
