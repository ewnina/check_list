import { Suspense } from "react";
import { requireRol, type Rol } from "@/lib/auth";
import { Card } from "@/components/layout/card";
import { ContentHeader } from "@/components/layout/content-header";
import { actualizarUsuario } from "./acciones";

const campo = "border rounded px-3 py-2 bg-card w-full";

const ROLES: { valor: Rol; texto: string }[] = [
  { valor: "admin", texto: "Administrador" },
  { valor: "supervisor", texto: "Supervisor" },
  { valor: "tecnico", texto: "Técnico" },
  { valor: "cliente", texto: "Cliente" },
];

async function Lista() {
  const { supabase, user } = await requireRol("admin");

  const [{ data: usuarios }, { data: clientes }] = await Promise.all([
    supabase
      .from("perfiles")
      .select("id, nombre, rol, cliente_id, telefono")
      .order("nombre"),
    supabase.from("clientes").select("id, nombre").order("nombre"),
  ]);

  const sinEmpresa = (usuarios ?? []).filter((u: any) => u.rol === "cliente" && !u.cliente_id);

  return (
    <>
      <ContentHeader
        titulo="Usuarios y roles"
        subtitulo="Los usuarios se registran solos en /auth/sign-up y entran como cliente sin empresa. Aquí les asignas su rol."
        migas={[{ texto: "Administración" }, { texto: "Usuarios y roles" }]}
      />

      {sinEmpresa.length > 0 && (
        <p className="rounded border border-warning bg-warning/10 p-3 text-sm">
          {sinEmpresa.length} {sinEmpresa.length === 1 ? "usuario cliente no tiene" : "usuarios cliente no tienen"} empresa
          asignada y no {sinEmpresa.length === 1 ? "puede" : "pueden"} crear solicitudes.
        </p>
      )}

      <div className="flex flex-col gap-3">
        {usuarios?.map((u: any) => {
          const esYo = u.id === user.id;
          return (
            <Card key={u.id}>
              <form action={actualizarUsuario} className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1.5fr_auto] lg:items-end">
                <input type="hidden" name="perfil_id" value={u.id} />

                <label className="flex flex-col gap-1">
                  Nombre {esYo && <span className="text-xs text-muted-foreground">(tú)</span>}
                  <input name="nombre" required defaultValue={u.nombre} className={campo} />
                </label>

                <label className="flex flex-col gap-1">
                  Teléfono
                  <input name="telefono" type="tel" defaultValue={u.telefono ?? ""} className={campo} />
                </label>

                <label className="flex flex-col gap-1">
                  Rol
                  {esYo ? (
                    <>
                      <input type="hidden" name="rol" value="admin" />
                      <select disabled defaultValue="admin" className={`${campo} bg-muted`}>
                        <option value="admin">Administrador</option>
                      </select>
                    </>
                  ) : (
                    <select name="rol" defaultValue={u.rol} className={campo}>
                      {ROLES.map((r) => (
                        <option key={r.valor} value={r.valor}>{r.texto}</option>
                      ))}
                    </select>
                  )}
                </label>

                <label className="flex flex-col gap-1">
                  Empresa (solo rol cliente)
                  <select name="cliente_id" defaultValue={u.cliente_id ?? ""} className={campo}>
                    <option value="">— Sin empresa —</option>
                    {clientes?.map((c: any) => (
                      <option key={c.id} value={c.id}>{c.nombre}</option>
                    ))}
                  </select>
                </label>

                <button className="rounded bg-primary px-4 py-2 text-primary-foreground hover:opacity-90">
                  Guardar
                </button>
              </form>
            </Card>
          );
        })}
        {!usuarios?.length && <p className="text-sm text-muted-foreground">No hay usuarios.</p>}
      </div>
    </>
  );
}

export default function UsuariosPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <Lista />
    </Suspense>
  );
}
