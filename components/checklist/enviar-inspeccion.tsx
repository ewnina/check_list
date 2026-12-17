"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Mail, MessageCircle, Share2, X } from "lucide-react";
import { enlaceWhatsApp, enviarPorCorreo, registrarEnvioWhatsApp } from "@/app/(app)/checklist/envios";

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TELEFONO = /^\+[1-9]\d{7,14}$/;
const campo = "w-full rounded border bg-card px-3 py-2 text-sm";
const boton =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded px-4 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50";

type Datos = { inspeccionId: number; numero: string; lugar: string; fecha: string };

function Dialogo({
  abierto,
  titulo,
  onCerrar,
  children,
}: {
  abierto: boolean;
  titulo: string;
  onCerrar: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) d.close();
  }, [abierto]);

  return (
    <dialog
      ref={ref}
      onClose={onCerrar}
      onClick={(e) => e.target === ref.current && onCerrar()}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded bg-card p-0 shadow-card backdrop:bg-black/50"
    >
      <div className="flex items-center justify-between border-b px-4 py-3">
        <h2 className="text-base font-semibold">{titulo}</h2>
        <button type="button" onClick={onCerrar} aria-label="Cerrar" className="cursor-pointer rounded p-1 hover:bg-accent">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="flex flex-col gap-3 p-4">{abierto && children}</div>
    </dialog>
  );
}

