import Link from "next/link";
import { SearchX } from "lucide-react";
import { Card } from "@/components/layout/card";

export default function NotFound() {
  return (
    <Card>
      <div className="flex flex-col items-center gap-2 py-8 text-center">
        <SearchX className="h-10 w-10 text-secondary" />
        <p className="font-medium">No encontramos lo que buscas</p>
        <p className="text-sm text-muted-foreground">El registro no existe o no tienes acceso a él.</p>
        <Link href="/dashboard" className="mt-2 text-sm text-primary hover:underline">
          Volver al dashboard
        </Link>
      </div>
    </Card>
  );
}
