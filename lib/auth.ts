import { forbidden, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Rol = "admin" | "supervisor" | "tecnico" | "cliente";

export type Perfil = {
  id: string;
  nombre: string;
  rol: Rol;
  cliente_id: number | null;
};

export const EMPLEADOS: Rol[] = ["admin", "supervisor", "tecnico"];

/** Exige sesión validada contra el servidor y perfil. Sin sesión redirige al login. */
export async function requireSesion() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  const { data: perfil } = await supabase
    .from("perfiles")
    .select("id, nombre, rol, cliente_id")
    .eq("id", user.id)
    .single<Perfil>();
  if (!perfil) forbidden();

  return { supabase, user, perfil, esEmpleado: perfil.rol !== "cliente" };
}

/** Exige sesión y que el rol esté entre los permitidos; si no, responde 403. */
export async function requireRol(...roles: Rol[]) {
  const sesion = await requireSesion();
  if (!roles.includes(sesion.perfil.rol)) forbidden();
  return sesion;
}

/** Exige un administrador con la marca de superusuario (única vía para invitar usuarios nuevos). */
export async function requireSuperusuario() {
  const sesion = await requireRol("admin");
  const { data } = await sesion.supabase
    .from("perfiles")
    .select("es_superusuario")
    .eq("id", sesion.user.id)
    .single();
  if (!data?.es_superusuario) forbidden();
  return sesion;
}

/** Lee un id entero positivo de un FormData; lanza si es inválido. */
export function idDe(formData: FormData, campo: string) {
  const n = Number(formData.get(campo));
  if (!Number.isInteger(n) || n <= 0) throw new Error("Datos inválidos");
  return n;
}

/** Registra el error real y lanza uno genérico para no exponer detalles internos. */
export function fallo(contexto: string, error: { message: string }): never {
  console.error(`[${contexto}]`, error.message);
  throw new Error("No se pudo completar la operación. Inténtalo de nuevo.");
}

/** Vuelve a la página con un aviso visible (los errores lanzados en server actions se ocultan en producción). */
export function rechazar(ruta: string, mensaje: string): never {
  redirect(`${ruta}${ruta.includes("?") ? "&" : "?"}error=${encodeURIComponent(mensaje)}`);
}
