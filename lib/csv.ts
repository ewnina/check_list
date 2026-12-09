// Evita inyección de fórmulas al abrir el CSV en Excel.
export function celdaCsv(valor: unknown) {
  let texto = String(valor ?? "");
  if (/^[=+\-@\t\r]/.test(texto)) texto = `'${texto}`;
  return `"${texto.replace(/"/g, '""')}"`;
}

/** Respuesta de descarga CSV (UTF-8 con BOM para que Excel respete las tildes). */
export function respuestaCsv(filas: string[][], archivo: string) {
  const csv = "﻿" + filas.map((fila) => fila.map(celdaCsv).join(",")).join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${archivo}"`,
      "Cache-Control": "no-store",
    },
  });
}
