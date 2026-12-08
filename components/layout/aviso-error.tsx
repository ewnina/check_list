import { AlertCircle } from "lucide-react";

export function AvisoError({ mensaje }: { mensaje?: string | string[] }) {
  const texto = Array.isArray(mensaje) ? mensaje[0] : mensaje;
  if (!texto) return null;
  return (
    <p role="alert" className="flex items-start gap-2 rounded border border-danger bg-danger/10 p-3 text-sm">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
      {texto.slice(0, 200)}
    </p>
  );
}
