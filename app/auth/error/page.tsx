import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function Page() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-2xl">Algo salió mal</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground">
          No se pudo completar la autenticación. Inténtalo de nuevo.
        </p>
      </CardContent>
    </Card>
  );
}
