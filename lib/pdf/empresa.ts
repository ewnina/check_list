import { readFile } from "node:fs/promises";
import path from "node:path";

// Datos de la empresa que salen en el encabezado de los PDF (tomados del certificado de referencia).
export const EMPRESA = {
  nombre: "Cleanerfumi",
  razonSocial: "AGB Corporation Security & Solutions (Cleanerfumi)",
  eslogan: "Control de plagas & Limpieza profesional",
  rnc: "132408896",
  registroSanitario: "1747",
  direccion: "",
  telefono: "849-868-9217",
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

/** Imagen opcional de `public/` (por ejemplo la firma o el sello): null si no existe. */
export async function cargarImagenPublica(nombre: string) {
  try {
    return await readFile(path.join(process.cwd(), "public", nombre));
  } catch {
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
