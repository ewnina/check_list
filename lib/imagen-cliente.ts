type Fuente = { ancho: number; alto: number; dibujar: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; cerrar: () => void };

async function abrir(archivo: File): Promise<Fuente> {
  try {
    const bmp = await createImageBitmap(archivo);
    return { ancho: bmp.width, alto: bmp.height, dibujar: (ctx, w, h) => ctx.drawImage(bmp, 0, 0, w, h), cerrar: () => bmp.close() };
  } catch {
    // Navegadores sin createImageBitmap para este archivo: se decodifica con <img>.
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    await new Promise<void>((ok, fallo) => {
      img.onload = () => ok();
      img.onerror = () => fallo(new Error("No se pudo leer la imagen"));
      img.src = url;
    });
    return {
      ancho: img.naturalWidth,
      alto: img.naturalHeight,
      dibujar: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      cerrar: () => URL.revokeObjectURL(url),
    };
  }
}

/** Reduce una foto del celular (lado mayor 1024 px, JPEG 80 %) antes de subirla. */
export async function comprimirImagen(archivo: File, ladoMax = 1024): Promise<Blob> {
  const fuente = await abrir(archivo);
  try {
    const escala = Math.min(1, ladoMax / Math.max(fuente.ancho, fuente.alto));
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.round(fuente.ancho * escala);
    lienzo.height = Math.round(fuente.alto * escala);
    fuente.dibujar(lienzo.getContext("2d")!, lienzo.width, lienzo.height);
    return await new Promise((ok, fallo) =>
      lienzo.toBlob((b) => (b ? ok(b) : fallo(new Error("No se pudo procesar la imagen"))), "image/jpeg", 0.8),
    );
  } finally {
    fuente.cerrar();
  }
}
