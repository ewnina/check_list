/**
 * Respuesta PDF: con `?ver=1` se abre en el visor del navegador (vista previa);
 * sin él se descarga como archivo.
 */
export function respuestaPdf(pdf: Uint8Array, archivo: string, request: Request) {
  const enLinea = new URL(request.url).searchParams.get("ver") === "1";
  const nombre = archivo.replace(/["\r\n\\]/g, "");
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${enLinea ? "inline" : "attachment"}; filename="${nombre}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