function ModalCorreo({ datos, onCerrar }: { datos: Datos; onCerrar: () => void }) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [chips, setChips] = useState<string[]>([]);
  const [texto, setTexto] = useState("");
  const [asunto, setAsunto] = useState(`Inspección de control de plagas – ${datos.lugar} – ${datos.fecha}`);
  const [mensaje, setMensaje] = useState(
    `Buen día,\n\nAdjuntamos el check list de inspección ${datos.numero} realizado en ${datos.lugar} el ${datos.fecha}.\n\nSaludos,\nCleanerfumi`,
  );
  const [estado, setEstado] = useState<{ ok: boolean; texto: string } | null>(null);

  function agregar(valor: string) {
    const correos = valor.split(/[\s,;]+/).map((c) => c.trim().toLowerCase()).filter(Boolean);
    if (!correos.length) return true;
    const malos = correos.filter((c) => !CORREO.test(c));
    if (malos.length) {
      setEstado({ ok: false, texto: `Correo no válido: ${malos[0]}` });
      return false;
    }
    setChips((c) => [...new Set([...c, ...correos])].slice(0, 10));
    setTexto("");
    setEstado(null);
    return true;
  }

  function enviar() {
    const pendienteTexto = texto.trim();
    if (pendienteTexto && !agregar(pendienteTexto)) return;
    const destinatarios = [...new Set([...chips, ...pendienteTexto.split(/[\s,;]+/).map((c) => c.toLowerCase()).filter(Boolean)])];
    if (!destinatarios.length) {
      setEstado({ ok: false, texto: "Agrega al menos un destinatario." });
      return;
    }
    setEstado(null);
    iniciar(async () => {
      const r = await enviarPorCorreo(datos.inspeccionId, { destinatarios, asunto, mensaje });
      if (r.ok) {
        setEstado({ ok: true, texto: "Correo enviado." });
        router.refresh();
        setTimeout(onCerrar, 1200);
      } else setEstado({ ok: false, texto: r.mensaje });
    });
  }

  return (
    <>
      <div className="flex flex-col gap-1 text-sm">
        <label htmlFor="correo-para" className="font-medium">Destinatarios</label>
        <div className="flex flex-wrap items-center gap-1 rounded border bg-card p-2">
          {chips.map((c) => (
            <span key={c} className="inline-flex items-center gap-1 rounded bg-primary/10 px-2 py-1 text-xs">
              {c}
              <button type="button" aria-label={`Quitar ${c}`} onClick={() => setChips((x) => x.filter((y) => y !== c))} className="cursor-pointer">
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          <input
            id="correo-para"
            type="email"
            inputMode="email"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (["Enter", ",", ";", " "].includes(e.key)) {
                e.preventDefault();
                agregar(texto);
              }
            }}
            onBlur={() => texto.trim() && agregar(texto)}
            placeholder={chips.length ? "" : "correo@empresa.com"}
            className="min-w-40 flex-1 bg-transparent py-1 outline-none"
          />
        </div>
        <span className="text-xs text-muted-foreground">Separa con Enter o coma. Máximo 10.</span>
      </div>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Asunto
        <input value={asunto} onChange={(e) => setAsunto(e.target.value)} maxLength={150} className={campo} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Mensaje
        <textarea value={mensaje} onChange={(e) => setMensaje(e.target.value)} rows={6} maxLength={2000} className={campo} />
      </label>
      <p className="text-xs text-muted-foreground">Se adjunta {datos.numero}.pdf</p>
      {estado && (
        <p role={estado.ok ? "status" : "alert"} className={`text-sm ${estado.ok ? "text-success" : "text-danger"}`}>
          {estado.texto}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCerrar} className={`${boton} border bg-card hover:bg-accent`}>Cancelar</button>
        <button type="button" onClick={enviar} disabled={pendiente} className={`${boton} bg-primary text-primary-foreground hover:opacity-90`}>
          {pendiente ? "Enviando..." : estado && !estado.ok && !pendiente && chips.length ? "Reintentar" : "Enviar"}
        </button>
      </div>
    </>
  );
}

function ModalWhatsApp({ datos, onCerrar }: { datos: Datos; onCerrar: () => void }) {
  const router = useRouter();
  const [telefono, setTelefono] = useState("+1");
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [puedeCompartir, setPuedeCompartir] = useState(false);

  useEffect(() => {
    let activo = true;
    enlaceWhatsApp(datos.inspeccionId).then((r) => {
      if (!activo) return;
      if (r.ok) setUrl(r.url);
      else setError(r.mensaje);
    });
    setPuedeCompartir(typeof navigator !== "undefined" && "canShare" in navigator && "share" in navigator);
    return () => {
      activo = false;
    };
  }, [datos.inspeccionId]);

  const tel = telefono.replace(/[\s-]/g, "");
  const valido = TELEFONO.test(tel);
  const texto = `Check list de inspección ${datos.numero} – ${datos.lugar} (${datos.fecha}). Descarga el PDF (enlace válido 7 días): ${url ?? ""}`;
  const href = url && valido ? `https://wa.me/${tel.slice(1)}?text=${encodeURIComponent(texto)}` : undefined;

  async function compartir() {
    if (!url) return;
    try {
      const blob = await (await fetch(url)).blob();
      const archivo = new File([blob], `${datos.numero}.pdf`, { type: "application/pdf" });
      if (navigator.canShare?.({ files: [archivo] })) {
        await navigator.share({ files: [archivo], title: datos.numero, text: `Check list ${datos.numero}` });
        await registrarEnvioWhatsApp(datos.inspeccionId, "Compartido desde el dispositivo");
        router.refresh();
      } else {
        setError("Este dispositivo no permite compartir el archivo; usa «Abrir WhatsApp».");
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") setError("No se pudo compartir el archivo.");
    }
  }

  return (
    <>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Número de WhatsApp
        <input
          type="tel"
          inputMode="tel"
          value={telefono}
          onChange={(e) => setTelefono(e.target.value)}
          placeholder="+18095551234"
          aria-invalid={!valido && telefono.length > 2}
          className={campo}
        />
        <span className="text-xs font-normal text-muted-foreground">Formato internacional, por ejemplo +18095551234.</span>
      </label>
      <p className="text-xs text-muted-foreground">
        Se envía un enlace de descarga del PDF que vence en 7 días. WhatsApp se abre con el mensaje listo; tú pulsas enviar.
      </p>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
        {puedeCompartir && (
          <button type="button" onClick={compartir} disabled={!url} className={`${boton} border bg-card hover:bg-accent`}>
            <Share2 className="h-4 w-4" /> Compartir PDF
          </button>
        )}
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-disabled={!href}
          onClick={(e) => {
            if (!href) return e.preventDefault();
            registrarEnvioWhatsApp(datos.inspeccionId, tel).then(() => router.refresh());
          }}
          className={`${boton} bg-success text-success-foreground hover:opacity-90 ${href ? "" : "pointer-events-none opacity-50"}`}
        >
          <MessageCircle className="h-4 w-4" /> {url ? "Abrir WhatsApp" : "Preparando PDF..."}
        </a>
      </div>
    </>
  );
}

export function EnviarInspeccion({ datos, correoConfigurado }: { datos: Datos; correoConfigurado: boolean }) {
  const [modal, setModal] = useState<"correo" | "whatsapp" | null>(null);
  const cerrar = () => setModal(null);

  return (
    <>
      <button
        type="button"
        onClick={() => setModal("correo")}
        disabled={!correoConfigurado}
        title={correoConfigurado ? undefined : "Falta configurar RESEND_API_KEY y RESEND_FROM"}
        className="inline-flex cursor-pointer items-center gap-1 rounded border bg-card px-3 py-1.5 text-sm hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Mail className="h-4 w-4" /> Enviar por email
      </button>
      <button
        type="button"
        onClick={() => setModal("whatsapp")}
        className="inline-flex cursor-pointer items-center gap-1 rounded border bg-card px-3 py-1.5 text-sm hover:bg-accent"
      >
        <MessageCircle className="h-4 w-4" /> Enviar por WhatsApp
      </button>
      <Dialogo abierto={modal === "correo"} titulo="Enviar por email" onCerrar={cerrar}>
        <ModalCorreo datos={datos} onCerrar={cerrar} />
      </Dialogo>
      <Dialogo abierto={modal === "whatsapp"} titulo="Enviar por WhatsApp" onCerrar={cerrar}>
        <ModalWhatsApp datos={datos} onCerrar={cerrar} />
      </Dialogo>
    </>
  );
}
