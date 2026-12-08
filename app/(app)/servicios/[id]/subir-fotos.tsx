"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { registrarFoto } from "../acciones";

async function reducir(archivo: File): Promise<Blob> {
  const bmp = await createImageBitmap(archivo);
  const escala = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * escala);
  canvas.height = Math.round(bmp.height * escala);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, fallo) =>
    canvas.toBlob((b) => (b ? ok(b) : fallo(new Error("imagen"))), "image/jpeg", 0.8),
  );
}

export function SubirFotos({ servicioId, hallazgoId }: { servicioId: number; hallazgoId: number }) {
  const router = useRouter();
  const entrada = useRef<HTMLInputElement>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function alElegir(e: React.ChangeEvent<HTMLInputElement>) {
    const archivos = Array.from(e.target.files ?? []);
    if (!archivos.length) return;
    setSubiendo(true);
    setError(null);
    try {
      const supabase = createClient();
      for (const [i, archivo] of archivos.entries()) {
        const blob = await reducir(archivo);
        const ruta = `servicio_${servicioId}/hallazgo_${hallazgoId}/${Date.now()}_${i}.jpg`;
        const { error } = await supabase.storage
          .from("evidencias")
          .upload(ruta, blob, { contentType: "image/jpeg" });
        if (error) throw error;
        await registrarFoto(servicioId, hallazgoId, ruta);
      }
      router.refresh();
    } catch (err) {
      console.error("[subir-fotos]", err);
      setError("No se pudo subir la foto. Inténtalo de nuevo.");
    } finally {
      setSubiendo(false);
      if (entrada.current) entrada.current.value = "";
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <input
        ref={entrada}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={alElegir}
      />
      <button
        type="button"
        disabled={subiendo}
        onClick={() => entrada.current?.click()}
        className="inline-flex items-center gap-1 self-start rounded border bg-card px-3 py-1 text-xs hover:bg-accent disabled:opacity-50"
      >
        <Camera className="h-4 w-4" />
        {subiendo ? "Subiendo..." : "Agregar fotos"}
      </button>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
