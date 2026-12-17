/** Reduce una foto del celular (lado mayor 1280 px, JPEG 80 %) antes de subirla. */
export async function comprimirImagen(archivo: File, ladoMax = 1280): Promise<Blob> {
  const bmp = await createImageBitmap(archivo, { imageOrientation: "from-image" });
  const escala = Math.min(1, ladoMax / Math.max(bmp.width, bmp.height));
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.round(bmp.width * escala);
  lienzo.height = Math.round(bmp.height * escala);
  lienzo.getContext("2d")!.drawImage(bmp, 0, 0, lienzo.width, lienzo.height);
  bmp.close();
  return new Promise((ok, fallo) =>
    lienzo.toBlob((b) => (b ? ok(b) : fallo(new Error("No se pudo procesar la imagen"))), "image/jpeg", 0.8),
  );
}
