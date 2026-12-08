import { readFile } from "node:fs/promises";
import path from "node:path";

// Completa estos datos fiscales y de contacto de Cleanerfumi; salen en el encabezado de los PDF.
export const EMPRESA = {
  nombre: "Cleanerfumi",
  eslogan: "Control de plagas & Limpieza profesional",
  rnc: "",
  direccion: "",
  telefono: "",
  email: "",
  web: "www.cleanerfumi.com",
};

export async function cargarLogo() {
  try {
    return await readFile(path.join(process.cwd(), "public", "logo-cleanerfumi.png"));
  } catch (error) {
    console.error("[pdf/logo]", error);
    return null;
  }
}

/** Descarga una imagen (URL firmada) para incrustarla en el PDF; devuelve null si falla. */
export async function descargarImagen(url: string) {
  try {
    const respuesta = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!respuesta.ok) return null;
    const tipo = respuesta.headers.get("content-type") ?? "";
    if (!/image\/(jpeg|png)/.test(tipo)) return null;
    return Buffer.from(await respuesta.arrayBuffer());
  } catch (error) {
    console.error("[pdf/imagen]", error);
    return null;
  }
}
