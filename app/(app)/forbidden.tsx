import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { Card } from "@/components/layout/card";

export default function Forbidden() {
  return (
    <Card>
      <div className="flex flex-col items-center gap-2 py-8 text-center">
        <ShieldAlert className="h-10 w-10 text-danger" />
        <p className="font-medium">No tienes permiso para ver esta página</p>
        <p className="text-sm text-muted-foreground">
          Si crees que es un error, pide al administrador que revise tu rol.
        </p>
        <Link href="/dashboard" className="mt-2 text-sm text-primary hover:underline">
          Volver al dashboard
        </Link>
      </div>
    </Card>
  );
}
