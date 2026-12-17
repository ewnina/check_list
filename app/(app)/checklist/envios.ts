"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { EMPLEADOS, requireRol } from "@/lib/auth";
import { BUCKET_PDF, obtenerPdfInspeccion } from "@/lib/pdf/inspeccion-generar";

type Resultado<T = object> = ({ ok: true } & T) | { ok: false; mensaje: string };

const DIAS_ENLACE = 7;
const TELEFONO = /^\+[1-9]\d{7,14}$/;

const esquemaCorreo = z.object({
  destinatarios: z.array(z.string().trim().toLowerCase().email().max(120)).min(1).max(10),
  asunto: z.string().trim().min(1).max(150),
  mensaje: z.string().trim().max(2000),
});

const escapar = (t: string) =>
  t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function htmlCorreo(mensaje: string, numero: string) {
  const logo = process.env.APP_URL
    ? `<img src="${escapar(process.env.APP_URL)}/logo-cleanerfumi.png" alt="Cleanerfumi" height="48" style="display:block;margin-bottom:12px">`
    : "";
  const cuerpo = escapar(mensaje).replace(/\n/g, "<br>");
  return `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#212529">
<div style="border-top:4px solid #60B0E0;padding:16px 0">${logo}<strong style="color:#203870;font-size:16px">Cleanerfumi · Control de plagas</strong></div>
<p style="line-height:1.5">${cuerpo}</p>
<p style="color:#6c757d;font-size:13px">Adjuntamos el check list de inspección ${escapar(numero)} en PDF.</p>
<hr style="border:0;border-top:1px solid #dee2e6"><p style="color:#6c757d;font-size:12px">AGB Corporation Security &amp; Solutions (Cleanerfumi)</p></div>`;
}

async function registrar(
  supabase: Awaited<ReturnType<typeof requireRol>>["supabase"],
  inspeccionId: number,
  canal: "email" | "whatsapp",
  destinatarios: string[],
  error: string | null,
) {
  const { error: e } = await supabase.from("inspeccion_envios").insert(
    destinatarios.map((destinatario) => ({
      inspeccion_id: inspeccionId,
      canal,
      destinatario,
      estado: error ? "error" : "enviado",
      error_msg: error,
    })),
  );
  if (e) console.error("[checklist/envios/registrar]", e.message);
  revalidatePath(`/checklist/${inspeccionId}`);
}

/** Envía el PDF por correo con Resend (clave solo en el servidor). */
export async function enviarPorCorreo(inspeccionId: number, datos: unknown): Promise<Resultado> {
  const { supabase } = await requireRol(...EMPLEADOS);
  if (!Number.isInteger(inspeccionId) || inspeccionId <= 0) return { ok: false, mensaje: "Datos inválidos" };

  const v = esquemaCorreo.safeParse(datos);
  if (!v.success) return { ok: false, mensaje: "Revisa los destinatarios, el asunto y el mensaje." };
  const { destinatarios, asunto, mensaje } = v.data;

  const clave = process.env.RESEND_API_KEY;
  const remitente = process.env.RESEND_FROM;
  if (!clave || !remitente) return { ok: false, mensaje: "El envío por correo no está configurado." };

  const r = await obtenerPdfInspeccion(supabase, inspeccionId, { guardar: true });
  if (!r) return { ok: false, mensaje: "Solo se pueden enviar inspecciones finalizadas." };

  let falla: string | null = null;
  try {
    const respuesta = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${clave}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: remitente,
        to: destinatarios,
        subject: asunto,
        html: htmlCorreo(mensaje, r.numero),
        text: `${mensaje}\n\nAdjuntamos el check list de inspección ${r.numero} en PDF.`,
        attachments: [{ filename: `${r.numero}.pdf`, content: Buffer.from(r.pdf).toString("base64") }],
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!respuesta.ok) falla = `Resend ${respuesta.status}: ${(await respuesta.text()).slice(0, 300)}`;
  } catch (err) {
    falla = err instanceof Error ? err.message : "Error de red";
  }

  if (falla) console.error("[checklist/correo]", falla);
  await registrar(supabase, inspeccionId, "email", destinatarios, falla);
  return falla ? { ok: false, mensaje: "No se pudo enviar el correo. Inténtalo de nuevo." } : { ok: true };
}

/** Enlace firmado (7 días) al PDF guardado, para compartirlo por WhatsApp. */
export async function enlaceWhatsApp(
  inspeccionId: number,
): Promise<Resultado<{ url: string; numero: string; lugar: string; fecha: string }>> {
  const { supabase } = await requireRol(...EMPLEADOS);
  if (!Number.isInteger(inspeccionId) || inspeccionId <= 0) return { ok: false, mensaje: "Datos inválidos" };

  const r = await obtenerPdfInspeccion(supabase, inspeccionId, { guardar: true });
  if (!r) return { ok: false, mensaje: "Solo se pueden enviar inspecciones finalizadas." };

  const { data: i } = await supabase.from("inspecciones").select("pdf_path").eq("id", inspeccionId).single();
  if (!i?.pdf_path) return { ok: false, mensaje: "No se pudo preparar el PDF. Inténtalo de nuevo." };

  const { data, error } = await supabase.storage.from(BUCKET_PDF).createSignedUrl(i.pdf_path, DIAS_ENLACE * 86400);
  if (error || !data) {
    console.error("[checklist/whatsapp/enlace]", error?.message);
    return { ok: false, mensaje: "No se pudo generar el enlace. Inténtalo de nuevo." };
  }
  return { ok: true, url: data.signedUrl, numero: r.numero, lugar: r.lugar, fecha: r.fecha };
}

/** Deja constancia en el historial de que se abrió WhatsApp con el enlace (no se puede confirmar la entrega). */
export async function registrarEnvioWhatsApp(inspeccionId: number, telefono: string): Promise<Resultado> {
  const { supabase } = await requireRol(...EMPLEADOS);
  const tel = telefono.replace(/[\s-]/g, "");
  const compartido = telefono === "Compartido desde el dispositivo";
  if (!Number.isInteger(inspeccionId) || inspeccionId <= 0 || !(compartido || TELEFONO.test(tel))) {
    return { ok: false, mensaje: "Datos inválidos" };
  }
  await registrar(supabase, inspeccionId, "whatsapp", [compartido ? telefono : tel], null);
  return { ok: true };
}
